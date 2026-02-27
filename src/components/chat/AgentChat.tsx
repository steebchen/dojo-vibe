"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useAgentSession, type ToolExecution, type StreamItem } from "@/hooks/useAgentSession";
import { AgentToolCall } from "./AgentToolCall";

interface AgentChatProps {
	projectId?: string;
	onProjectCreated?: (projectId: string) => void;
}

interface ChatMessage {
	id: string;
	role: "user" | "assistant";
	content: string;
	items?: StreamItem[];
}

export function AgentChat({
	projectId: initialProjectId,
	onProjectCreated,
}: AgentChatProps) {
	const [input, setInput] = useState("");
	const [messages, setMessages] = useState<ChatMessage[]>([]);
	const [isLoadingHistory, setIsLoadingHistory] = useState(false);
	const messagesEndRef = useRef<HTMLDivElement>(null);
	const hasNotifiedProject = useRef(false);
	const hasLoadedHistory = useRef(false);

	const {
		projectId,
		status,
		streamItems,
		error,
		startSession,
		cancel,
	} = useAgentSession({
		onComplete: () => {
			// Add assistant message to history
			if (streamItems.length > 0) {
				const content = streamItems
					.filter((item): item is StreamItem & { kind: "text" } => item.kind === "text")
					.map((item) => item.text)
					.join("");
				setMessages((prev) => [
					...prev,
					{
						id: crypto.randomUUID(),
						role: "assistant",
						content,
						items: [...streamItems],
					},
				]);
			}
		},
	});

	// Load existing chat history when component mounts with a projectId
	const loadChatHistory = useCallback(async (projectIdToLoad: string) => {
		if (hasLoadedHistory.current) return;
		hasLoadedHistory.current = true;

		setIsLoadingHistory(true);
		try {
			const response = await fetch(`/api/projects/${projectIdToLoad}/messages`);
			if (response.ok) {
				const data = await response.json();
				if (data.messages && data.messages.length > 0) {
					setMessages(
						data.messages.map((msg: { id: string; role: string; content: string; toolCalls?: ToolExecution[] }) => {
							// Convert legacy tool/content data into ordered StreamItem[]
							const items: StreamItem[] = [];
							if (msg.toolCalls) {
								for (const tool of msg.toolCalls) {
									items.push({ kind: "tool", tool });
								}
							}
							if (msg.content) {
								items.push({ kind: "text", text: msg.content });
							}
							return {
								id: msg.id,
								role: msg.role as "user" | "assistant",
								content: msg.content,
								items: items.length > 0 ? items : undefined,
							};
						}),
					);
				}
			}
		} catch (err) {
			console.error("Failed to load chat history:", err);
		} finally {
			setIsLoadingHistory(false);
		}
	}, []);

	// Load history when we have an initial projectId
	useEffect(() => {
		if (initialProjectId && !hasLoadedHistory.current) {
			loadChatHistory(initialProjectId);
		}
	}, [initialProjectId, loadChatHistory]);

	// Notify parent of project creation
	useEffect(() => {
		if (projectId && !initialProjectId && !hasNotifiedProject.current) {
			hasNotifiedProject.current = true;
			onProjectCreated?.(projectId);
		}
	}, [projectId, initialProjectId, onProjectCreated]);

	// Auto-scroll to bottom
	useEffect(() => {
		messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
	}, [messages, streamItems]);

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!input.trim() || status === "running" || status === "starting") return;

		const userMessage = input.trim();
		setInput("");

		// Add user message
		setMessages((prev) => [
			...prev,
			{ id: crypto.randomUUID(), role: "user", content: userMessage },
		]);

		// Start agent session
		await startSession(userMessage, projectId || initialProjectId);
	};

	const isLoading = status === "running" || status === "starting";

	return (
		<div className="flex flex-col h-full min-h-0 overflow-hidden bg-white rounded-lg shadow-sm border border-gray-200">
			<div className="flex-shrink-0 flex items-center justify-between px-4 py-3 border-b border-gray-200">
				<h2 className="font-semibold">Chat</h2>
				<div className="flex items-center gap-2">
					{status === "running" && (
						<span className="text-xs text-blue-600 flex items-center gap-1">
							<span className="inline-block w-2 h-2 bg-blue-500 rounded-full animate-pulse" />
							Running
						</span>
					)}
					{projectId && (
						<span className="text-xs text-gray-500">
							Project: {projectId.slice(0, 8)}...
						</span>
					)}
				</div>
			</div>

			{/* Messages */}
			<div className="flex-1 overflow-y-auto p-4 space-y-4">
				{isLoadingHistory && (
					<div className="text-center text-gray-500 py-8">
						<span className="inline-block w-4 h-4 border-2 border-gray-400 border-t-transparent rounded-full animate-spin mr-2" />
						Loading chat history...
					</div>
				)}
				{messages.length === 0 && !isLoading && !isLoadingHistory && (
					<div className="text-center text-gray-500 py-8">
						Describe the app you want to build
					</div>
				)}

				{messages.map((msg) => (
					<div
						key={msg.id}
						className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
					>
						<div
							className={`max-w-[85%] ${
								msg.role === "user" ? "bg-blue-600 text-white" : "bg-gray-100"
							} rounded-lg px-4 py-2`}
						>
							{msg.role === "assistant" && msg.items ? (
								msg.items.map((item, i) =>
									item.kind === "tool" ? (
										<div key={item.tool.id} className="mb-2">
											<AgentToolCall tool={item.tool} />
										</div>
									) : (
										<div key={`text-${i}`} className="whitespace-pre-wrap">
											{item.text}
										</div>
									),
								)
							) : (
								msg.content && (
									<div className="whitespace-pre-wrap">{msg.content}</div>
								)
							)}
						</div>
					</div>
				))}

				{/* Streaming content */}
				{isLoading && (
					<div className="flex justify-start">
						<div className="max-w-[85%] bg-gray-100 rounded-lg px-4 py-2">
							{streamItems.length > 0 ? (
								streamItems.map((item, i) =>
									item.kind === "tool" ? (
										<div key={item.tool.id} className="mb-2">
											<AgentToolCall tool={item.tool} />
										</div>
									) : (
										<div key={`text-${i}`} className="whitespace-pre-wrap">
											{item.text}
										</div>
									),
								)
							) : (
								<span className="inline-block w-2 h-4 bg-gray-400 animate-pulse" />
							)}
						</div>
					</div>
				)}

				<div ref={messagesEndRef} />
			</div>

			{/* Error display */}
			{error && (
				<div className="flex-shrink-0 px-4 py-2 text-sm text-red-600 bg-red-50">
					Error: {error}
				</div>
			)}

			{/* Input form */}
			<form
				onSubmit={handleSubmit}
				className={`flex-shrink-0 flex gap-2 items-end p-4 border-t border-gray-200 ${isLoading ? "bg-gray-50" : ""}`}
			>
				<textarea
					value={isLoading ? "" : input}
					onChange={(e) => setInput(e.target.value)}
					placeholder={isLoading ? "Agent is working..." : "Describe the app you want to build..."}
					disabled={isLoading}
					rows={1}
					className="flex-1 resize-none rounded-lg border border-gray-300 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-gray-100 disabled:cursor-not-allowed disabled:text-gray-500 disabled:border-gray-200"
					onKeyDown={(e) => {
						if (e.key === "Enter" && !e.shiftKey && !isLoading) {
							e.preventDefault();
							handleSubmit(e);
						}
					}}
				/>
				{isLoading ? (
					<button
						type="button"
						onClick={cancel}
						className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors flex items-center gap-2"
					>
						<span className="inline-block w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
						Cancel
					</button>
				) : (
					<button
						type="submit"
						disabled={!input.trim()}
						className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
					>
						Send
					</button>
				)}
			</form>
		</div>
	);
}
