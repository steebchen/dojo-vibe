import { NextRequest, NextResponse } from "next/server";
import { eq, and } from "drizzle-orm";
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

	return NextResponse.json({ project });
}

export async function DELETE(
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

	// Delete project
	await db.delete(schema.project).where(eq(schema.project.id, id));

	return NextResponse.json({ success: true });
}
