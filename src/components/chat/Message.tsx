"use client";

import type { UIMessage } from "ai";
import { ToolCall } from "./ToolCall";

interface MessageProps {
	role: "user" | "assistant";
	parts: UIMessage["parts"];
	isStreaming?: boolean;
}

interface ToolPartData {
	type: string;
	toolCallId?: string;
	toolName?: string;
	args?: Record<string, unknown>;
	state?: string;
	result?: unknown;
}

function isToolPart(part: UIMessage["parts"][number]): boolean {
	return part.type.startsWith("tool-") || part.type === "dynamic-tool";
}

function isTextPart(part: UIMessage["parts"][number]): part is { type: "text"; text: string } {
	return part.type === "text";
}

function extractToolData(part: UIMessage["parts"][number]): ToolPartData {
	// Cast to any to access tool properties
	const p = part as ToolPartData;
	return {
		type: p.type,
		toolCallId: p.toolCallId,
		toolName: p.toolName || p.type.replace("tool-", ""),
		args: p.args || {},
		state: p.state,
		result: p.result,
	};
}

// Group consecutive parts by type, merging adjacent text parts together.
function groupParts(parts: UIMessage["parts"]) {
	const groups: Array<
		| { kind: "text"; text: string }
		| { kind: "tool"; data: ToolPartData }
	> = [];

	for (const part of parts) {
		if (isTextPart(part)) {
			const last = groups[groups.length - 1];
			if (last && last.kind === "text") {
				last.text += part.text;
			} else {
				groups.push({ kind: "text", text: part.text });
			}
		} else if (isToolPart(part)) {
			groups.push({ kind: "tool", data: extractToolData(part) });
		}
	}

	return groups;
}

export function Message({ role, parts, isStreaming = false }: MessageProps) {
	const isUser = role === "user";

	// For user messages, just show text
	if (isUser) {
		const textContent = parts.filter(isTextPart).map((p) => p.text).join("");
		return (
			<div className="flex justify-end mb-4">
				<div className="max-w-[80%] rounded-lg px-4 py-2 bg-blue-600 text-white">
					<div className="text-xs font-medium mb-1 opacity-70">You</div>
					<div className="whitespace-pre-wrap break-words">{textContent}</div>
				</div>
			</div>
		);
	}

	// For assistant messages, render parts in original order
	const groups = groupParts(parts);
	const hasContent = groups.length > 0;

	// Find the last text group index for attaching the streaming indicator
	let lastTextIdx = -1;
	for (let i = groups.length - 1; i >= 0; i--) {
		if (groups[i].kind === "text") {
			lastTextIdx = i;
			break;
		}
	}

	return (
		<div className="flex justify-start mb-4">
			<div className="max-w-[85%] w-full">
				<div className="text-xs font-medium mb-1 text-gray-500">Assistant</div>

				{groups.map((group, idx) => {
					if (group.kind === "tool") {
						const tool = group.data;
						const state = tool.state === "result"
							? "complete"
							: tool.state === "call"
								? "running"
								: "pending";

						return (
							<div key={tool.toolCallId || `tool-${idx}`} className="mb-2">
								<ToolCall
									toolName={tool.toolName || "unknown"}
									args={tool.args || {}}
									result={tool.result}
									state={state}
								/>
							</div>
						);
					}

					// Text group
					const isLastText = idx === lastTextIdx;
					if (group.text.trim().length === 0 && !(isLastText && isStreaming)) {
						return null;
					}

					return (
						<div key={`text-${idx}`} className="rounded-lg px-4 py-2 bg-gray-100 text-gray-900 mb-2">
							<div className="whitespace-pre-wrap break-words">
								{group.text}
								{isStreaming && isLastText && (
									<span className="inline-block w-2 h-4 ml-1 bg-current animate-pulse" />
								)}
							</div>
						</div>
					);
				})}

				{/* Streaming indicator when no content yet */}
				{!hasContent && isStreaming && (
					<div className="rounded-lg px-4 py-2 bg-gray-100 text-gray-900">
						<span className="inline-block w-2 h-4 bg-gray-400 animate-pulse" />
					</div>
				)}
			</div>
		</div>
	);
}
