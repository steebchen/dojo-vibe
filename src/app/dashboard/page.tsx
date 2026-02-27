import { redirect } from "next/navigation";
import Link from "next/link";
import { eq, desc } from "drizzle-orm";

import { getSession } from "@/lib/auth";
import { db, schema } from "@/lib/db";

export default async function DashboardPage() {
	const session = await getSession();

	if (!session) {
		redirect("/login");
	}

	const user = session.user;

	// Fetch user's projects
	const projects = await db
		.select()
		.from(schema.project)
		.where(eq(schema.project.userId, user.id))
		.orderBy(desc(schema.project.createdAt))
		.limit(10);

	return (
		<div className="min-h-screen bg-gray-50">
			<nav className="border-b bg-white">
				<div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4">
					<h1 className="text-xl font-bold">Dojo Vibe Coder</h1>
					<div className="flex items-center gap-4">
						<span className="text-gray-600 font-mono text-sm">
							{user.id.slice(0, 6)}...{user.id.slice(-4)}
						</span>
						<a
							href="/api/auth/logout"
							className="rounded-md bg-gray-100 px-4 py-2 text-sm text-gray-700 transition-colors hover:bg-gray-200"
						>
							Sign out
						</a>
					</div>
				</div>
			</nav>

			<main className="mx-auto max-w-7xl px-4 py-8">
				{/* Quick Actions */}
				<div className="mb-8">
					<Link
						href="/dashboard/chat"
						className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-6 py-3 text-white font-medium hover:bg-blue-700 transition-colors"
					>
						<svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
							<path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
						</svg>
						Build New App
					</Link>
				</div>

				{/* Projects Grid */}
				<div className="mb-8">
					<h2 className="text-lg font-semibold mb-4">Your Projects</h2>
					{projects.length === 0 ? (
						<div className="rounded-lg bg-white p-8 text-center shadow-sm">
							<p className="text-gray-500 mb-4">You haven&apos;t created any projects yet.</p>
							<Link
								href="/dashboard/chat"
								className="text-blue-600 hover:text-blue-800 font-medium"
							>
								Create your first app →
							</Link>
						</div>
					) : (
						<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
							{projects.map((project) => (
								<div
									key={project.id}
									className="rounded-lg bg-white p-4 shadow-sm border border-gray-200 hover:border-blue-300 transition-colors"
								>
									<h3 className="font-medium mb-1">{project.name}</h3>
									<p className="text-sm text-gray-500 mb-3">
										Status: <span className="capitalize">{project.status}</span>
									</p>
									<div className="flex gap-2">
										<Link
											href={`/dashboard/chat?projectId=${project.id}`}
											className="text-sm text-blue-600 hover:text-blue-800"
										>
											Open
										</Link>
										{project.previewUrl && (
											<a
												href={project.previewUrl}
												target="_blank"
												rel="noopener noreferrer"
												className="text-sm text-gray-600 hover:text-gray-800"
											>
												Preview
											</a>
										)}
									</div>
								</div>
							))}
						</div>
					)}
				</div>

				{/* User Profile */}
				<div className="rounded-lg bg-white p-6 shadow-sm">
					<h2 className="mb-4 text-lg font-semibold">Your Profile</h2>
					<dl className="space-y-2 text-sm">
						<div className="flex">
							<dt className="w-24 text-gray-500">Address:</dt>
							<dd className="text-gray-900 font-mono">{user.id}</dd>
						</div>
						{user.name && (
							<div className="flex">
								<dt className="w-24 text-gray-500">Name:</dt>
								<dd className="text-gray-900">{user.name}</dd>
							</div>
						)}
					</dl>
				</div>
			</main>
		</div>
	);
}
