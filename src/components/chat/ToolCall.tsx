"use client";

import { useState } from "react";

interface ToolCallProps {
	toolName: string;
	args: Record<string, unknown>;
	result?: unknown;
	state: "pending" | "running" | "complete" | "error";
}

const TOOL_ICONS: Record<string, string> = {
	writeFile: "📝",
	readFile: "📖",
	listFiles: "📁",
	runCommand: "▶️",
	getPreviewUrl: "🔗",
};

const TOOL_LABELS: Record<string, string> = {
	writeFile: "Writing file",
	readFile: "Reading file",
	listFiles: "Listing files",
	runCommand: "Running command",
	getPreviewUrl: "Getting preview URL",
};

export function ToolCall({ toolName, args, result, state }: ToolCallProps) {
	const [isExpanded, setIsExpanded] = useState(false);

	const icon = TOOL_ICONS[toolName] || "🔧";
	const label = TOOL_LABELS[toolName] || toolName;

	const getStatusIndicator = () => {
		switch (state) {
			case "pending":
			case "running":
				return (
					<span className="inline-block w-3 h-3 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
				);
			case "complete":
				return <span className="text-green-500">✓</span>;
			case "error":
				return <span className="text-red-500">✗</span>;
		}
	};

	const getArgPreview = () => {
		if (toolName === "writeFile" && args.path) {
			return String(args.path);
		}
		if (toolName === "runCommand" && args.command) {
			return String(args.command);
		}
		if ((toolName === "readFile" || toolName === "listFiles") && args.path) {
			return String(args.path);
		}
		if (toolName === "getPreviewUrl") {
			return `port ${args.port || 5173}`;
		}
		return null;
	};

	const argPreview = getArgPreview();

	return (
		<div className="my-2 rounded-lg border border-gray-200 bg-gray-50 overflow-hidden">
			<button
				onClick={() => setIsExpanded(!isExpanded)}
				className="w-full flex items-center gap-2 px-3 py-2 text-sm text-left hover:bg-gray-100 transition-colors"
			>
				<span className="text-base">{icon}</span>
				<span className="font-medium text-gray-700">{label}</span>
				{argPreview && (
					<span className="text-gray-500 truncate flex-1 font-mono text-xs">
						{argPreview}
					</span>
				)}
				<span className="ml-auto flex items-center gap-2">
					{getStatusIndicator()}
					<span className="text-gray-400 text-xs">
						{isExpanded ? "▲" : "▼"}
					</span>
				</span>
			</button>

			{isExpanded && (
				<div className="border-t border-gray-200 px-3 py-2 text-xs">
					{args && Object.keys(args).length > 0 && (
						<div className="mb-2">
							<div className="font-medium text-gray-500 mb-1">Input:</div>
							<pre className="bg-gray-100 rounded p-2 overflow-x-auto text-gray-700 max-h-40 overflow-y-auto">
								{toolName === "writeFile" && args.content
									? formatWriteFileArgs(args)
									: JSON.stringify(args, null, 2)}
							</pre>
						</div>
					)}
					{result !== undefined && (
						<div>
							<div className="font-medium text-gray-500 mb-1">Output:</div>
							<pre className="bg-gray-100 rounded p-2 overflow-x-auto text-gray-700 max-h-40 overflow-y-auto">
								{typeof result === "string" ? result : JSON.stringify(result, null, 2)}
							</pre>
						</div>
					)}
				</div>
			)}
		</div>
	);
}

function formatWriteFileArgs(args: Record<string, unknown>): string {
	const { path, content } = args;
	const contentStr = String(content || "");
	const truncated = contentStr.length > 500
		? contentStr.slice(0, 500) + "\n... (truncated)"
		: contentStr;
	return `path: ${path}\n\ncontent:\n${truncated}`;
}
