import { Sandbox } from "@e2b/code-interpreter";
import { eq } from "drizzle-orm";
import { db, schema } from "./db";

const E2B_API_KEY = process.env.E2B_API_KEY;

// Cache active sandboxes by project ID
const activeSandboxes = new Map<string, Sandbox>();

// Sandbox timeout: 1 hour (in milliseconds)
const SANDBOX_TIMEOUT_MS = 60 * 60 * 1000;

export async function getOrCreateSandbox(projectId: string): Promise<Sandbox> {
	// Check if we have an active sandbox in memory
	const cached = activeSandboxes.get(projectId);
	if (cached) {
		return cached;
	}

	// Check if project has a sandbox ID stored
	const [project] = await db
		.select()
		.from(schema.project)
		.where(eq(schema.project.id, projectId))
		.limit(1);

	if (project?.sandboxId) {
		// Try to reconnect to existing sandbox
		try {
			const sandbox = await Sandbox.connect(project.sandboxId, {
				apiKey: E2B_API_KEY,
			});
			activeSandboxes.set(projectId, sandbox);
			return sandbox;
		} catch (error) {
			// Sandbox no longer exists, create a new one
			console.log("Failed to reconnect to sandbox, creating new one:", error);
		}
	}

	// Create a new sandbox with longer timeout
	const sandbox = await Sandbox.create("dojo-sandbox", {
		apiKey: E2B_API_KEY,
		timeoutMs: SANDBOX_TIMEOUT_MS,
	});

	// Save sandbox ID to project
	await db
		.update(schema.project)
		.set({ sandboxId: sandbox.sandboxId })
		.where(eq(schema.project.id, projectId));

	activeSandboxes.set(projectId, sandbox);

	return sandbox;
}

export async function getSandbox(projectId: string): Promise<Sandbox | null> {
	// Check memory cache first
	const cached = activeSandboxes.get(projectId);
	if (cached) {
		return cached;
	}

	// Try to reconnect using stored sandbox ID
	const [project] = await db
		.select()
		.from(schema.project)
		.where(eq(schema.project.id, projectId))
		.limit(1);

	if (project?.sandboxId) {
		try {
			const sandbox = await Sandbox.connect(project.sandboxId, {
				apiKey: E2B_API_KEY,
			});
			activeSandboxes.set(projectId, sandbox);
			return sandbox;
		} catch {
			// Sandbox no longer exists
			return null;
		}
	}

	return null;
}

export async function destroySandbox(projectId: string): Promise<void> {
	const sandbox = activeSandboxes.get(projectId);
	if (sandbox) {
		await sandbox.kill();
		activeSandboxes.delete(projectId);
	}
}

export async function writeFile(
	sandbox: Sandbox,
	path: string,
	content: string,
): Promise<{ success: boolean }> {
	await sandbox.files.write(path, content);
	return { success: true };
}

export async function readFile(
	sandbox: Sandbox,
	path: string,
): Promise<{ content: string }> {
	const content = await sandbox.files.read(path);
	return { content };
}

export async function listFiles(
	sandbox: Sandbox,
	path: string,
): Promise<{ files: string[] }> {
	const entries = await sandbox.files.list(path);
	const files = entries.map((e) => e.name);
	return { files };
}

export async function runCommand(
	sandbox: Sandbox,
	command: string,
): Promise<{ stdout: string; stderr: string; exitCode: number }> {
	const result = await sandbox.commands.run(command, { user: "root" });
	return {
		stdout: result.stdout,
		stderr: result.stderr,
		exitCode: result.exitCode,
	};
}

export async function getPreviewUrl(sandbox: Sandbox, port: number = 5173): Promise<string> {
	const host = sandbox.getHost(port);
	// E2B returns just the hostname, we need to add the protocol
	return host.startsWith("http") ? host : `https://${host}`;
}
