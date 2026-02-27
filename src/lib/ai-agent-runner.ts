import { Sandbox } from "@e2b/code-interpreter";
import { streamText, tool, stepCountIs } from "ai";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "./db";
import { anthropic, DEFAULT_MODEL, DOJO_SYSTEM_PROMPT } from "./agent";
import { initializeSandboxWithClaudeConfig } from "./claude-config";

const E2B_API_KEY = process.env.E2B_API_KEY;
const SANDBOX_TIMEOUT_MS = 60 * 60 * 1000;

// Cache active sandboxes by project ID
const activeSandboxes = new Map<string, Sandbox>();

export interface AgentEvent {
	type: "tool_start" | "tool_end" | "text" | "error" | "done";
	data: Record<string, unknown>;
}

export type EventCallback = (event: AgentEvent) => void;

// Tool execution record for persistence
interface ToolExecutionRecord {
	id: string;
	toolName: string;
	args: Record<string, unknown>;
	status: "running" | "completed" | "error";
	result?: Record<string, unknown>;
	file?: { path: string; content: string };
}

export class AIAgentRunner {
	private sandbox: Sandbox | null = null;
	private sessionId: string;
	private projectId: string = "";
	private eventSequence = 0;
	private isAborted = false;
	private toolExecutions: ToolExecutionRecord[] = [];

	constructor(sessionId: string) {
		this.sessionId = sessionId;
	}

	async start(
		projectId: string,
		prompt: string,
		onEvent: EventCallback,
	): Promise<void> {
		this.projectId = projectId;

		// Get or create sandbox
		this.sandbox = await this.getOrCreateSandbox(projectId);

		// Update session status
		await db
			.update(schema.agentSession)
			.set({ status: "running", startedAt: new Date() })
			.where(eq(schema.agentSession.id, this.sessionId));

		try {
			// Create tools that operate on the sandbox
			const sandboxTools = this.createSandboxTools(onEvent);

			// Load conversation history for context
			const [project] = await db
				.select()
				.from(schema.project)
				.where(eq(schema.project.id, this.projectId))
				.limit(1);

			let messages: Array<{ role: "user" | "assistant"; content: string }> = [];

			if (project?.conversationId) {
				const previousMessages = await db
					.select({ role: schema.message.role, content: schema.message.content })
					.from(schema.message)
					.where(eq(schema.message.conversationId, project.conversationId))
					.orderBy(asc(schema.message.createdAt));

				messages = previousMessages.map((m) => ({
					role: m.role as "user" | "assistant",
					content: m.content,
				}));
			}

			// Append the current prompt
			messages.push({ role: "user", content: prompt });

			// Run the AI agent with tool calling
			const result = streamText({
				model: anthropic(DEFAULT_MODEL),
				system: DOJO_SYSTEM_PROMPT,
				messages,
				tools: sandboxTools,
				stopWhen: stepCountIs(30), // Allow up to 30 tool call iterations
			});

			// Stream text content
			let fullText = "";
			for await (const chunk of result.textStream) {
				if (this.isAborted) break;

				if (chunk) {
					fullText += chunk;
					await this.emitEvent(
						{
							type: "text",
							data: { text: chunk },
						},
						onEvent,
					);
				}
			}

			if (this.isAborted) {
				await db
					.update(schema.agentSession)
					.set({ status: "cancelled", completedAt: new Date() })
					.where(eq(schema.agentSession.id, this.sessionId));
				return;
			}

			// Save assistant response to conversation
			if (project?.conversationId && (fullText || this.toolExecutions.length > 0)) {
				await db.insert(schema.message).values({
					conversationId: project.conversationId,
					role: "assistant",
					content: fullText || "",
					toolCalls: this.toolExecutions.length > 0 ? this.toolExecutions : null,
				});
			}

			// Mark session complete
			await db
				.update(schema.agentSession)
				.set({ status: "completed", completedAt: new Date() })
				.where(eq(schema.agentSession.id, this.sessionId));

			await this.emitEvent({ type: "done", data: { success: true } }, onEvent);
		} catch (error) {
			if (this.isAborted) return;

			console.error("[AIAgentRunner] Error:", error);

			await db
				.update(schema.agentSession)
				.set({
					status: "failed",
					completedAt: new Date(),
					error: error instanceof Error ? error.message : "Unknown error",
				})
				.where(eq(schema.agentSession.id, this.sessionId));

			await this.emitEvent(
				{
					type: "error",
					data: { message: error instanceof Error ? error.message : "Unknown error" },
				},
				onEvent,
			);
		}
	}

