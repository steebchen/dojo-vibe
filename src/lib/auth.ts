import { eq } from "drizzle-orm";
import { cookies } from "next/headers";

import { db, schema } from "./db";

const SESSION_COOKIE_NAME = "myapp_session";
const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 7; // 7 days

export async function getSession() {
	const cookieStore = await cookies();
	const sessionId = cookieStore.get(SESSION_COOKIE_NAME)?.value;

	if (!sessionId) {
		return null;
	}

	const session = await db.query.session.findFirst({
		where: (sessions, { eq }) => eq(sessions.id, sessionId),
		with: {
			user: true,
		},
	});

	if (!session || session.expiresAt < new Date()) {
		return null;
	}

	return session;
}

export async function createSession(userId: string) {
	const expiresAt = new Date(Date.now() + SESSION_DURATION_SECONDS * 1000);

	const [session] = await db
		.insert(schema.session)
		.values({
			userId,
			expiresAt,
		})
		.returning();

	const cookieStore = await cookies();
	cookieStore.set(SESSION_COOKIE_NAME, session.id, {
		httpOnly: true,
		secure: process.env.NODE_ENV === "production",
		sameSite: "lax",
		expires: expiresAt,
		path: "/",
	});

	return session;
}

export async function deleteSession() {
	const cookieStore = await cookies();
	const sessionId = cookieStore.get(SESSION_COOKIE_NAME)?.value;

	if (sessionId) {
		await db.delete(schema.session).where(eq(schema.session.id, sessionId));
		cookieStore.delete(SESSION_COOKIE_NAME);
	}
}

export { SESSION_COOKIE_NAME };
