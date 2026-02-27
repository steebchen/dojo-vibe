import { NextRequest, NextResponse } from "next/server";
import { eq, and, asc } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getSession } from "@/lib/auth";

export async function GET(
	_request: NextRequest,
	{ params }: { params: Promise<{ id: string }> },
) {
	const session = await getSession();
	if (!session) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	const { id } = await params;

	// Get the project and verify ownership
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

	// If project has no conversation, return empty messages
	if (!project.conversationId) {
		return NextResponse.json({ messages: [] });
	}

	// Fetch all messages for the conversation
	const messages = await db
		.select({
			id: schema.message.id,
			role: schema.message.role,
			content: schema.message.content,
			toolCalls: schema.message.toolCalls,
			createdAt: schema.message.createdAt,
		})
		.from(schema.message)
		.where(eq(schema.message.conversationId, project.conversationId))
		.orderBy(asc(schema.message.createdAt));

	return NextResponse.json({ messages });
}