	private createSandboxTools(onEvent: EventCallback) {
		const sandbox = this.sandbox!;
		const projectId = this.projectId;
		const self = this;

		return {
			writeFile: tool({
				description: "Write content to a file in the sandbox. Use this to create or update files.",
				inputSchema: z.object({
					path: z.string().describe("The file path relative to /workspace (e.g., 'app/page.tsx')"),
					content: z.string().describe("The content to write to the file"),
				}),
				execute: async ({ path, content }) => {
					const toolId = crypto.randomUUID();
					// Ensure path is within /workspace
					const fullPath = path.startsWith("/workspace/")
						? path
						: path.startsWith("/")
							? `/workspace${path}`
							: `/workspace/${path}`;

					// Track tool execution
					self.toolExecutions.push({
						id: toolId,
						toolName: "writeFile",
						args: { path: fullPath },
						status: "running",
					});

					await self.emitEvent(
						{ type: "tool_start", data: { toolId, toolName: "writeFile", args: { path: fullPath } } },
						onEvent,
					);

					await sandbox.files.write(fullPath, content);
					const result = { success: true, path: fullPath };
					const file = { path: fullPath, content };

					// Update tool execution record
					const toolRecord = self.toolExecutions.find((t) => t.id === toolId);
					if (toolRecord) {
						toolRecord.status = "completed";
						toolRecord.result = result;
						toolRecord.file = file;
					}

					// Emit file content so frontend can display it
					await self.emitEvent(
						{ type: "tool_end", data: { toolId, result, file } },
						onEvent,
					);

					return result;
				},
			}),

			readFile: tool({
				description: "Read the content of a file from the sandbox.",
				inputSchema: z.object({
					path: z.string().describe("The file path relative to /workspace (e.g., 'app/page.tsx')"),
				}),
				execute: async ({ path }) => {
					const toolId = crypto.randomUUID();
					// Ensure path is within /workspace
					const fullPath = path.startsWith("/workspace/")
						? path
						: path.startsWith("/")
							? `/workspace${path}`
							: `/workspace/${path}`;

					self.toolExecutions.push({
						id: toolId,
						toolName: "readFile",
						args: { path: fullPath },
						status: "running",
					});

					await self.emitEvent(
						{ type: "tool_start", data: { toolId, toolName: "readFile", args: { path: fullPath } } },
						onEvent,
					);

					const content = await sandbox.files.read(fullPath);
					const result = { path: fullPath, content: content.slice(0, 200) + "..." };

					const toolRecord = self.toolExecutions.find((t) => t.id === toolId);
					if (toolRecord) {
						toolRecord.status = "completed";
						toolRecord.result = result;
					}

					await self.emitEvent(
						{ type: "tool_end", data: { toolId, result } },
						onEvent,
					);

					return { content };
				},
			}),

			listFiles: tool({
				description: "List files in a directory in the sandbox.",
				inputSchema: z.object({
					path: z.string().describe("The directory path relative to /workspace (e.g., 'app' or '.')"),
				}),
				execute: async ({ path }) => {
					const toolId = crypto.randomUUID();
					// Ensure path is within /workspace
					const fullPath = path.startsWith("/workspace")
						? path
						: path.startsWith("/")
							? `/workspace${path}`
							: `/workspace/${path}`;

					self.toolExecutions.push({
						id: toolId,
						toolName: "listFiles",
						args: { path: fullPath },
						status: "running",
					});

					await self.emitEvent(
						{ type: "tool_start", data: { toolId, toolName: "listFiles", args: { path: fullPath } } },
						onEvent,
					);

					const entries = await sandbox.files.list(fullPath);
					const result = { files: entries.map((e) => e.name) };

					const toolRecord = self.toolExecutions.find((t) => t.id === toolId);
					if (toolRecord) {
						toolRecord.status = "completed";
						toolRecord.result = result;
					}

					await self.emitEvent(
						{ type: "tool_end", data: { toolId, result } },
						onEvent,
					);

					return result;
				},
			}),

			runCommand: tool({
				description: "Run a shell command in the sandbox. Use this for npm install, running builds, starting dev server, etc.",
				inputSchema: z.object({
					command: z.string().describe("The shell command to run"),
				}),
				execute: async ({ command }) => {
					const toolId = crypto.randomUUID();

					self.toolExecutions.push({
						id: toolId,
						toolName: "runCommand",
						args: { command },
						status: "running",
					});

					await self.emitEvent(
						{ type: "tool_start", data: { toolId, toolName: "runCommand", args: { command } } },
						onEvent,
					);

					const cmdResult = await sandbox.commands.run(command, {
						cwd: "/workspace",
						user: "root",
					});
					const displayResult = {
						exitCode: cmdResult.exitCode,
						stdout: cmdResult.stdout.slice(0, 500),
					};

					const toolRecord = self.toolExecutions.find((t) => t.id === toolId);
					if (toolRecord) {
						toolRecord.status = "completed";
						toolRecord.result = displayResult;
					}

					await self.emitEvent(
						{ type: "tool_end", data: { toolId, result: displayResult } },
						onEvent,
					);

					return {
						stdout: cmdResult.stdout,
						stderr: cmdResult.stderr,
						exitCode: cmdResult.exitCode,
					};
				},
			}),

			getPreviewUrl: tool({
				description: "Get the preview URL for the running application. Call this after starting the dev server.",
				inputSchema: z.object({
					port: z.number().default(5555).describe("The port the application is running on"),
				}),
				execute: async ({ port }) => {
					const toolId = crypto.randomUUID();

					self.toolExecutions.push({
						id: toolId,
						toolName: "getPreviewUrl",
						args: { port },
						status: "running",
					});

					await self.emitEvent(
						{ type: "tool_start", data: { toolId, toolName: "getPreviewUrl", args: { port } } },
						onEvent,
					);

					const host = sandbox.getHost(port);
					const url = host.startsWith("http") ? host : `https://${host}`;

					// Save preview URL to project
					await db
						.update(schema.project)
						.set({ previewUrl: url })
						.where(eq(schema.project.id, projectId));

					const result = { url };

					const toolRecord = self.toolExecutions.find((t) => t.id === toolId);
					if (toolRecord) {
						toolRecord.status = "completed";
						toolRecord.result = result;
					}

					await self.emitEvent(
						{ type: "tool_end", data: { toolId, result } },
						onEvent,
					);

					return result;
				},
			}),
		};
	}

