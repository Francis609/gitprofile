---
inclusion: always
---

# Product

GitProfile is a fork-first static portfolio template. Users fork the repo, set their GitHub username in `gitprofile.config.ts`, and deploy to GitHub Pages. The deployed site fetches profile data, avatar, bio, and repositories from GitHub's public APIs at runtime — no backend required for the portfolio itself.

## Key user-facing features

- Auto-generated GitHub project listing (automatic or manual selection)
- Skills, experience, education, certifications, publications sections
- External project cards
- Blog post integration (Medium or dev.to via `@arifszn/blog-js`)
- 36 selectable themes (35 daisyUI + 1 custom `procyon`)
- SEO meta tags, Google Analytics, Hotjar, Sentry
- Optional PWA support
- Optional E2B code-execution sandbox (separate Node service, not part of the static portfolio)

## Configuration

All user-facing content lives in `gitprofile.config.ts`. Do not edit `src/` to change profile data, jobs, links, or skills — every value is a config key. The only required key is `github.username`.

The `base` option in the config must match the deployment path (e.g. `/gitprofile/` for a project-pages deploy) or the site will load without CSS/JS.
