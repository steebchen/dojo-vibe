import { CommandError, type SandboxClient } from "@codesandbox/sdk";
import { eq } from "drizzle-orm";
import { getCodeSandboxSdk } from "./codesandbox";
import { db, schema } from "./db";
import { initializeSandboxWithClaudeConfig } from "./claude-config";

// Cache active sandboxes by project ID
const activeSandboxes = new Map<string, { id: string; session: SandboxClient }>();

export interface AgentEvent {
	type: "tool_start" | "tool_end" | "text" | "error" | "done";
	data: Record<string, unknown>;
}

export type EventCallback = (event: AgentEvent) => void;

export class AgentRunner {
	private sandbox: SandboxClient | null = null;
	private sessionId: string;
	private eventSequence = 0;
	private isAborted = false;

	constructor(sessionId: string) {
		this.sessionId = sessionId;
	}

	async start(
		projectId: string,
		prompt: string,
		onEvent: EventCallback,
		continueSession?: string,
	): Promise<void> {
		// Get or create sandbox
		this.sandbox = await this.getOrCreateSandbox(projectId);

		// Update session status
		await db
			.update(schema.agentSession)
			.set({ status: "running", startedAt: new Date() })
			.where(eq(schema.agentSession.id, this.sessionId));

		// Build Claude Code command
		const command = this.buildClaudeCommand(prompt, continueSession);

		let outputBuffer = "";
		let exitCode = 0;
		let stderr: string | null = null;

		try {
			const cmd = await this.sandbox.commands.runBackground(command, {
				env: {
					ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY!,
				},
				cwd: this.sandbox.workspacePath,
			});

			cmd.onOutput((data) => {
				if (this.isAborted) {
					return;
				}

				outputBuffer += data;
				const events = this.parseStreamEvents(outputBuffer);

				void (async () => {
					for (const event of events.parsed) {
						await this.emitEvent(event, onEvent);
					}
				})();

				outputBuffer = events.remaining;
			});

			try {
				await cmd.waitUntilComplete();
			} catch (error) {
				if (error instanceof CommandError) {
					exitCode = error.exitCode;
					stderr = error.output;
				} else {
					throw error;
				}
			}

			if (this.isAborted) {
				await db
					.update(schema.agentSession)
					.set({
						status: "cancelled",
						completedAt: new Date(),
					})
					.where(eq(schema.agentSession.id, this.sessionId));
				return;
			}

			if (outputBuffer.trim()) {
				const events = this.parseStreamEvents(outputBuffer + "\n");
				for (const event of events.parsed) {
					await this.emitEvent(event, onEvent);
				}
			}

			await db
				.update(schema.agentSession)
				.set({
					status: exitCode === 0 ? "completed" : "failed",
					completedAt: new Date(),
					error: exitCode !== 0 ? stderr : null,
				})
				.where(eq(schema.agentSession.id, this.sessionId));

			await this.emitEvent({ type: "done", data: { exitCode } }, onEvent);
		} catch (error) {
			if (this.isAborted) return;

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

	private buildClaudeCommand(prompt: string, continueSession?: string): string {
		// Escape single quotes in the prompt
		const escapedPrompt = prompt.replace(/'/g, "'\\''");

		// Try global claude first, fall back to npx
		let cmd = `(claude -p '${escapedPrompt}' --output-format stream-json --dangerously-skip-permissions`;

		if (continueSession) {
			cmd += ` --continue`;
		}

		// Add fallback to npx if global claude not available
		cmd += `) || (npx @anthropic-ai/claude-code -p '${escapedPrompt}' --output-format stream-json --dangerously-skip-permissions`;

		if (continueSession) {
			cmd += ` --continue`;
		}

		cmd += `)`;

		return cmd;
	}

	private parseStreamEvents(buffer: string): { parsed: AgentEvent[]; remaining: string } {
		const lines = buffer.split("\n");
		const parsed: AgentEvent[] = [];
		let remaining = "";

		for (let i = 0; i < lines.length; i++) {
			const line = lines[i].trim();
			if (!line) continue;

			// Last incomplete line
			if (i === lines.length - 1 && !buffer.endsWith("\n")) {
				remaining = line;
				continue;
			}

			try {
				const json = JSON.parse(line);
				const event = this.convertClaudeEvent(json);
				if (event) {
					parsed.push(event);
				}
			} catch {
				// Not valid JSON, might be plain text output
				// Treat as text event
				parsed.push({
					type: "text",
					data: { text: line + "\n" },
				});
			}
		}

		return { parsed, remaining };
	}

	private convertClaudeEvent(json: Record<string, unknown>): AgentEvent | null {
		// Convert Claude Code's stream-json format to our event format
		// The exact format depends on Claude Code's output

		const type = json.type as string;

		if (type === "tool_use" || type === "content_block_start") {
			const contentBlock = json.content_block as Record<string, unknown> | undefined;
			if (contentBlock?.type === "tool_use" || json.name) {
				return {
					type: "tool_start",
					data: {
						toolName: contentBlock?.name || json.name,
						toolId: contentBlock?.id || json.id,
						args: contentBlock?.input || json.input || {},
					},
				};
			}
		}

		if (type === "tool_result") {
			return {
				type: "tool_end",
				data: {
					toolId: json.tool_use_id,
					result: json.content,
					isError: json.is_error || false,
				},
			};
		}

		if (type === "content_block_delta") {
			const delta = json.delta as Record<string, unknown> | undefined;
			if (delta?.type === "text_delta" || delta?.text) {
				return {
					type: "text",
					data: { text: delta.text || "" },
				};
			}
		}

		if (type === "text" || type === "assistant") {
			return {
				type: "text",
				data: { text: (json.text || json.content || "") as string },
			};
		}

		if (type === "message_stop" || type === "result") {
			return {
				type: "done",
				data: { result: json },
			};
		}

		// Unknown event type, log it
		console.log("[AgentRunner] Unknown Claude event:", json);
		return null;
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

	private async getOrCreateSandbox(projectId: string): Promise<SandboxClient> {
		const sdk = getCodeSandboxSdk();

		const cached = activeSandboxes.get(projectId);
		if (cached) {
			return cached.session;
		}

		const [project] = await db
			.select()
			.from(schema.project)
			.where(eq(schema.project.id, projectId))
			.limit(1);

		if (project?.sandboxId) {
			try {
				const sandbox = await sdk.sandboxes.resume(project.sandboxId);
				const session = await sandbox.connect();
				activeSandboxes.set(projectId, { id: sandbox.id, session });
				return session;
			} catch (error) {
				console.log("[AgentRunner] Failed to reconnect to sandbox, creating new one:", error);
			}
		}

		const sandbox = await sdk.sandboxes.create();
		const session = await sandbox.connect();

		await initializeSandboxWithClaudeConfig(session);

		await db
			.update(schema.project)
			.set({ sandboxId: sandbox.id })
			.where(eq(schema.project.id, projectId));

		activeSandboxes.set(projectId, { id: sandbox.id, session });

		return session;
	}

	abort(): void {
		this.isAborted = true;
	}
}

// Store active runners for cancellation
export const activeRunners = new Map<string, AgentRunner>();
