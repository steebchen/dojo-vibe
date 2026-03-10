# Repository Guidelines

## Project Structure & Module Organization
- Core app code lives in `src/`.
- Route handlers and pages use the App Router under `src/app/` (for example `src/app/api/*` for API routes and `src/app/dashboard/*` for product UI).
- Reusable UI components are in `src/components/` (`chat/`, `project/`).
- Shared runtime logic and integrations (auth, DB, agent runners, config) live in `src/lib/`.
- Database schema and migration tooling are in `drizzle/` with config in `drizzle.config.ts`.
- Static assets are in `public/`. Keep one-off experiments in `e2b-template/` isolated from app logic.

## Build, Test, and Development Commands
- `pnpm dev`: run local development server on `http://localhost:3031`.
- `pnpm build`: create production build.
- `pnpm start`: run built app on port `3031`.
- `pnpm lint`: run ESLint (Next.js core-web-vitals + TypeScript rules).
- `pnpm db:generate`: generate Drizzle migration artifacts.
- `pnpm db:push`: push schema changes to the configured database.
- `pnpm db:studio`: open Drizzle Studio for schema inspection.

## Coding Style & Naming Conventions
- Language: TypeScript (`.ts`/`.tsx`) with `strict` mode enabled.
- Use 2-space indentation, double quotes, and trailing semicolons to match existing files.
- Components/pages: `PascalCase` for React components, route segment folders in lowercase.
- Utilities/hooks: `camelCase` exports; hooks prefixed with `use` (for example `useAgentSession`).
- Use `@/*` path alias for imports from `src/`.

## Testing Guidelines
- No dedicated automated test suite is configured yet.
- Minimum gate for changes: `pnpm lint` and a manual smoke test of impacted routes/API endpoints.
- If adding tests, place them near source as `*.test.ts`/`*.test.tsx` and add a `test` script in `package.json`.

## Commit & Pull Request Guidelines
- Current history is minimal (`init`), so use Conventional Commits going forward (for example `feat(chat): stream tool calls`, `fix(api): handle missing sessionId`).
- Keep commits focused and reversible; avoid mixing refactors with behavior changes.
- PRs should include: purpose summary, scope of changes, validation steps (commands run), linked issue/task, and screenshots for UI changes.

## Security & Configuration Tips
- Store secrets in `.env`; never commit credentials.
- Validate required environment variables in `src/lib/config.ts` and fail fast on missing values.
- Review API route inputs with `zod` where applicable.
