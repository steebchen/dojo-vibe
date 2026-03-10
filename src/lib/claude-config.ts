import type { SandboxClient } from "@codesandbox/sdk";

export const CLAUDE_MD_CONTENT = `# Project Context

This is a Dojo onchain game with a Vite frontend, built in a Together Code Sandbox. The game core uses Dojo (ECS framework for provable games on Starknet using Cairo). The frontend uses Vite with TypeScript.

## Working Directory
All files should be created in /workspace

## Available Tools
- sozo: Dojo CLI for building, testing, deploying
- katana: Local Starknet sequencer
- torii: Automatic indexer with GraphQL API
- scarb: Cairo package manager
- node/npm/npx: Node.js runtime and package management
- vite: Frontend dev server with HMR

## Workflow - IMPORTANT: Follow these steps in order!

### Part A: Game Core (Dojo)

1. **Initialize a Dojo project:**
   \`\`\`bash
   cd /workspace && sozo init my_game && cd my_game
   \`\`\`

2. Modify models in \`src/models.cairo\` and systems in \`src/systems/actions.cairo\`

3. Build: \`sozo build\`

4. Start Katana in background:
   \`\`\`bash
   katana --dev --dev.no-fee > /tmp/katana.log 2>&1 &
   sleep 3
   \`\`\`

5. Deploy: \`sozo migrate\`

6. Start Torii in background (use the World address from migrate output):
   \`\`\`bash
   torii --world <WORLD_ADDRESS> --http.cors_origins "*" > /tmp/torii.log 2>&1 &
   sleep 3
   \`\`\`

7. Test with \`sozo execute <contract-name> <function>\`

### Part B: Frontend (Vite)

8. **Create the Vite frontend:**
   \`\`\`bash
   cd /workspace && npm create vite@latest client -- --template vanilla-ts && cd client && npm install
   \`\`\`

9. Configure vite.config.ts with \`host: '0.0.0.0'\` and \`allowedHosts: true\`

10. Build the game UI connecting to Torii GraphQL (localhost:8080) and Katana RPC (localhost:5050)

11. Start the Vite dev server:
    \`\`\`bash
    cd /workspace/client && npx vite --host 0.0.0.0 > /tmp/vite.log 2>&1 &
    sleep 3
    \`\`\`

12. Use getPreviewUrl with port 5173 to preview the frontend

## Critical Rules
- ALWAYS use \`sozo init\` to scaffold Dojo projects
- ALWAYS build with \`sozo build\` before deploying
- ALWAYS start Katana before \`sozo migrate\`
- Run Katana and Torii as background processes
- Torii GraphQL runs on port 8080
- ALWAYS run the Vite dev server with --host 0.0.0.0 and configure allowedHosts: true in vite.config
- Use getPreviewUrl with port 5173 for the frontend preview

## Tech Stack
- Cairo (language) + Dojo (ECS framework) for game core
- Starknet (L2 blockchain) + Katana (local devnet)
- Torii (indexer + GraphQL)
- Sozo (CLI)
- Vite + TypeScript for frontend (port 5173)
- Node.js + npm for frontend tooling
`;

/**
 * Initialize a sandbox with Claude Code configuration.
 * This writes the CLAUDE.md file to the workspace to provide context to Claude Code.
 */
export async function initializeSandboxWithClaudeConfig(
	sandbox: SandboxClient,
): Promise<void> {
	await sandbox.fs.writeTextFile("CLAUDE.md", CLAUDE_MD_CONTENT);
}
