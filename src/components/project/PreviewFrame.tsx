"use client";

import { useState } from "react";

interface PreviewFrameProps {
	url?: string;
	projectId: string;
	onStartPreview: () => Promise<void>;
}

export function PreviewFrame({ url, projectId, onStartPreview }: PreviewFrameProps) {
	const [isLoading, setIsLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const handleStartPreview = async () => {
		setIsLoading(true);
		setError(null);
		try {
			await onStartPreview();
		} catch (err) {
			setError(err instanceof Error ? err.message : "Failed to start preview");
		} finally {
			setIsLoading(false);
		}
	};

	if (!url) {
		return (
			<div className="h-full flex flex-col items-center justify-center bg-gray-50 rounded-lg border border-gray-200">
				<div className="text-center p-4">
					<h3 className="font-medium text-gray-900 mb-2">Preview</h3>
					<p className="text-sm text-gray-500 mb-4">
						Start the development server to preview your app
					</p>
					<button
						onClick={handleStartPreview}
						disabled={isLoading}
						className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
					>
						{isLoading ? "Starting..." : "Start Preview"}
					</button>
					{error && (
						<p className="mt-2 text-sm text-red-600">{error}</p>
					)}
				</div>
			</div>
		);
	}

	return (
		<div className="h-full flex flex-col rounded-lg overflow-hidden border border-gray-200">
			<div className="flex items-center gap-2 px-4 py-2 bg-gray-100 border-b border-gray-200">
				<div className="flex gap-1">
					<div className="w-3 h-3 rounded-full bg-red-500" />
					<div className="w-3 h-3 rounded-full bg-yellow-500" />
					<div className="w-3 h-3 rounded-full bg-green-500" />
				</div>
				<div className="flex-1 mx-2">
					<div className="bg-white rounded px-3 py-1 text-sm text-gray-600 truncate">
						{url}
					</div>
				</div>
				<a
					href={url}
					target="_blank"
					rel="noopener noreferrer"
					className="text-sm text-blue-600 hover:text-blue-800"
				>
					Open
				</a>
			</div>
			<iframe
				src={url}
				className="flex-1 w-full bg-white"
				title="Preview"
				sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
			/>
		</div>
	);
}
