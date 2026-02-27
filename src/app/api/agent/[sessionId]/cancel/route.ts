import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { activeAIRunners } from "@/lib/ai-agent-runner";

export async function POST(
	_request: NextRequest,
	{ params }: { params: Promise<{ sessionId: string }> },
) {
	const session = await getSession();
	if (!session) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	const { sessionId } = await params;

	const [agentSession] = await db
		.select()
		.from(schema.agentSession)
		.where(eq(schema.agentSession.id, sessionId))
		.limit(1);

	if (!agentSession || agentSession.userId !== session.userId) {
		return NextResponse.json({ error: "Session not found" }, { status: 404 });
	}

	// Abort the runner if it exists
	const runner = activeAIRunners.get(sessionId);
	if (runner) {
		runner.abort();
		activeAIRunners.delete(sessionId);
	}

	// Update status to cancelled
	await db
		.update(schema.agentSession)
		.set({
			status: "cancelled",
			completedAt: new Date(),
		})
		.where(eq(schema.agentSession.id, sessionId));

	return NextResponse.json({ success: true });
}
