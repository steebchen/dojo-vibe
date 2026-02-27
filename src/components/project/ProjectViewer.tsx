"use client";

import { useState, useEffect, useCallback } from "react";
import { FileTree } from "./FileTree";
import { CodeViewer } from "./CodeViewer";
import { PreviewFrame } from "./PreviewFrame";

interface FileItem {
	path: string;
	content: string;
}

interface ProjectViewerProps {
	projectId: string;
}

type ViewMode = "code" | "preview" | "split";

export function ProjectViewer({ projectId }: ProjectViewerProps) {
	const [files, setFiles] = useState<FileItem[]>([]);
	const [selectedFile, setSelectedFile] = useState<FileItem | null>(null);
	const [previewUrl, setPreviewUrl] = useState<string | undefined>();
	const [viewMode, setViewMode] = useState<ViewMode>("code");
	const [isLoadingFiles, setIsLoadingFiles] = useState(false);

	const fetchFiles = useCallback(async () => {
		setIsLoadingFiles(true);
		try {
			const response = await fetch(`/api/projects/${projectId}/files`);
			if (response.ok) {
				const data = await response.json();
				setFiles(data.files);
				// Auto-select first file
				if (data.files.length > 0 && !selectedFile) {
					setSelectedFile(data.files[0]);
				}
			}
		} catch (error) {
			console.error("Failed to fetch files:", error);
		} finally {
			setIsLoadingFiles(false);
		}
	}, [projectId, selectedFile]);

	const fetchPreviewUrl = useCallback(async () => {
		try {
			const response = await fetch(`/api/projects/${projectId}/preview`);
			if (response.ok) {
				const data = await response.json();
				if (data.previewUrl) {
					setPreviewUrl(data.previewUrl);
				}
			}
		} catch (error) {
			console.error("Failed to fetch preview URL:", error);
		}
	}, [projectId]);

	useEffect(() => {
		fetchFiles();
		fetchPreviewUrl();

		// Poll for preview URL until we have one
		const interval = setInterval(() => {
			if (!previewUrl) {
				fetchPreviewUrl();
				fetchFiles(); // Also refresh files
			}
		}, 3000);

		return () => clearInterval(interval);
	}, [fetchFiles, fetchPreviewUrl, previewUrl]);

	const handleStartPreview = async () => {
		const response = await fetch(`/api/projects/${projectId}/preview`, {
			method: "POST",
		});
		if (!response.ok) {
			throw new Error("Failed to start preview");
		}
		const data = await response.json();
		setPreviewUrl(data.previewUrl);
	};

	return (
		<div className="h-full flex flex-col bg-white rounded-lg shadow-sm border border-gray-200">
			{/* Header */}
			<div className="flex items-center justify-between px-4 py-3 border-b border-gray-200">
				<div className="flex items-center gap-2">
					<h2 className="font-semibold">Project</h2>
					<button
						onClick={fetchFiles}
						disabled={isLoadingFiles}
						className="text-sm text-blue-600 hover:text-blue-800 disabled:text-gray-400"
					>
						{isLoadingFiles ? "Loading..." : "Refresh"}
					</button>
				</div>
				<div className="flex gap-1">
					<button
						onClick={() => setViewMode("code")}
						className={`px-3 py-1 text-sm rounded ${
							viewMode === "code"
								? "bg-blue-100 text-blue-700"
								: "hover:bg-gray-100"
						}`}
					>
						Code
					</button>
					<button
						onClick={() => setViewMode("preview")}
						className={`px-3 py-1 text-sm rounded ${
							viewMode === "preview"
								? "bg-blue-100 text-blue-700"
								: "hover:bg-gray-100"
						}`}
					>
						Preview
					</button>
					<button
						onClick={() => setViewMode("split")}
						className={`px-3 py-1 text-sm rounded ${
							viewMode === "split"
								? "bg-blue-100 text-blue-700"
								: "hover:bg-gray-100"
						}`}
					>
						Split
					</button>
				</div>
			</div>

			{/* Content */}
			<div className="flex-1 flex min-h-0">
				{/* File Tree - always visible in code/split mode */}
				{viewMode !== "preview" && (
					<div className="w-64 border-r border-gray-200 overflow-hidden flex flex-col">
						<div className="px-4 py-2 text-xs font-medium text-gray-500 uppercase tracking-wider border-b border-gray-100">
							Files
						</div>
						<div className="flex-1 overflow-y-auto">
							<FileTree
								files={files}
								onFileSelect={setSelectedFile}
								selectedPath={selectedFile?.path}
							/>
						</div>
					</div>
				)}

				{/* Main content area */}
				<div className="flex-1 flex min-h-0">
					{/* Code Viewer */}
					{(viewMode === "code" || viewMode === "split") && (
						<div className={`${viewMode === "split" ? "w-1/2" : "flex-1"} p-2`}>
							{selectedFile ? (
								<CodeViewer
									filename={selectedFile.path}
									content={selectedFile.content}
								/>
							) : (
								<div className="h-full flex items-center justify-center text-gray-500">
									Select a file to view
								</div>
							)}
						</div>
					)}

					{/* Preview */}
					{(viewMode === "preview" || viewMode === "split") && (
						<div className={`${viewMode === "split" ? "w-1/2 border-l border-gray-200" : "flex-1"} p-2`}>
							<PreviewFrame
								url={previewUrl}
								projectId={projectId}
								onStartPreview={handleStartPreview}
							/>
						</div>
					)}
				</div>
			</div>
		</div>
	);
}
