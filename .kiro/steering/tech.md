---
inclusion: always
---

# GitProfile technical guidance

- Follow the root `AGENTS.md` for project conventions, architecture, commands, and security requirements.
- This is a React + TypeScript + Vite static portfolio with optional, separate Node E2B API services.
- Keep the main app compatible with the Node version specified in the root Dockerfile. Optional SDK workspaces may have separate runtime requirements.
- Make portfolio content changes in `gitprofile.config.ts`; avoid source edits for profile data.
- Use `npm ci`, `npm test`, `npm run lint`, and `npm run prettier` for relevant validation.
- Never put credentials in source, MCP configuration, Docker build arguments, or frontend environment variables.
