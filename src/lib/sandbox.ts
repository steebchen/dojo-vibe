import { CommandError, type SandboxClient } from "@codesandbox/sdk";
import { eq } from "drizzle-orm";
import { getCodeSandboxSdk } from "./codesandbox";
import { db, schema } from "./db";

// Cache active sandboxes by project ID
const activeSandboxes = new Map<string, { id: string; session: SandboxClient }>();

function toSandboxPath(path: string): string {
	if (!path) {
		return ".";
	}

	let normalized = path.replace(/\\/g, "/");
	normalized = normalized.replace(/^\/project\/sandbox\/?/, "");
	normalized = normalized.replace(/^\/workspace\/?/, "");
	if (normalized.startsWith("/")) {
		normalized = normalized.slice(1);
	}
	return normalized || ".";
}

function toWorkspaceCommand(command: string, workspacePath: string): string {
	return command.replace(/\/workspace\b/g, workspacePath);
}

async function connectSandbox(sandboxId: string): Promise<{ id: string; session: SandboxClient }> {
	const sdk = getCodeSandboxSdk();
	const sandbox = await sdk.sandboxes.resume(sandboxId);
	const session = await sandbox.connect();
	return { id: sandbox.id, session };
}

export async function getOrCreateSandbox(projectId: string): Promise<SandboxClient> {
	const cached = activeSandboxes.get(projectId);
	if (cached) {
		return cached.session;
	}

	const [project] = await db
		.select()
		.from(schema.project)
		.where(eq(schema.project.id, projectId))
		.limit(1);

	if (project?.sandboxId) {
		try {
			const connected = await connectSandbox(project.sandboxId);
			activeSandboxes.set(projectId, connected);
			return connected.session;
		} catch (error) {
			console.log("Failed to reconnect to sandbox, creating new one:", error);
		}
	}

	const sdk = getCodeSandboxSdk();
	const sandbox = await sdk.sandboxes.create();
	const session = await sandbox.connect();

	await db
		.update(schema.project)
		.set({ sandboxId: sandbox.id })
		.where(eq(schema.project.id, projectId));

	activeSandboxes.set(projectId, { id: sandbox.id, session });
	return session;
}

export async function getSandbox(projectId: string): Promise<SandboxClient | null> {
	const cached = activeSandboxes.get(projectId);
	if (cached) {
		return cached.session;
	}

	const [project] = await db
		.select()
		.from(schema.project)
		.where(eq(schema.project.id, projectId))
		.limit(1);

	if (!project?.sandboxId) {
		return null;
	}

	try {
		const connected = await connectSandbox(project.sandboxId);
		activeSandboxes.set(projectId, connected);
		return connected.session;
	} catch {
		return null;
	}
}

export async function destroySandbox(projectId: string): Promise<void> {
	const sdk = getCodeSandboxSdk();
	const sandbox = activeSandboxes.get(projectId);
	if (!sandbox) {
		return;
	}

	await sdk.sandboxes.hibernate(sandbox.id);
	activeSandboxes.delete(projectId);
}

export async function writeFile(
	sandbox: SandboxClient,
	path: string,
	content: string,
): Promise<{ success: boolean }> {
	await sandbox.fs.writeTextFile(toSandboxPath(path), content);
	return { success: true };
}

export async function readFile(
	sandbox: SandboxClient,
	path: string,
): Promise<{ content: string }> {
	const content = await sandbox.fs.readTextFile(toSandboxPath(path));
	return { content };
}

export async function listFiles(
	sandbox: SandboxClient,
	path: string,
): Promise<{ files: string[] }> {
	const entries = await sandbox.fs.readdir(toSandboxPath(path));
	const files = entries.map((e) => e.name);
	return { files };
}

export async function runCommand(
	sandbox: SandboxClient,
	command: string,
): Promise<{ stdout: string; stderr: string; exitCode: number }> {
	const mappedCommand = toWorkspaceCommand(command, sandbox.workspacePath);

	try {
		const stdout = await sandbox.commands.run(mappedCommand, {
			cwd: sandbox.workspacePath,
		});
		return {
			stdout,
			stderr: "",
			exitCode: 0,
		};
	} catch (error) {
		if (error instanceof CommandError) {
			return {
				stdout: error.output,
				stderr: error.output,
				exitCode: error.exitCode,
			};
		}
		throw error;
	}
}

export async function getPreviewUrl(sandbox: SandboxClient, port: number = 5173): Promise<string> {
	try {
		await sandbox.ports.waitForPort(port, { timeoutMs: 20000 });
	} catch {
		// Ignore timeout and still return host URL.
	}
	return sandbox.hosts.getUrl(port);
}

export type SandboxSession = SandboxClient;
