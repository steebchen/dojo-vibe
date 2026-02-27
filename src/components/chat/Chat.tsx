"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useState, useMemo, useEffect, useRef } from "react";
import { MessageList } from "./MessageList";

interface ChatProps {
	conversationId?: string;
	projectId?: string;
	onProjectCreated?: (projectId: string) => void;
}

export function Chat({
	conversationId: initialConversationId,
	projectId: initialProjectId,
	onProjectCreated,
}: ChatProps) {
	const [conversationId, setConversationId] = useState(initialConversationId);
	const [projectId, setProjectId] = useState(initialProjectId);
	const [input, setInput] = useState("");
	const hasCheckedProject = useRef(false);

	// Create transport with custom body
	const transport = useMemo(
		() =>
			new DefaultChatTransport({
				api: "/api/chat",
				body: {
					conversationId,
					projectId,
				},
			}),
		[conversationId, projectId],
	);

	const { messages, sendMessage, status, error } = useChat({
		transport,
		onFinish: async () => {
			// After first response, fetch project info if not set
			if (!projectId && !hasCheckedProject.current) {
				hasCheckedProject.current = true;
				try {
					const res = await fetch("/api/projects?latest=true");
					if (res.ok) {
						const data = await res.json();
						if (data.project?.id) {
							setProjectId(data.project.id);
							setConversationId(data.project.conversationId);
							onProjectCreated?.(data.project.id);
						}
					}
				} catch (e) {
					console.error("Failed to fetch project:", e);
				}
			}
		},
	});

	const isLoading = status === "streaming" || status === "submitted";

	// Convert AI SDK messages to our format (keep full parts array)
	const chatMessages = messages.map((msg) => ({
		id: msg.id,
		role: msg.role as "user" | "assistant",
		parts: msg.parts,
		isStreaming: isLoading && msg.role === "assistant" && msg === messages[messages.length - 1],
	}));

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!input.trim() || isLoading) return;

		const message = input.trim();
		setInput("");

		try {
			await sendMessage({ text: message });
		} catch (err) {
			console.error("Failed to send message:", err);
		}
	};

	return (
		<div className="flex flex-col h-full min-h-0 overflow-hidden bg-white rounded-lg shadow-sm border border-gray-200">
			<div className="flex-shrink-0 flex items-center justify-between px-4 py-3 border-b border-gray-200">
				<h2 className="font-semibold">Chat</h2>
				{projectId && (
					<span className="text-xs text-gray-500">
						Project: {projectId.slice(0, 8)}...
					</span>
				)}
			</div>
			<MessageList messages={chatMessages} />
			{error && (
				<div className="flex-shrink-0 px-4 py-2 text-sm text-red-600 bg-red-50">
					Error: {error.message}
				</div>
			)}
			<form onSubmit={handleSubmit} className="flex-shrink-0 flex gap-2 items-end p-4 border-t border-gray-200">
				<textarea
					value={input}
					onChange={(e) => setInput(e.target.value)}
					placeholder="Describe the app you want to build..."
					disabled={isLoading}
					rows={1}
					className="flex-1 resize-none rounded-lg border border-gray-300 px-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-gray-100 disabled:cursor-not-allowed"
					onKeyDown={(e) => {
						if (e.key === "Enter" && !e.shiftKey) {
							e.preventDefault();
							handleSubmit(e);
						}
					}}
				/>
				<button
					type="submit"
					disabled={isLoading || !input.trim()}
					className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
				>
					{isLoading ? "..." : "Send"}
				</button>
			</form>
		</div>
	);
}
