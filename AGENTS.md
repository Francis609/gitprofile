# AGENTS.md

Guidance for AI coding agents working in this repository.

## What this project is

GitProfile is a **fork-first portfolio template**. The browser fetches profile, avatar, bio, and repositories from GitHub public APIs at runtime; the optional E2B code-execution feature uses a separate Node API service.

Most people arrive here by forking the repo and deploying it to GitHub Pages. Assume that is the task unless told otherwise.

## Tech stack

<!-- tech-stack:start -->

- **Runtime:** Node.js `22.x`
- **UI:** React + React DOM `^19.2.8`
- **Language:** TypeScript `^6.0.3`
- **Build:** Vite (Rolldown) `^8.2.2`
- **Styling:** Tailwind CSS + daisyUI `^4.3.3` / `^5.7.22`
- **Data fetching:** Axios `^1.20.0`
- **Dates:** date-fns `^4.4.0`
- **Icons:** react-icons `^5.7.0`
- **Sanitization:** DOMPurify `^3.5.1`
- **Monitoring:** Sentry `^11.23.0`
- **Sandbox execution:** E2B `^2.9.1`
- **Blog posts:** @arifszn/blog-js `^2.0.6`
- **Unit tests:** Vitest `^5.1.2`
- **Browser tests:** Playwright `^1.65.2`
- **Lint and format:** ESLint + Prettier `^10.9.1` / `^3.9.6`
- **PWA:** vite-plugin-pwa `^1.3.0`
- **Deployment:** GitHub Pages or Docker (multi-stage) + nginx

<!-- tech-stack:end -->

The block above is generated from `package.json` and `Dockerfile`. Run `npm run skills:update` after dependency changes; `npm run skills:check` (wired into CI) fails when it drifts.

## Customizing a portfolio: edit one file

**`gitprofile.config.ts` is the only file that needs to change to customize a portfolio.** Do not edit anything under `src/` to change someone's name, links, jobs, skills or projects — every one of those is a config value.

`github.username` is the only required option. Every other section can be left empty or as an empty array, which hides that section from the rendered page.

### The `base` option is the most common source of breakage

`base` must match the deployment target, or the site builds fine and then loads without CSS or JavaScript:

- Deploying to `https://<USERNAME>.github.io` → `base: '/'`
- Deploying to `https://<USERNAME>.github.io/<REPO_NAME>` → `base: '/<REPO_NAME>/'` (leading and trailing slash)
- Deploying to Vercel, Netlify or a custom domain → `base: '/'`

It is read by `vite.config.ts`, not by the React app, so a change to it only takes effect on rebuild. Note that `base` is deliberately absent from the `SanitizedConfig` interface for this reason.

## Layout

| Path                                  | What lives there                                                   |
| ------------------------------------- | ------------------------------------------------------------------ |
| `gitprofile.config.ts`                | All user-facing configuration                                      |
| `src/components/gitprofile.tsx`       | Root component; GitHub API calls and data fetching                 |
| `src/components/*/`                   | One folder per portfolio section (avatar, skills, experience, …)   |
| `src/interfaces/sanitized-config.tsx` | The config schema, as TypeScript interfaces                        |
| `src/utils/index.tsx`                 | `getSanitizedConfig()` — applies defaults and validates config     |
| `src/constants/default-themes.tsx`    | The list of selectable themes                                      |
| `src/assets/index.css`                | Tailwind and daisyUI setup, plus custom themes                     |
| `tests/`                              | Vitest unit/config tests and Playwright browser tests              |
| `scripts/sync-agent-skills.mjs`       | Validates agent skills and regenerates the generated doc blocks    |
| `scripts/repo-status.mjs`             | Prints git, skill-package and key-script status (`npm run status`) |
| `.agents/skills/`                     | Local agent skills (`SKILL.md` packages)                           |
| `scripts/collect-compose-logs.mjs`    | Locally saves/redacts Compose logs and summarizes status/errors    |
| `e2b-api.mjs`                         | Optional Node service that runs code in an E2B sandbox             |
| `Dockerfile`, `docker-compose*.yml`   | Dev, staging, production and E2B container targets                 |

## Themes

There are 36 themes: 35 from daisyUI plus one custom theme, `procyon`.

The selectable list lives in `themeConfig.themes` in `gitprofile.config.ts`; removing an entry takes it out of the dropdown. Custom themes are defined as `@plugin "daisyui/theme"` blocks in `src/assets/index.css` — `procyon` is the worked example to copy.

If you add or remove a theme, update the count in `README.md`, which states it in two places.

## Adding a config option

Changing the shape of the config means touching four places, in this order:

1. `gitprofile.config.ts` — add the option with a sensible default and a comment
2. `src/interfaces/sanitized-config.tsx` — add it to the matching interface
3. `src/utils/index.tsx` — handle it in `getSanitizedConfig()` so a missing value falls back safely
4. `README.md` — the config block under **Customization** is a verbatim copy of `gitprofile.config.ts`, so update it there too, and add or extend the relevant `###` section

Step 4 matters: the README block and the config file are kept in sync by hand and drift easily.

## Commands

