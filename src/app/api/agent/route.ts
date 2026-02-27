import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getSession } from "@/lib/auth";

export const maxDuration = 300; // 5 minutes max for API route

export async function POST(request: NextRequest) {
	const session = await getSession();
	if (!session) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	const body = await request.json();
	const { projectId, prompt } = body;

	if (!prompt) {
		return NextResponse.json({ error: "Prompt is required" }, { status: 400 });
	}

	// Get or create project
	let project;
	if (projectId) {
		const [existing] = await db
			.select()
			.from(schema.project)
			.where(eq(schema.project.id, projectId))
			.limit(1);

		if (!existing || existing.userId !== session.userId) {
			return NextResponse.json({ error: "Project not found" }, { status: 404 });
		}
		project = existing;
	} else {
		// Create new project
		const [newProject] = await db
			.insert(schema.project)
			.values({
				userId: session.userId,
				name: prompt.slice(0, 50),
				status: "ready",
			})
			.returning();
		project = newProject;
	}

	// Create agent session
	const [agentSession] = await db
		.insert(schema.agentSession)
		.values({
			projectId: project.id,
			userId: session.userId,
			prompt,
			status: "pending",
		})
		.returning();

	// Store message in conversation for history
	let conversationId = project.conversationId;
	if (!conversationId) {
		const [newConv] = await db
			.insert(schema.conversation)
			.values({
				userId: session.userId,
				title: prompt.slice(0, 100),
			})
			.returning();
		conversationId = newConv.id;

		await db
			.update(schema.project)
			.set({ conversationId })
			.where(eq(schema.project.id, project.id));
	}

	await db.insert(schema.message).values({
		conversationId,
		role: "user",
		content: prompt,
	});

	return NextResponse.json({
		sessionId: agentSession.id,
		projectId: project.id,
	});
}