	private async emitEvent(event: AgentEvent, callback: EventCallback): Promise<void> {
		// Persist to database
		await db.insert(schema.agentEvent).values({
			sessionId: this.sessionId,
			sequence: this.eventSequence++,
			eventType: event.type,
			eventData: event.data,
		});

		// Call the callback
		callback(event);
	}

	private async getOrCreateSandbox(projectId: string): Promise<Sandbox> {
		// Check memory cache
		const cached = activeSandboxes.get(projectId);
		if (cached) {
			return cached;
		}

		// Check database for stored sandbox ID
		const [project] = await db
			.select()
			.from(schema.project)
			.where(eq(schema.project.id, projectId))
			.limit(1);

		if (project?.sandboxId) {
			try {
				const sandbox = await Sandbox.connect(project.sandboxId, {
					apiKey: E2B_API_KEY,
				});
				activeSandboxes.set(projectId, sandbox);
				return sandbox;
			} catch (error) {
				console.log("[AIAgentRunner] Failed to reconnect to sandbox:", error);
			}
		}

		// Create new sandbox
		const sandbox = await Sandbox.create("dojo-sandbox", {
			apiKey: E2B_API_KEY,
			timeoutMs: SANDBOX_TIMEOUT_MS,
		});

		// Initialize with config
		await initializeSandboxWithClaudeConfig(sandbox);

		// Save sandbox ID
		await db
			.update(schema.project)
			.set({ sandboxId: sandbox.sandboxId })
			.where(eq(schema.project.id, projectId));

		activeSandboxes.set(projectId, sandbox);
		return sandbox;
	}

	abort(): void {
		this.isAborted = true;
	}
}

// Store active runners
export const activeAIRunners = new Map<string, AIAgentRunner>();
