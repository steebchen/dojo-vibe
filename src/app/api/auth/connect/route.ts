import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";

import { createSession } from "@/lib/auth";
import { db, schema } from "@/lib/db";

export async function POST(request: NextRequest) {
	try {
		const { address, username } = await request.json();

		if (!address || typeof address !== "string") {
			return NextResponse.json(
				{ error: "Missing wallet address" },
				{ status: 400 },
			);
		}

		const normalizedAddress = address.toLowerCase();

		const existingUser = await db.query.user.findFirst({
			where: (users, { eq }) => eq(users.id, normalizedAddress),
		});

		if (existingUser) {
			await db
				.update(schema.user)
				.set({
					name: username || existingUser.name,
				})
				.where(eq(schema.user.id, normalizedAddress));
		} else {
			await db.insert(schema.user).values({
				id: normalizedAddress,
				name: username || null,
			});
		}

		await createSession(normalizedAddress);

		return NextResponse.json({ ok: true });
	} catch (error) {
		console.error("Connect failed:", error);
		return NextResponse.json(
			{ error: "Connection failed" },
			{ status: 500 },
		);
	}
}
