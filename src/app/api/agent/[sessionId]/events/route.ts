import { NextRequest } from "next/server";
import { eq, gt, and } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { AIAgentRunner, activeAIRunners, type AgentEvent } from "@/lib/ai-agent-runner";

export const maxDuration = 300; // 5 minutes max

export async function GET(
	request: NextRequest,
	{ params }: { params: Promise<{ sessionId: string }> },
) {
	const auth = await getSession();
	if (!auth) {
		return new Response("Unauthorized", { status: 401 });
	}

	const { sessionId } = await params;
	const lastEventIdParam = request.nextUrl.searchParams.get("lastEventId");
	const lastEventId = lastEventIdParam ? parseInt(lastEventIdParam, 10) : null;

	// Verify session ownership
	const [agentSession] = await db
		.select()
		.from(schema.agentSession)
		.where(eq(schema.agentSession.id, sessionId))
		.limit(1);

	if (!agentSession || agentSession.userId !== auth.userId) {
		return new Response("Session not found", { status: 404 });
	}

	// Create SSE stream
	const encoder = new TextEncoder();

	const stream = new ReadableStream({
		async start(controller) {
			const sendEvent = (event: AgentEvent & { id?: number }) => {
				const data = JSON.stringify({
					id: event.id ?? Date.now(),
					type: event.type,
					data: event.data,
				});
				try {
					controller.enqueue(encoder.encode(`data: ${data}\n\n`));
				} catch {
					// Controller closed, ignore
				}
			};

			// Send any missed events first (for reconnection)
			if (lastEventId !== null) {
				const missedEvents = await db
					.select()
					.from(schema.agentEvent)
					.where(
						and(
							eq(schema.agentEvent.sessionId, sessionId),
							gt(schema.agentEvent.sequence, lastEventId),
						),
					)
					.orderBy(schema.agentEvent.sequence);

				for (const event of missedEvents) {
					sendEvent({
						id: event.sequence,
						type: event.eventType as AgentEvent["type"],
						data: event.eventData as Record<string, unknown>,
					});
				}
			}

			// If session is already completed, just send done
			if (["completed", "failed", "cancelled"].includes(agentSession.status)) {
				sendEvent({
					type: "done",
					data: { status: agentSession.status, error: agentSession.error },
				});
				controller.close();
				return;
			}

			// Check if runner already exists
			let runner = activeAIRunners.get(sessionId);

			if (!runner && agentSession.status === "pending") {
				// Start the agent
				runner = new AIAgentRunner(sessionId);
				activeAIRunners.set(sessionId, runner);

				// Run agent in background (non-blocking)
				runner
					.start(agentSession.projectId, agentSession.prompt, (event) => {
						sendEvent(event);

						if (event.type === "done" || event.type === "error") {
							activeAIRunners.delete(sessionId);
							try {
								controller.close();
							} catch {
								// Already closed
							}
						}
					})
					.catch((error) => {
						console.error("[SSE] Agent runner error:", error);
						sendEvent({
							type: "error",
							data: { message: error instanceof Error ? error.message : "Unknown error" },
						});
						activeAIRunners.delete(sessionId);
						try {
							controller.close();
						} catch {
							// Already closed
						}
					});
			} else if (agentSession.status === "running") {
				// Agent is running but we don't have the runner (server restart scenario)
				// Poll for new events
				let lastSeq = lastEventId ?? -1;
				const pollInterval = setInterval(async () => {
					try {
						// Check session status
						const [currentSession] = await db
							.select()
							.from(schema.agentSession)
							.where(eq(schema.agentSession.id, sessionId))
							.limit(1);

						// Get new events
						const newEvents = await db
							.select()
							.from(schema.agentEvent)
							.where(
								and(
									eq(schema.agentEvent.sessionId, sessionId),
									gt(schema.agentEvent.sequence, lastSeq),
								),
							)
							.orderBy(schema.agentEvent.sequence);

						for (const event of newEvents) {
							sendEvent({
								id: event.sequence,
								type: event.eventType as AgentEvent["type"],
								data: event.eventData as Record<string, unknown>,
							});
							lastSeq = event.sequence;
						}

						// Check if session completed
						if (
							["completed", "failed", "cancelled"].includes(currentSession?.status || "")
						) {
							clearInterval(pollInterval);
							sendEvent({
								type: "done",
								data: { status: currentSession?.status },
							});
							controller.close();
						}
					} catch (error) {
						console.error("[SSE] Poll error:", error);
						clearInterval(pollInterval);
						controller.close();
					}
				}, 1000);

				// Cleanup on client disconnect
				request.signal.addEventListener("abort", () => {
					clearInterval(pollInterval);
				});
			}
		},
	});

	return new Response(stream, {
		headers: {
			"Content-Type": "text/event-stream",
			"Cache-Control": "no-cache",
			Connection: "keep-alive",
		},
	});
}
