# ISP UI Template

React + TypeScript + Vite, Node.js LTS. Root: `minimal`; `presets/isp-app`: custom ISP shell; `presets/isp-admin`: AdminBase. Read only the selected preset's README and AGENTS first; consult detailed docs as needed.

- UI layers in `src`: `ui` (base components) → `components` → `modules` (sections) → `pages`. Imports point upward only: `ui` may import `components`, `modules` and `pages`; `components` may import `modules` and `pages`; `modules` may import `pages`; `pages` is terminal and imports nothing, not even its own section. Downward imports are forbidden; same-layer imports in other layers stay inside one section. `scripts/layers.test.mjs` enforces this in every application. Services, stores, hooks, utils, constants, config, types, layouts and routes are shared infrastructure outside the layers.

**Default `PUBLIC_PATH` is `/`. Change it only when the user explicitly specifies a deployment path. Never infer it from the directory, package name, application title, or routes.**

Create projects with `npm run create -- <new-directory> --preset <preset> --yes`. Omit `--public-path` unless explicitly requested. Do not copy the checkout manually. `--section <contract.json>` adds a CRUD section (ISP presets; preset inferred from the contract); `--verify` runs install+check+build; `--demo` runs the demo smoke test. CLI: `bin/create-isp-ui.mjs`; implementation: `generator/create-project.mjs` and `generator/create-section.mjs`; tests: `scripts/generator.test.mjs` and `scripts/section.test.mjs`.

- Preserve user changes; use npm and the checked-in lockfile.
- Confirm backend methods, DTOs, authentication and errors before implementing API calls. Never hide failures behind demo data.
- Use `import.meta.env.BASE_URL` for deployment-aware routes, assets and API URLs; typed helpers for `window.config`. No browser `process.env`.
- `PUBLIC_PATH` and `PROXY_URL` belong to Vite/server configuration; `VITE_*` values are public build settings; unprefixed `window.config` fields are runtime settings. Do not introduce `DEV_*`, `VITE_PROXY_URL` or `VITE_PUBLIC_PATH` aliases.
- Show loading, error, empty and success states separately. Check page access on direct URLs and action permissions separately; the backend must enforce permissions too.
- Do not edit `node_modules` or import neighboring checkouts.
- After code changes: `npm run check`, `npm run build`, `git diff --check`; verify affected UI flows and direct URLs in a browser, including subdirectory deployment.
- Preserve the Docker/nginx/shell-entrypoint contract in `docs/deployment.md`. Deployment changes require shell and container checks; a Vite build does not verify Docker.
- Keep `.env`, tokens, `node_modules` and `build` out of commits. Commit, push and publish only when requested.

Minimal needs no Redux, Ant Design or authentication. Add dependencies only for actual requirements. Presets are independent; synchronize shared infrastructure copies and verify every affected preset. Browser version: `window.AppVersion`; default title: `package.json` → `config.appName`.

Recipes: `docs/development.md`; CLI: `docs/generator.md`. For deployment changes run `npm run test:docker` when Docker is available; report any unavailable checks.

Write changelog entries in Russian using the KKD-style `## X.Y.Z` and nested category bullets from `docs/releasing.md`; keep the user-facing root README in Russian and agent instructions in English. Use Conventional Commits; follow `docs/releasing.md` for version/changelog updates. Generated app versions are independent of the template release.

OpenCode project skills in `.opencode/skills` provide section and deployment workflows on demand. Generated applications include only application skills; the project-creation skill belongs to the template.

Use Oxlint for linting, including React Hooks and Fast Refresh, and Oxfmt for formatting. Run npm run check before delivery.

Run `npm run check:unused` for the standalone Knip report. Keep `npm run build` for local verification. In CI, `npm run build:ci` requires a preceding successful `npm run check`.
