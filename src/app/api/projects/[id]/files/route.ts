import { NextRequest, NextResponse } from "next/server";
import { eq, and } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { getSandbox, listFiles, readFile } from "@/lib/sandbox";

interface FileItem {
	path: string;
	content: string;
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

	// Get sandbox for this project
	const sandbox = await getSandbox(id);
	if (!sandbox) {
		return NextResponse.json({ files: [] });
	}

	try {
		// Get list of important files to display
		const filesToFetch = [
			"package.json",
			"next.config.mjs",
			"next.config.ts",
			"tsconfig.json",
			"tailwind.config.ts",
			"postcss.config.mjs",
			"app/layout.tsx",
			"app/page.tsx",
			"app/globals.css",
		];

		const files: FileItem[] = [];

		for (const filePath of filesToFetch) {
			try {
				const result = await readFile(sandbox, filePath);
				if (result.content) {
					files.push({ path: filePath, content: result.content });
				}
			} catch {
				// File doesn't exist, skip it
			}
		}

		// Also try to list and read component files
		try {
			const componentsList = await listFiles(sandbox, "components");
			for (const file of componentsList.files) {
				if (file.endsWith(".tsx") || file.endsWith(".ts")) {
					try {
						const result = await readFile(sandbox, `components/${file}`);
						if (result.content) {
							files.push({ path: `components/${file}`, content: result.content });
						}
					} catch {
						// Skip
					}
				}
			}
		} catch {
			// components folder doesn't exist
		}

		return NextResponse.json({ files });
	} catch (error) {
		console.error("Error fetching files:", error);
		return NextResponse.json({ files: [] });
	}
}
