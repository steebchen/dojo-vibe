"use client";

interface CodeViewerProps {
	filename: string;
	content: string;
}

function getLanguage(filename: string): string {
	const ext = filename.split(".").pop()?.toLowerCase() || "";
	const languageMap: Record<string, string> = {
		ts: "typescript",
		tsx: "typescript",
		js: "javascript",
		jsx: "javascript",
		json: "json",
		css: "css",
		html: "html",
		md: "markdown",
		yaml: "yaml",
		yml: "yaml",
	};
	return languageMap[ext] || "plaintext";
}

export function CodeViewer({ filename, content }: CodeViewerProps) {
	const language = getLanguage(filename);
	const lines = content.split("\n");

	return (
		<div className="h-full flex flex-col bg-gray-900 text-gray-100 rounded-lg overflow-hidden">
			<div className="flex items-center justify-between px-4 py-2 bg-gray-800 border-b border-gray-700">
				<span className="text-sm font-medium">{filename}</span>
				<span className="text-xs text-gray-400">{language}</span>
			</div>
			<div className="flex-1 overflow-auto">
				<pre className="p-4 text-sm leading-relaxed">
					<code>
						{lines.map((line, index) => (
							<div key={index} className="flex">
								<span className="w-10 text-gray-500 select-none text-right pr-4">
									{index + 1}
								</span>
								<span className="flex-1 whitespace-pre-wrap break-all">
									{line || " "}
								</span>
							</div>
						))}
					</code>
				</pre>
			</div>
		</div>
	);
}
