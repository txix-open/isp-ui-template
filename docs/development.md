# Development recipes

## Page

Add `src/pages/ExamplePage/ExamplePage.tsx` with nearby styles/types. Register it in `src/App.tsx` for minimal, or the preset's routes/menu. Routes omit the deployment prefix; the router uses `import.meta.env.BASE_URL`. Use `Link`; show loading, empty and error states. Verify the direct URL after `npm run check` and `npm run build`.

## UI layers

`src/ui` holds base components, `src/components` and `src/modules` hold sections, `src/pages` holds pages. Imports point upward only: `ui` may import `components`, `modules` and `pages`; `components` may import `modules` and `pages`; `modules` may import `pages`; `pages` is terminal and imports nothing from the layers, not even its own section. Downward imports are forbidden; inside other layers, imports stay within the same section (folder). `scripts/layers.test.mjs` enforces the boundaries in every application. Services, stores, hooks, utils, constants, config, types, layouts and routes are shared infrastructure usable from any layer.

## API and forms

Confirm backend methods, DTOs, authentication and error behavior first. Minimal has no mandatory API client. ISP App extends its shared `baseApi` through `injectEndpoints`; ISP Admin uses the library transport and `baseSetupStore`. Add cache tags and separate page/action permissions. Use React Hook Form with ISP fields, preserve server errors, block duplicate submissions and confirm unsaved changes.

## Configuration

**Default `PUBLIC_PATH` is `/`. Change it only when the user explicitly specifies a deployment path. Never infer it from the directory, package name, application title, or routes.**

`PUBLIC_PATH` and `PROXY_URL` are server settings; `VITE_*` values are public build settings. Browser paths use `import.meta.env.BASE_URL`; runtime fields use typed config helpers. Do not introduce `DEV_*` or separate `VITE_PROXY_URL` / `VITE_PUBLIC_PATH` aliases.

Default title is `package.json` → `config.appName`; `VITE_APP_NAME` can override it in minimal/ISP App. Add new public fields to types, helper fallbacks, README and `.env.example`. For runtime changes, extend the shell entrypoint using `json_string` and update deployment tests. Never expose server secrets.

## Tests

Unit and logic tests run on Vitest: `npm test` (`vitest run`) and `npm run test:watch`. They live in `scripts/*.test.mjs` and cover config normalization, the deployment/entrypoint contract, UI-layer boundaries, the demo backend and the generator. `npm run check` runs the Vitest suite. Browser/E2E tests use Playwright: ISP presets drive system Chrome (no browser downloads) against a private `/smoke/` demo server via `playwright.config.ts` and `e2e/*.spec.ts` (`npm run test:browser`); minimal has no browser tests. Tests that import `generator/` or `bin/` are template-tool tests, stay in the template and are excluded from generated projects.

## Shared infrastructure and generator

Presets must work independently; do not import template-root or neighboring checkout files. Synchronize shared infrastructure copies and check every affected preset. Preserve [deployment](deployment.md).

CLI: `bin/create-isp-ui.mjs`; copying/metadata: `generator/create-project.mjs`; CRUD sections: `generator/create-section.mjs` (`parseContract` validates, `generateSection` writes and registers). Keep copying allowlisted. After generator changes, run root checks and verify affected generated projects with `npm ci`, `npm run check`, `npm run build`. See [CLI options](generator.md).
