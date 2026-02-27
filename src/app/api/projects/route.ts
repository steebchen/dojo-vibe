import { NextRequest, NextResponse } from "next/server";
import { eq, desc } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getSession } from "@/lib/auth";

export async function GET(request: NextRequest) {
	const session = await getSession();
	if (!session) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	const { searchParams } = new URL(request.url);
	const latest = searchParams.get("latest") === "true";

	if (latest) {
		// Get the most recent project for this user
		const [project] = await db
			.select()
			.from(schema.project)
			.where(eq(schema.project.userId, session.userId))
			.orderBy(desc(schema.project.createdAt))
			.limit(1);

		return NextResponse.json({ project: project || null });
	}

	const projects = await db
		.select()
		.from(schema.project)
		.where(eq(schema.project.userId, session.userId))
		.orderBy(desc(schema.project.createdAt));

	return NextResponse.json({ projects });
}

export async function POST(request: NextRequest) {
	const session = await getSession();
	if (!session) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	const body = await request.json();
	const { name, conversationId } = body;

	if (!name) {
		return NextResponse.json({ error: "Name is required" }, { status: 400 });
	}

	// Create project record
	const [project] = await db
		.insert(schema.project)
		.values({
			userId: session.userId,
			conversationId,
			name,
			status: "ready",
		})
		.returning();

	return NextResponse.json({ project });
}
