---
name: gitprofile-maintenance
description: Review this GitProfile repository's untracked and modified files, explain their purpose and diffs, fix failing tests, run builds/tests/lint/Trivy, or update the displayed profile and social links using only handles explicitly provided by the user.
---

# GitProfile maintenance

Use this Skill for code review, test repair, security scans, and profile configuration in this repository.

## Repository rules

- Read `AGENTS.md` first and follow its repository-specific guidance.
- Review `git status --short` and relevant diffs before editing. Never discard or overwrite unrelated user changes.
- Treat `gitprofile.config.ts` as the source for displayed profile content. Do not change `src/` to configure a person or social account.
- Keep existing values unless the user explicitly requests a change. Never invent names, usernames, URLs, or social handles. Use only account identifiers and URLs supplied by the user or already configured in the file.
- Explain which files are untracked or modified and what their contents do when asked to review project changes.

## Profile updates

- Update `github.username` only when the user identifies the GitHub account to display.
- Map supplied social profile URLs or handles to the matching `social` keys in `gitprofile.config.ts` (for example `linkedin`, `x`, `mastodon`, `instagram`, `medium`, `dev`, or `website`). Preserve blank values for accounts the user has not supplied.
- Check `blog.username` independently; only set it when the user provides the matching Medium or dev.to username.
- Validate the profile change with `npm run build` and `npm run lint`. Run the configured test suites when relevant.
- If the app is already running, verify the profile at the configured local app URL; do not claim a visual change was checked unless a browser check was actually run.
- Keep E2B sandbox execution restricted to the local Vite development proxy and loopback Compose bindings. Never publish the E2B API service directly; deployment exposure requires a separately reviewed, shared rate limiter and abuse controls.
- E2B execution requires a server-only `E2B_API_KEY`, a high-entropy `E2B_API_ACCESS_TOKEN`, explicit trusted `E2B_ALLOWED_ORIGINS`, and bounded request, rate, daily-budget, and concurrency settings. Never expose the access token to browser code or `VITE_` variables.
- Treat `gitprofile.config.ts` fields as public portfolio content. Confirm publication intent before changing personal profile facts.

## Commands

The command list is generated from `package.json`. After adding or renaming an npm script, run `npm run skills:update`, then commit the regenerated block. Use `npm run skills:check` to validate skills and generated documentation.

<!-- commands:start -->

```shell
npm run dev                 # start the Vite dev server
npm run dev:local           # start the dev server on all interfaces
npm run build               # type-check and build for production
npm run build:github-pages  # build with the GitHub Pages base path
npm run lint                # run ESLint with zero warnings allowed
npm run lint:fix            # apply ESLint fixes
npm run prettier            # check formatting
npm run prettier:fix        # apply formatting
npm run test                # build, then run the unit and config tests
npm run test:smoke          # run smoke tests against running services
npm run test:smoke:compose  # build isolated Compose services and run smoke tests
npm run test:live-api       # run the opt-in live GitHub API check
npm run test:browser        # run Playwright browser tests
npm run test:e2e            # run Playwright end-to-end tests
npm run skills:check        # validate skills and generated doc blocks
npm run skills:update       # regenerate the generated doc blocks
npm run mcp:check           # validate MCP server wiring across agent tools
npm run status              # show a concise repository/skills status report
npm run logs:collect        # collect and redact local Compose service logs
```

<!-- commands:end -->

## Review and test workflow

1. Inspect `git status --short`, `git diff --check`, and `git diff`; inspect untracked files directly because they do not appear in ordinary diffs.
2. Explain each requested changed or untracked file in concrete terms. Do not stage, commit, or clean up files unless requested.
3. Review repository leftovers by category (IDE settings, personal assets, scripts, and run configurations); distinguish generated/local artifacts from application changes and never remove them without authorization.
4. For test failures, reproduce the failing command, inspect its test and runtime configuration, make the smallest targeted fix, then rerun the failed check.
5. Run the applicable checks:
   - Use the generated commands above for `test`, `test:browser`, `lint`, `prettier` and `skills:check`.
   - Run `npm run mcp:check` after editing any MCP config or `.agents/mcp/launch.mjs`.
   - For the TLS dev container, set `$env:DEV_URL='https://127.0.0.1:5173/'` before `npm run test:smoke`; omit the override only when dev is plain HTTP.
   - `trivy fs --scanners vuln,misconfig,secret --severity UNKNOWN,LOW,MEDIUM,HIGH,CRITICAL .`
6. Report each check as passed, failed, or not run. Include the specific first failure and do not imply unrun checks passed.

## Containers

- Before diagnosing a container, inspect `docker ps -a` and the relevant Compose/Dockerfile configuration, then run `docker logs <container>` for the affected container.
- For the TLS Compose profile, the dev service uses HTTPS on port 5173; staging and production use HTTPS on 8444 and 8443 respectively.
- Report container health and host port publication separately.
