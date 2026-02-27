"use client";

import { useState } from "react";
import type { ToolExecution } from "@/hooks/useAgentSession";

interface AgentToolCallProps {
	tool: ToolExecution;
}

// Claude Code tool icons
const TOOL_ICONS: Record<string, string> = {
	Read: "📖",
	Write: "📝",
	Edit: "✏️",
	Bash: "▶️",
	Glob: "🔍",
	Grep: "🔎",
	LSP: "🔗",
	WebFetch: "🌐",
	WebSearch: "🔍",
	Task: "📋",
	TodoWrite: "✅",
	AskUserQuestion: "❓",
	// Legacy tools (custom)
	writeFile: "📝",
	readFile: "📖",
	listFiles: "📁",
	runCommand: "▶️",
	getPreviewUrl: "🔗",
};

// Claude Code tool labels
const TOOL_LABELS: Record<string, string> = {
	Read: "Reading file",
	Write: "Writing file",
	Edit: "Editing file",
	Bash: "Running command",
	Glob: "Finding files",
	Grep: "Searching code",
	LSP: "Code navigation",
	WebFetch: "Fetching URL",
	WebSearch: "Searching web",
	Task: "Running task",
	TodoWrite: "Updating tasks",
	AskUserQuestion: "Asking question",
	// Legacy tools
	writeFile: "Writing file",
	readFile: "Reading file",
	listFiles: "Listing files",
	runCommand: "Running command",
	getPreviewUrl: "Getting preview URL",
};

export function AgentToolCall({ tool }: AgentToolCallProps) {
	const [isExpanded, setIsExpanded] = useState(false);

	const icon = TOOL_ICONS[tool.name] || "🔧";
	const label = TOOL_LABELS[tool.name] || tool.name;

	const getStatusIndicator = () => {
		switch (tool.status) {
			case "running":
				return (
					<span className="inline-block w-3 h-3 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
				);
			case "completed":
				return <span className="text-green-500">✓</span>;
			case "error":
				return <span className="text-red-500">✗</span>;
		}
	};

	const getArgPreview = () => {
		// Handle various Claude Code tool argument formats
		if (tool.args.file_path) return String(tool.args.file_path);
		if (tool.args.path) return String(tool.args.path);
		if (tool.args.command) return String(tool.args.command);
		if (tool.args.pattern) return String(tool.args.pattern);
		if (tool.args.url) return String(tool.args.url);
		if (tool.args.query) return String(tool.args.query).slice(0, 50);
		if (tool.args.content && typeof tool.args.content === "string") {
			return tool.args.content.slice(0, 30) + "...";
		}
		return null;
	};

	const formatArgs = () => {
		// Special formatting for file write operations
		if ((tool.name === "Write" || tool.name === "writeFile") && tool.args.content) {
			const { content, ...rest } = tool.args;
			const contentStr = String(content);
			const truncated =
				contentStr.length > 500
					? contentStr.slice(0, 500) + "\n... (truncated)"
					: contentStr;
			return JSON.stringify(rest, null, 2) + "\n\ncontent:\n" + truncated;
		}
		return JSON.stringify(tool.args, null, 2);
	};

	const formatResult = () => {
		if (tool.result === undefined) return null;
		if (typeof tool.result === "string") {
			return tool.result.length > 1000
				? tool.result.slice(0, 1000) + "\n... (truncated)"
				: tool.result;
		}
		const str = JSON.stringify(tool.result, null, 2);
		return str.length > 1000 ? str.slice(0, 1000) + "\n... (truncated)" : str;
	};

	return (
		<div className="my-2 rounded-lg border border-gray-200 bg-gray-50 overflow-hidden">
			<button
				onClick={() => setIsExpanded(!isExpanded)}
				className="w-full flex items-center gap-2 px-3 py-2 text-sm text-left hover:bg-gray-100 transition-colors"
			>
				<span className="text-base">{icon}</span>
				<span className="font-medium text-gray-700">{label}</span>
				{getArgPreview() && (
					<span className="text-gray-500 truncate flex-1 font-mono text-xs">
						{getArgPreview()}
					</span>
				)}
				<span className="ml-auto flex items-center gap-2">
					{getStatusIndicator()}
					<span className="text-gray-400 text-xs">{isExpanded ? "▲" : "▼"}</span>
				</span>
			</button>

			{isExpanded && (
				<div className="border-t border-gray-200 px-3 py-2 text-xs">
					{tool.args && Object.keys(tool.args).length > 0 && (
						<div className="mb-2">
							<div className="font-medium text-gray-500 mb-1">Input:</div>
							<pre className="bg-gray-100 rounded p-2 overflow-x-auto text-gray-700 max-h-40 overflow-y-auto">
								{formatArgs()}
							</pre>
						</div>
					)}
					{tool.result !== undefined && (
						<div>
							<div className="font-medium text-gray-500 mb-1">Output:</div>
							<pre className="bg-gray-100 rounded p-2 overflow-x-auto text-gray-700 max-h-40 overflow-y-auto">
								{formatResult()}
							</pre>
						</div>
					)}
				</div>
			)}
		</div>
	);
}
