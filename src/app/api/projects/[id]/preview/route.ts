import { NextRequest, NextResponse } from "next/server";
import { eq, and } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { getSandbox, runCommand, getPreviewUrl } from "@/lib/sandbox";

export async function POST(
	_request: NextRequest,
	{ params }: { params: Promise<{ id: string }> },
) {
	const session = await getSession();
	if (!session) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	const { id } = await params;

	const [project] = await db
		.select()
		.from(schema.project)
		.where(
			and(
				eq(schema.project.id, id),
				eq(schema.project.userId, session.userId),
			),
		)
		.limit(1);

	if (!project) {
		return NextResponse.json({ error: "Project not found" }, { status: 404 });
	}

	// Get the sandbox
	const sandbox = await getSandbox(id);
	if (!sandbox) {
		return NextResponse.json({ error: "Sandbox not found. Please start a new chat to create the project again." }, { status: 404 });
	}

	try {
		// Start the dev server (runs in background)
		// Using & to run in background since we can't wait for it
		await runCommand(sandbox, "cd /workspace/client && npx vite --host 0.0.0.0 &");

		// Wait a moment for the server to start
		await new Promise(resolve => setTimeout(resolve, 3000));

		// Get the preview URL
		const previewUrl = await getPreviewUrl(sandbox, 5173);

		// Save to database
		await db
			.update(schema.project)
			.set({ previewUrl })
			.where(eq(schema.project.id, id));

		return NextResponse.json({ previewUrl });
	} catch (error) {
		console.error("Failed to start preview:", error);
		return NextResponse.json({ error: "Failed to start preview server" }, { status: 500 });
	}
}

export async function GET(
	_request: NextRequest,
	{ params }: { params: Promise<{ id: string }> },
) {
	const session = await getSession();
	if (!session) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	const { id } = await params;

	const [project] = await db
		.select()
		.from(schema.project)
		.where(
			and(
				eq(schema.project.id, id),
				eq(schema.project.userId, session.userId),
			),
		)
		.limit(1);

	if (!project) {
		return NextResponse.json({ error: "Project not found" }, { status: 404 });
	}

	return NextResponse.json({ previewUrl: project.previewUrl });
}
