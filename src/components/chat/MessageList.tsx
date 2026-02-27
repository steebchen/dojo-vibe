"use client";

import { useRef, useEffect } from "react";
import type { UIMessage } from "ai";
import { Message } from "./Message";

export interface ChatMessage {
	id: string;
	role: "user" | "assistant";
	parts: UIMessage["parts"];
	isStreaming?: boolean;
}

interface MessageListProps {
	messages: ChatMessage[];
}

export function MessageList({ messages }: MessageListProps) {
	const containerRef = useRef<HTMLDivElement>(null);

	// Auto-scroll to bottom when new messages arrive
	useEffect(() => {
		if (containerRef.current) {
			containerRef.current.scrollTop = containerRef.current.scrollHeight;
		}
	}, [messages]);

	if (messages.length === 0) {
		return (
			<div className="flex-1 min-h-0 flex items-center justify-center text-gray-500">
				<div className="text-center">
					<h3 className="text-lg font-medium mb-2">Start Building</h3>
					<p className="text-sm">
						Describe the Next.js app you want to create and I&apos;ll generate it for you.
					</p>
				</div>
			</div>
		);
	}

	return (
		<div ref={containerRef} className="flex-1 min-h-0 overflow-y-auto p-4">
			{messages.map((msg) => (
				<Message
					key={msg.id}
					role={msg.role}
					parts={msg.parts}
					isStreaming={msg.isStreaming}
				/>
			))}
		</div>
	);
}