```shell
npm ci                         # reproducible dependency install
npm run dev                    # Vite at http://localhost:5173/ (path follows `base`)
npm run dev:local              # Vite dev server bound to all interfaces
npm run preview:local          # preview the production build on all interfaces
npm run preview:staging        # preview the staging build on all interfaces
npm run preview:production     # preview the production build on all interfaces
npm run lint                   # ESLint, zero warnings allowed
npm run prettier               # formatting check
npm run build                  # type-check and production build
npm run build:local            # production-mode build
npm run build:staging          # type-check and staging build
npm run build:github-pages     # type-check and GitHub Pages build
npm test                       # production build plus all Vitest tests
npm run test:smoke             # smoke tests against running dev/staging/prod services
npm run test:live-api          # live GitHub test; requires opt-in environment variables
npm run test:browser           # Playwright browser tests
npm run test:e2e               # Playwright end-to-end tests (same suite)
npm run skills:check           # validate agent skills and generated doc blocks
npm run skills:update          # regenerate generated doc blocks
npm run logs:collect           # save and summarize recent Compose logs locally
npm run logs:collect -- --since 24h --tail 500  # choose collection window and line cap
npm run status                 # concise repository/skills status report
npm run preview                # Vite preview with default settings
```

The test workflow runs lint, Prettier, production build, `npm test`, an opt-in live GitHub API test against `octocat`, Compose smoke tests, Playwright, Trivy, and the skill check on pushes, pull requests, and its scheduled run. On failure it captures bounded Compose service logs into the GitHub Actions step summary before teardown; GitHub Actions remains the CI run log. The Pages deploy workflow separately runs `npm ci` and `npm run build -- --mode github-pages`. `npm run prettier:fix` and `npm run lint:fix` apply automatic fixes.

Tests live under `tests/`: `*.test.mjs` are Vitest tests, `smoke.test.mjs` needs dev/staging/prod services, `live-github-api.test.mjs` is skipped unless enabled, and `tests/browser/` is the Playwright suite. For TLS dev smoke tests, set `DEV_URL=https://127.0.0.1:5173/`; defaults use plain HTTP. The live API test requires `RUN_LIVE_API_TESTS=true` and `LIVE_GITHUB_USERNAME=octocat`. `npm run build` is the static type/build check; distinguish it from runtime tests when reporting verification.

## Agent skills

Skills live in `.agents/skills/<name>/SKILL.md`. Each one is a small package with YAML frontmatter (`name`, `description`) plus instructions. `scripts/sync-agent-skills.mjs` validates the frontmatter, checks every referenced `npm run <script>` and repository path, and keeps generated blocks (this tech stack and the maintenance skill's command list) in sync.

- `npm run skills:check` — read-only validation; fails on stale generated blocks. CI runs this.
- `npm run skills:update` — rewrites only the content between `<!-- tech-stack:start -->`/`<!-- tech-stack:end -->` and `<!-- commands:start -->`/`<!-- commands:end -->` markers.

After adding a skill, adding an npm script, or changing dependencies, run `npm run skills:update` and commit the regenerated blocks.

## Things worth knowing

- **GitHub API rate limits.** Requests are unauthenticated, so a dev session that reloads repeatedly will hit HTTP 403 rate limiting. That is expected and is not a bug in the code.
- **Node.js 20+** is required by Vite 8 and ESLint 10; CI and the Docker images use Node 22.
- **Sentry** is opt-in. The browser SDK initializes only when `VITE_SENTRY_DSN` is set; that DSN is public in the client bundle. `e2b-api.mjs` uses server-only `SENTRY_DSN`. Keep secret-bearing credentials out of Vite variables and build args.
- **E2B is optional.** `e2b-api.mjs` exposes `POST /api/e2b/run`, proxied by Vite at `/api` in development. It needs `E2B_API_KEY` in ignored local `.env` or a CI secret and is started with `docker compose --profile e2b up -d --build e2b-api`. The portfolio itself does not call it. Never commit the key or pass it as a build argument.
- **Docker Compose** defines `dev`, `staging`, `prod` and `e2b-api` services. The dev service runs Vite with `VITE_OFFLINE_MOCK=true`; staging and production serve the built `dist/` through nginx.
- **Blog posts** come from Medium or dev.to via `@arifszn/blog-js`. `blog.limit` defaults to 5 and is not capped in this codebase; the documented maximum of 10 comes from the upstream source.
- **`dist/` is generated** and git-ignored. Deployment builds it in CI; never commit it.
- **Deployment** is `.github/workflows/deploy.yml`, triggered on push to `main`; it builds with `npm run build -- --mode github-pages`. GitHub Pages must have **Source** set to **GitHub Actions**.
- **Local log collection** uses `npm run logs:collect`; output is ignored under `logs/`, redacted locally, and never uploaded by this command. Windows Task Scheduler is configured for daily collection.

## Conventions

Match the surrounding code. TypeScript throughout, function components with hooks, Tailwind utility classes with daisyUI semantic colors (`bg-base-100`, `text-primary`) rather than hard-coded palette values, so that all 36 themes keep working. Formatting is Prettier's, enforced in CI — do not hand-format.
