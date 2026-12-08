---
inclusion: always
---

# Project Structure

## Root-level files of note

| File / Dir | Purpose |
|---|---|
| `gitprofile.config.ts` | All user-facing configuration — the only file that needs to change to customise a portfolio |
| `vite.config.ts` | Vite build config; reads `CONFIG.base` for deployment path |
| `src/` | React application source |
| `tests/` | Vitest unit tests (`*.test.mjs`) and Playwright browser tests (`browser/`) |
| `scripts/` | Build-time utilities (skill sync, MCP checks, log collection, etc.) |
| `e2b-api.mjs` | Optional Node service for E2B sandbox execution (not part of the static portfolio) |
| `Dockerfile` / `docker-compose*.yml` | Multi-stage Docker build; `dev`, `staging`, `prod`, `e2b-api` services |
| `nginx.conf` | nginx config for the production container |

## `src/` layout

```
src/
├── assets/
│   └── index.css          # Tailwind + daisyUI setup; custom theme definitions go here
├── components/
│   ├── gitprofile.tsx      # Root component — GitHub API calls and top-level data fetching
│   ├── avatar-card/
│   ├── blog-card/
│   ├── certification-card/
│   ├── details-card/
│   ├── education-card/
│   ├── error-page/
│   ├── experience-card/
│   ├── external-project-card/
│   ├── footer/
│   ├── github-project-card/
│   ├── lazy-image/
│   ├── publication-card/
│   ├── skill-card/
│   └── theme-changer/
├── constants/
│   └── default-themes.tsx  # List of selectable themes
├── data/
├── interfaces/
│   └── sanitized-config.tsx  # TypeScript interfaces for the config schema
├── utils/
│   └── index.tsx           # getSanitizedConfig() — applies defaults and validates config
├── main.tsx
└── vite-env.d.ts
```

## Agent tooling layout

```
.agents/skills/            # First-party and third-party agent skills (SKILL.md packages)
.agents/mcp/launch.mjs     # Shared MCP launcher used by all agent tools
.kiro/steering/            # Kiro steering files (this directory)
.kiro/hooks/               # Kiro agent hooks
scripts/                   # Maintenance scripts (skill sync, MCP check, log collection)
```

## Conventions

- One folder per portfolio section under `src/components/` — each exports a single React component
- Config shape is defined in `src/interfaces/sanitized-config.tsx`; adding a config option requires touching `gitprofile.config.ts`, the interface, `getSanitizedConfig()` in `src/utils/index.tsx`, and `README.md` (kept in sync by hand)
- Custom themes are `@plugin "daisyui/theme"` blocks in `src/assets/index.css`; `procyon` is the reference example
- Theme count is stated in two places in `README.md` — update both when adding/removing a theme
