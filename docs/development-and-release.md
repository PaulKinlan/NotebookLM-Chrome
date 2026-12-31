# Development, Testing, Packaging & Release

Guide to developing, testing, packaging, and releasing FolioLM. For contributor rules (Chrome 140+ targets, modern Web APIs, type guards, and required documentation reviews), see [`AGENTS.md`](../AGENTS.md).

## Prerequisites & Local Setup

- **Node.js 22.14+** (matches CI in [`.github/workflows/ci.yml`](../.github/workflows/ci.yml)) and npm
- **Google Chrome 140+** (Manifest V3 target)

```bash
npm install          # Install dependencies (also sets up Husky git hooks via prepare)
npm run build        # Run tsc && vite build into dist/
```

Load the extension in Chrome:

1. Open `chrome://extensions/`
2. Enable **Developer mode**
3. Click **Load unpacked** and select the `dist/` directory

For hot-reload UI development, run `npm run dev` (Vite HMR on `localhost:5173`) or `npm run watch` (`vite build --watch`).

## npm Scripts

| Script | Command | Purpose |
| --- | --- | --- |
| `dev` | `vite` | Start Vite dev server with HMR (`localhost:5173`) |
| `watch` | `npm run build -- --watch` | Rebuild `dist/` on file changes |
| `build` | `tsc && vite build` | Type-check and build production bundle to `dist/` |
| `preview` | `vite preview` | Preview built output |
| `lint` | `eslint src --ext .ts,.tsx` | Run ESLint + `@stylistic/eslint-plugin` + custom rules on `src/` |
| `lint:fix` | `eslint src --ext .ts,.tsx --fix` | Auto-fix lint issues |
| `typecheck` | `tsc --noEmit` | TypeScript type checking without emitting files |
| `test` | `vitest` | Run Vitest (note: `CI=true` or `--run` runs once non-interactively) |
| `test:run` | `vitest run` | Run all Vitest unit + integration tests once |
| `test:unit` | `vitest --project unit` | Run `*.unit.test.*` / `*.test.*` unit tests (`jsdom` + `fake-indexeddb`) |
| `test:integration` | `vitest --project integration` | Run `*.integration.test.*` integration tests |
| `test:all` | `vitest run --project unit && vitest run --project integration` | Run both unit and integration Vitest projects |
| `test:coverage` | `vitest run --coverage` | Run Vitest with v8 coverage report |
| `test:e2e` | `vitest --config tests/e2e/vitest.config.ts` | Run Puppeteer E2E browser tests against `dist/` (requires Chrome) |
| `check` | `npm run typecheck && npm run lint && npm run build && npm run test:run` | Full non-E2E local verification gate |
| `check:e2e` | `npm run check && npm run test:e2e -- --run` | Full verification including Puppeteer E2E |
| `package` / `package:zip` | `cd dist && zip -r ../foliolm-extension-v${npm_package_version}.zip .` | Package `dist/` into a Chrome Web Store upload ZIP |
| `generate-icons` | `node scripts/generate-icons.js` | Regenerate PNG extension icons in `icons/` |

## Testing Architecture

- **Unit & Integration Tests (`vitest.config.ts`)**: Configured with `jsdom`, global setup in `src/test/setup.ts`, and `fake-indexeddb` for testing IndexedDB storage, hooks, services, provider registry, themes, and tool permissions without launching Chrome.
- **E2E Tests (`tests/e2e/`)**: Uses Puppeteer against a built `dist/` bundle (`chat.e2e.test.ts`, `onboarding.e2e.test.ts`, `sidepanel.e2e.test.ts`, `tool-permissions.e2e.test.ts`, `user-flow.e2e.test.ts`).
  - Headless Chrome is the default. Chat tests check the submitted question and provider error in the transcript. Source fixtures open the existing IndexedDB schema without creating or migrating it.

## Git Hooks & Commit Conventions

- **Pre-commit (`.husky/pre-commit`)**: Runs `npx lint-staged` (`eslint --fix` on staged `*.{ts,tsx}`) and `npm run typecheck`.
- **Commit Message (`.husky/commit-msg`)**: Enforces conventional commits via [`commitlint.config.ts`](../commitlint.config.ts):
  - Allowed types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`
  - Allowed scopes (when specifying a scope): `agents`, `background`, `components`, `content`, `sidepanel`, `types`, `lib`, `storage`, `permissions`, `ui`, `extensions`, `settings`, `release`, `commitlint`. Omit scope for other areas (e.g., `docs: slim README and organize docs`).

## CI & Automated Releases

[`.github/workflows/ci.yml`](../.github/workflows/ci.yml) runs four verification jobs on pushes and pull requests to `main` and `develop`:

1. **lint**: `npm run typecheck` and `npm run lint`
2. **build**: `npm run build` and uploads `dist/` artifact
3. **test**: `npm run test`
4. **test-e2e**: Downloads `dist/` artifact and runs `xvfb-run --auto-servernum npm run test:e2e`

On pushes to `main`, the **release** job packages the extension (`npm run package`) and runs `npx semantic-release` ([`release.config.js`](../release.config.js)), which bumps `package.json` and `manifest.json` (`scripts/version.js`), updates [`CHANGELOG.md`](../CHANGELOG.md), publishes to the Chrome Web Store (`scripts/publish-cws.ts`), and creates a GitHub Release with the ZIP asset. See [`DEPLOY.md`](../DEPLOY.md) for required Chrome Web Store credentials and GitHub Secrets.
