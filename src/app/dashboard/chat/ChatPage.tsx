"use client";

import { useState, useCallback } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { AgentChat } from "@/components/chat/AgentChat";
import { ProjectViewer } from "@/components/project/ProjectViewer";

export function ChatPage() {
	const searchParams = useSearchParams();
	const router = useRouter();
	const initialProjectId = searchParams.get("projectId") ?? undefined;
	const [projectId, setProjectId] = useState<string | undefined>(initialProjectId);

	const handleProjectCreated = useCallback((newProjectId: string) => {
		setProjectId(newProjectId);
		// Update URL so refresh keeps user on the same project
		router.replace(`/dashboard/chat?projectId=${newProjectId}`, { scroll: false });
	}, [router]);

	return (
		<div className="h-screen flex flex-col bg-gray-50 overflow-hidden">
			{/* Header */}
			<header className="flex-shrink-0 bg-white border-b border-gray-200">
				<div className="px-4 py-3 flex items-center justify-between">
					<div className="flex items-center gap-4">
						<Link href="/dashboard" className="text-gray-600 hover:text-gray-900">
							← Back
						</Link>
						<h1 className="text-xl font-semibold">Dojo Vibe Code</h1>
					</div>
					<Link
						href="/api/auth/logout"
						className="text-sm text-gray-600 hover:text-gray-900"
					>
						Sign out
					</Link>
				</div>
			</header>

			{/* Main content - full width */}
			<main className="flex-1 min-h-0 p-4">
				<div className="grid grid-cols-1 lg:grid-cols-2 gap-4 h-full">
					{/* Chat Panel - Using Agent SDK */}
					<AgentChat projectId={initialProjectId} onProjectCreated={handleProjectCreated} />

					{/* Project Viewer Panel */}
					{projectId ? (
						<ProjectViewer projectId={projectId} />
					) : (
						<div className="bg-white rounded-lg shadow-sm border border-gray-200 flex items-center justify-center">
							<div className="text-center text-gray-500">
								<h3 className="font-medium mb-2">Project Preview</h3>
								<p className="text-sm">
									Start a conversation to generate your app
								</p>
							</div>
						</div>
					)}
				</div>
			</main>
		</div>
	);
}
