import { streamText, tool, stepCountIs, type ModelMessage, type UIMessage } from "ai";
import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { anthropic, DEFAULT_MODEL, DOJO_SYSTEM_PROMPT } from "@/lib/agent";
import {
	getOrCreateSandbox,
	writeFile,
	readFile,
	listFiles,
	runCommand,
	getPreviewUrl,
} from "@/lib/sandbox";

export const runtime = "nodejs";
export const maxDuration = 300; // 5 minutes max

interface ChatRequest {
	id: string;
	messages: UIMessage[];
	trigger: "submit-message" | "regenerate-message";
	conversationId?: string;
	projectId?: string;
}

function extractTextFromMessage(msg: UIMessage): string {
	return msg.parts
		.filter((part): part is { type: "text"; text: string } => part.type === "text")
		.map((part) => part.text)
		.join("");
}

export async function POST(request: NextRequest) {
	// Authenticate user
	const session = await getSession();
	if (!session) {
		return new Response("Unauthorized", { status: 401 });
	}

	const body = (await request.json()) as ChatRequest;
	const { messages: uiMessages, conversationId, projectId } = body;

	if (!uiMessages || uiMessages.length === 0) {
		return new Response("Messages are required", { status: 400 });
	}

	// Get the latest user message
	const latestUserMessage = uiMessages.filter((m) => m.role === "user").pop();
	if (!latestUserMessage) {
		return new Response("No user message found", { status: 400 });
	}
	const message = extractTextFromMessage(latestUserMessage);

	// Create or get conversation
	let conversation;
	if (conversationId) {
		const [existing] = await db
			.select()
			.from(schema.conversation)
			.where(eq(schema.conversation.id, conversationId))
			.limit(1);

		if (!existing || existing.userId !== session.userId) {
			return new Response("Conversation not found", { status: 404 });
		}
		conversation = existing;
	} else {
		// Create new conversation
		const [newConversation] = await db
			.insert(schema.conversation)
			.values({
				userId: session.userId,
				title: message.slice(0, 100), // Use first 100 chars as title
			})
			.returning();
		conversation = newConversation;
	}

	// Store user message
	await db.insert(schema.message).values({
		conversationId: conversation.id,
		role: "user",
		content: message,
	});

	// Get or create project
	let project: typeof schema.project.$inferSelect | undefined;

	if (projectId) {
		const [existing] = await db
			.select()
			.from(schema.project)
			.where(eq(schema.project.id, projectId))
			.limit(1);

		if (!existing || existing.userId !== session.userId) {
			return new Response("Project not found", { status: 404 });
		}
		project = existing;
	} else {
		// Create new project
		const [newProject] = await db
			.insert(schema.project)
			.values({
				userId: session.userId,
				conversationId: conversation.id,
				name: message.slice(0, 50),
				status: "ready",
			})
			.returning();
		project = newProject;
	}

	// Build messages array for AI SDK from UI messages
	const messages: ModelMessage[] = uiMessages.map((m) => ({
		role: m.role as "user" | "assistant",
		content: extractTextFromMessage(m),
	}));

	// Get or create sandbox for this project
	const sandbox = await getOrCreateSandbox(project.id);

	// Define tools for E2B sandbox operations
	const sandboxTools = {
		writeFile: tool({
			description: "Write content to a file in the sandbox. Use this to create or update files.",
			inputSchema: z.object({
				path: z.string().describe("The file path relative to the project root"),
				content: z.string().describe("The content to write to the file"),
			}),
			execute: async ({ path, content }) => {
				return writeFile(sandbox, path, content);
			},
		}),
		readFile: tool({
			description: "Read the content of a file from the sandbox.",
			inputSchema: z.object({
				path: z.string().describe("The file path relative to the project root"),
			}),
			execute: async ({ path }) => {
				return readFile(sandbox, path);
			},
		}),
		listFiles: tool({
			description: "List files in a directory in the sandbox.",
			inputSchema: z.object({
				path: z.string().describe("The directory path to list"),
			}),
			execute: async ({ path }) => {
				return listFiles(sandbox, path);
			},
		}),
		runCommand: tool({
			description: "Run a shell command in the sandbox. Use this for npm install, running builds, starting dev server, etc.",
			inputSchema: z.object({
				command: z.string().describe("The shell command to run"),
			}),
			execute: async ({ command }) => {
				return runCommand(sandbox, command);
			},
		}),
		getPreviewUrl: tool({
			description: "Get the preview URL for the running application. Call this after starting the dev server.",
			inputSchema: z.object({
				port: z.number().default(5555).describe("The port the application is running on"),
			}),
			execute: async ({ port }) => {
				const url = await getPreviewUrl(sandbox, port);
				// Save the preview URL to the project record
				await db
					.update(schema.project)
					.set({ previewUrl: url })
					.where(eq(schema.project.id, project.id));
				return { url };
			},
		}),
	};

	// Stream the response using AI SDK with tools
	const result = streamText({
		model: anthropic(DEFAULT_MODEL),
		system: DOJO_SYSTEM_PROMPT,
		messages,
		tools: sandboxTools,
		stopWhen: stepCountIs(20), // Allow up to 20 tool call iterations
		onFinish: async ({ text }) => {
			// Store assistant response after streaming completes
			if (text) {
				await db.insert(schema.message).values({
					conversationId: conversation.id,
					role: "assistant",
					content: text,
				});
			}
		},
	});

	// Return the stream with metadata
	return result.toUIMessageStreamResponse({
		headers: {
			"X-Conversation-Id": conversation.id,
			"X-Project-Id": project?.id || "",
		},
	});
}
