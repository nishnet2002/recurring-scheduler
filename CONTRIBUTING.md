# Contributing to Recurring Schedule

This document defines the repository's **branching**, **versioning**, **CI**, and **release/deployment** workflow.

## Branching Strategy (GitHub Flow)

We use **GitHub Flow** — a single long-lived branch suited for a continuously deployed PWA:

- `main` is always green and deployable. Every merge to `main` automatically deploys to GitHub Pages.
- Create short-lived branches from an up-to-date `main` using descriptive prefixes:
  - `feat/<short-slug>` — new user-facing features
  - `fix/<short-slug>` — bug fixes
  - `refactor/<short-slug>` — internal restructuring without behavioral changes
  - `docs/<short-slug>` — documentation only
  - `chore/<short-slug>` — tooling, CI, dependencies, or releases
- Use **Conventional Commits** (`feat:`, `fix:`, `refactor:`, `docs:`, `chore:`).
- Open a Pull Request into `main` and wait for all required checks in `.github/workflows/ci.yml` to pass before merging.

No `develop` or long-lived `release/*` branches are maintained.

---

## Versioning Policy (SemVer + Decoupled Schema Version)

App versions follow **Semantic Versioning (`MAJOR.MINOR.PATCH`)** with `package.json` as the single source of truth (`vite.config.ts` and `vitest.config.ts` both read it automatically and inject `__APP_VERSION__`, `__GIT_SHA__`, and `__BUILD_TIME__` into the app and `<meta name="app-version">`):

| Change Type | Bump | Command |
| --- | --- | --- |
| Breaking user workflow, import/export, or sync-code contract | `MAJOR` | `npm run version:bump -- major` |
| New user-facing feature or UI milestone | `MINOR` | `npm run version:bump -- minor` |
| Bug fix, UX polish, accessibility fix, or performance improvement | `PATCH` | `npm run version:bump -- patch` |
| Docs, tests, CI, or scripts only (no runtime app changes) | None | — |

### Rules
1. Always bump via `npm run version:bump -- <patch|minor|major|X.Y.Z>` so `package.json` and `package-lock.json` (`version` and `packages[""].version`) stay strictly synchronized.
2. Add a matching non-empty `## [X.Y.Z] - YYYY-MM-DD` section to `CHANGELOG.md`.
3. `CURRENT_SCHEMA_VERSION` in `src/constants/version.ts` is **decoupled** from the app version — only increment it when the IndexedDB or JSON backup format changes (alongside a migration in `src/db/migrations.ts`).
4. Verify locally before opening a PR:
   ```bash
   node scripts/check-version.mjs --base origin/main
   ```

PR CI enforces this automatically: any PR modifying runtime app files (`src/` excluding tests, `public/`, `index.html`, or `vite.config.ts`) must bump the version and include release notes in `CHANGELOG.md`.

---

## CI, Deployment & Automated Releases

| Workflow | Trigger | Purpose |
| --- | --- | --- |
| [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) | Pull requests & pushes to `main` | Runs version/changelog guard, `typecheck`, `lint`, `design:check`, Vitest unit tests, production `build`, and Playwright desktop + mobile E2E & axe-core checks |
| [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) | Pushes to `main` (or manual dispatch) | Verifies version metadata, checks, builds `dist/`, and deploys continuously to GitHub Pages |
| [`.github/workflows/release.yml`](./.github/workflows/release.yml) | Pushes to `main` touching `package.json` or `CHANGELOG.md` (or manual dispatch) | Checks if tag `vX.Y.Z` exists; if not, extracts notes from `CHANGELOG.md`, tags the commit, and publishes a GitHub Release |

---

## Local Pre-PR Checklist

```bash
npm run version:check
npm run typecheck
npm run lint
npm test
npm run design:check
npm run build
npm run test:e2e
```

For major UI milestones, run `npm run design:scan` across all of `src/` as well.
