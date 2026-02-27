"use client";

import { useState, useEffect, useCallback, useRef } from "react";

export interface AgentEvent {
	id: number;
	type: "tool_start" | "tool_end" | "text" | "error" | "done";
	data: Record<string, unknown>;
}

export interface ToolExecution {
	id: string;
	name: string;
	args: Record<string, unknown>;
	status: "running" | "completed" | "error";
	result?: unknown;
}

export type StreamItem =
	| { kind: "text"; text: string }
	| { kind: "tool"; tool: ToolExecution };

interface UseAgentSessionOptions {
	onComplete?: () => void;
	onError?: (error: string) => void;
}

export function useAgentSession(options: UseAgentSessionOptions = {}) {
	const [sessionId, setSessionId] = useState<string | null>(null);
	const [projectId, setProjectId] = useState<string | null>(null);
	const [status, setStatus] = useState<
		"idle" | "starting" | "running" | "completed" | "error"
	>("idle");
	const [events, setEvents] = useState<AgentEvent[]>([]);
	const [streamItems, setStreamItems] = useState<StreamItem[]>([]);
	const [error, setError] = useState<string | null>(null);

	const eventSourceRef = useRef<EventSource | null>(null);
	const lastEventIdRef = useRef<number>(0);
	const optionsRef = useRef(options);
	optionsRef.current = options;

	// Connect to SSE stream
	const connectToEvents = useCallback((sid: string, fromEventId?: number) => {
		// Close existing connection
		if (eventSourceRef.current) {
			eventSourceRef.current.close();
		}

		const url =
			fromEventId !== undefined
				? `/api/agent/${sid}/events?lastEventId=${fromEventId}`
				: `/api/agent/${sid}/events`;

		const eventSource = new EventSource(url);
		eventSourceRef.current = eventSource;
		setStatus("running");

		eventSource.onmessage = (e) => {
			try {
				const event: AgentEvent = JSON.parse(e.data);
				lastEventIdRef.current = event.id;

				setEvents((prev) => [...prev, event]);

				// Process event
				switch (event.type) {
					case "tool_start":
						setStreamItems((prev) => [
							...prev,
							{
								kind: "tool",
								tool: {
									id: event.data.toolId as string,
									name: event.data.toolName as string,
									args: (event.data.args as Record<string, unknown>) || {},
									status: "running",
								},
							},
						]);
						break;

					case "tool_end":
						setStreamItems((prev) =>
							prev.map((item) =>
								item.kind === "tool" && item.tool.id === event.data.toolId
									? {
											...item,
											tool: {
												...item.tool,
												status: event.data.isError ? "error" : ("completed" as const),
												result: event.data.result,
											},
										}
									: item,
							),
						);
						break;

					case "text":
						setStreamItems((prev) => {
							const last = prev[prev.length - 1];
							if (last && last.kind === "text") {
								return [
									...prev.slice(0, -1),
									{ kind: "text", text: last.text + (event.data.text as string) },
								];
							}
							return [...prev, { kind: "text", text: event.data.text as string }];
						});
						break;

					case "error":
						setError(event.data.message as string);
						setStatus("error");
						optionsRef.current.onError?.(event.data.message as string);
						eventSource.close();
						break;

					case "done":
						setStatus("completed");
						optionsRef.current.onComplete?.();
						eventSource.close();
						break;
				}
			} catch (err) {
				console.error("Failed to parse event:", err);
			}
		};

		eventSource.onerror = () => {
			// Attempt reconnection after delay
			eventSource.close();
			setTimeout(() => {
				// Only reconnect if we still have the same session
				if (sid === sessionId && status === "running") {
					connectToEvents(sid, lastEventIdRef.current);
				}
			}, 2000);
		};
	}, [sessionId, status]);

	// Start a new agent session
	const startSession = useCallback(
		async (prompt: string, existingProjectId?: string) => {
			setStatus("starting");
			setError(null);
			setEvents([]);
			setStreamItems([]);
			lastEventIdRef.current = 0;

			try {
				const response = await fetch("/api/agent", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({
						prompt,
						projectId: existingProjectId,
					}),
				});

				if (!response.ok) {
					const data = await response.json();
					throw new Error(data.error || "Failed to start session");
				}

				const data = await response.json();
				setSessionId(data.sessionId);
				setProjectId(data.projectId);

				// Connect to event stream
				connectToEvents(data.sessionId);
			} catch (err) {
				setStatus("error");
				const message = err instanceof Error ? err.message : "Unknown error";
				setError(message);
				optionsRef.current.onError?.(message);
			}
		},
		[connectToEvents],
	);

	// Reconnect to existing session
	const reconnect = useCallback(
		async (sid: string) => {
			setSessionId(sid);
			setStatus("running");
			connectToEvents(sid, lastEventIdRef.current);
		},
		[connectToEvents],
	);

	// Cancel running session
	const cancel = useCallback(async () => {
		if (!sessionId) return;

		try {
			await fetch(`/api/agent/${sessionId}/cancel`, { method: "POST" });
		} catch (err) {
			console.error("Failed to cancel session:", err);
		}

		eventSourceRef.current?.close();
		setStatus("completed");
	}, [sessionId]);

	// Reset state for new conversation
	const reset = useCallback(() => {
		eventSourceRef.current?.close();
		setSessionId(null);
		setProjectId(null);
		setStatus("idle");
		setEvents([]);
		setStreamItems([]);
		setError(null);
		lastEventIdRef.current = 0;
	}, []);

	// Cleanup on unmount
	useEffect(() => {
		return () => {
			eventSourceRef.current?.close();
		};
	}, []);

	return {
		sessionId,
		projectId,
		status,
		events,
		streamItems,
		error,
		startSession,
		reconnect,
		cancel,
		reset,
	};
}
