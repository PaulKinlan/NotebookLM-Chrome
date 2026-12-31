# FolioLM

[![CI](https://github.com/PaulKinlan/NotebookLM-Chrome/actions/workflows/ci.yml/badge.svg)](https://github.com/PaulKinlan/NotebookLM-Chrome/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Website](https://img.shields.io/badge/Website-foliolm.com-0969da)](https://foliolm.com)

A Chrome Manifest V3 research companion (targeting **Chrome 140+**) that collects sources from open tabs, tab groups, bookmarks, browsing history, notes, and page images, then queries and transforms that content with AI directly inside Chrome's Side Panel.

**Website**: [foliolm.com](https://foliolm.com)

> [!IMPORTANT]
> **Security, Privacy & MV3 Permissions Boundary**
>
> - **Local-First & Zero Developer Servers**: Notebooks, extracted sources, chat timelines, usage analytics, and API keys stay locally in IndexedDB and `chrome.storage.local`. FolioLM collects no telemetry and sends nothing to author-operated servers.
> - **Direct Browser-to-Provider Requests**: Cloud AI requests go directly over HTTPS from Chrome to your configured provider using your own API key. **Chrome Built-in AI (Gemini Nano)** runs locally on-device without an API key.
> - **Broad Host Permission (`<all_urls>`)**: Required so `src/content-script.ts` and `chrome.scripting` can extract page content on any site—**only when explicitly triggered by user action** (buttons, shortcuts, drag-and-drop, or context menus). Optional permissions (`tabs`, `tabGroups`, `bookmarks`, `history`) require explicit user opt-in in Settings.
> - **Strict CSP & Sandboxed Rendering**: `manifest.json` locks `extension_pages` `connect-src` to registered HTTPS provider endpoints, and untrusted AI-generated HTML/scripts are sanitized with DOMPurify and isolated in sandboxed iframes (`sandbox.html` / `fullscreen-sandbox.html`) with no extension API access. See [PRIVACY.md](PRIVACY.md) and [Security & Permissions](docs/security-and-permissions.md).

## Quick Start

**Prerequisites**: Node.js 22.14+ (CI uses Node 22) and Google Chrome 140+.

```bash
npm install          # Install dependencies
npm run build        # Type-check and build dist/
```

### Load Unpacked in Chrome

1. Open `chrome://extensions/` in Chrome.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select the generated `dist/` folder.
4. Click the FolioLM toolbar icon (or press `Ctrl+Shift+F` / `Cmd+Shift+F`) to open the side panel.

### First-Run Setup

- **Cloud Providers**: Open **Settings**, create a named API credential (e.g., `"Work OpenAI"`), link it to a model profile, and click **Test Connection**.
- **Chrome Built-in AI**: Select **Chrome Built-in** (no API key required); onboarding guides you through the on-device Gemini Nano download (~1.5 GB, triggered by user gesture).
- **Optional Permissions**: Grant `tabs`, `tabGroups`, `bookmarks`, or `history` in **Settings** only when you want picker access to those browser sources.

### Development & Verification Commands

```bash
npm run dev          # Start Vite dev server with HMR (localhost:5173)
npm run watch        # Rebuild dist/ automatically on changes
npm run typecheck    # TypeScript type checking (tsc --noEmit)
npm run lint         # ESLint check across src/
npm run test:run     # Run Vitest unit and integration tests
npm run check        # Run typecheck, lint, build, and test:run
```

## Architecture

FolioLM runs across four isolated Manifest V3 contexts—a content script, a background service worker, the Preact side panel, and sandboxed renderers—persisting notebooks, sources, chat timelines, and caches locally in IndexedDB (schema v7) and `chrome.storage`.

```mermaid
flowchart LR
    Pages["Web Pages"] -->|"User-triggered extraction"| CS["Content Script (Readability + Turndown)"]
    CS -->|"chrome.runtime.sendMessage"| BG["Background Service Worker (Context Menus, Shortcuts, Transforms)"]
    BG <-->|"Message passing and session storage"| UI["Side Panel UI (Preact + Signals + Hooks)"]
    UI <-->|"IndexedDB v7 and chrome.storage.local"| Store["Local Storage (Notebooks, Sources, Keys, Cache)"]
    BG <-->|"Durable background transform state"| Store
    UI -->|"DOMPurify + postMessage"| Sandbox["Sandboxed Iframes (In-Panel & Fullscreen Wrapper)"]
    UI -->|"HTTPS via Vercel AI SDK"| Cloud["Cloud AI Providers (15+ Registry Entries)"]
    BG -->|"HTTPS via Vercel AI SDK"| Cloud
    UI -->|"On-device Prompt API"| Nano["Chrome Built-in AI (Gemini Nano)"]
```

### Repository Layout

- `src/background.ts` — MV3 service worker (context menus, shortcuts, extraction coordination, durable background transforms)
- `src/content-script.ts` — In-page extraction using `@mozilla/readability`, noise filtering, and Turndown Markdown conversion
- `src/sidepanel/` — Preact + Signals UI (`Add`, `Chat`, `Transform`, `Library`, `Settings`, `About`), hooks, services, and `BroadcastChannel` sync
- `src/lib/` — AI provider registry, Vercel AI SDK streaming, agent/browser tools, IndexedDB v7 storage, transform configs, usage tracking, and sandbox renderer
- `src/sandbox/` — Isolated in-panel sandbox and fullscreen wrapper/bridge pages
- `src/types/` — Shared TypeScript interfaces for notebooks, sources, chat events, transforms, configs, and messages
- `tests/e2e/` — Puppeteer E2E test suite (runs against `dist/`)

See [Architecture & Data Models](docs/architecture.md) for the complete file tree, IndexedDB stores, data models, and `MessageType` routing table.

## Features

### Source Collection & Notebooks

- **Multi-Source Capture**: Import the active tab, multi-selected tabs, open tabs via picker, entire Chrome tab groups, bookmarks, browsing history, manual notes, drag-and-drop links/text, and page images (`>= 100x100px`).
- **Context Menus & Extraction**: Right-click any page, link, image, or text selection to add it to a notebook. Content extraction combines `@mozilla/readability` with Turndown Markdown conversion and inline fallback injection.
- **Refresh & Export**: Re-extract individual or all URL sources on demand, and export notebooks as Markdown or JSON.

### AI Chat, Citations & Agents

- **Classic & Agentic Modes**: Use **Classic** mode (two-pass/single-pass source compression) or **Agentic** mode with on-demand source tools and approval-gated browser tools (`listWindows`, `listTabs`, `listTabGroups`, `readPageContent`).
- **Streaming & Citations**: Streams responses with `[Source N]` citations rendered as clickable cards that open sources using Chrome text-fragment highlighting (`#:~:text=...`).
- **Offline Cache & Suggested Links**: Caches responses locally for offline/error fallback and uses AI to rank up to 10 relevant outbound links discovered in notebook sources.

### 19 Configurable Transformations

- **Educational**: Quiz, Flashcards, Study Guide
- **Creative**: Podcast Script, Email, Slide Deck
- **Analytical**: Report, Timeline, Comparison, Data Table, Mind Map
- **Reference**: Glossary, FAQ, Outline, Citations
- **Business**: Action Items, Executive Brief, Key Takeaways, Pros/Cons

Click the cog icon on any transform card to customize type-specific options, add custom prompt instructions, or inspect the prompt structure (persisted in `chrome.storage.local`). Transforms execute concurrently in the background service worker—continuing even when the side panel is closed—and can be saved per notebook or opened fullscreen in a sandboxed tab.

### Providers, Usage Analytics & UI

- **16 Registry Providers**: Anthropic, OpenAI, Google Gemini, Vertex Express, OpenRouter, Groq, Mistral, Hugging Face, Together AI, DeepInfra, Perplexity, Fireworks AI, z.ai (Anthropic, OpenAI, Coding), and Chrome Built-in AI (Gemini Nano).
- **Flexible Profiles**: Store named API credentials, link them to model profiles (`temperature`, `maxTokens`), assign per-notebook model/credential overrides, and dynamically fetch model lists.
- **Cost & Usage Charts**: Track input/output tokens and estimated USD cost per AI profile across `day` / `week` / `month` / `quarter` / `year` windows (stored locally, up to 10,000 records).
- **Accessible & Themed**: Light, dark, and system-preference themes across the side panel and sandboxes, plus keyboard-navigable, focus-trapped selection modals.

### Keyboard Shortcuts

Customize shortcuts anytime at `chrome://extensions/shortcuts`:

| Windows / Linux | macOS | Action |
| --- | --- | --- |
| `Ctrl+Shift+F` | `Cmd+Shift+F` | Open FolioLM side panel |
| `Ctrl+Shift+S` | `Cmd+Shift+S` | Add current page to active notebook |
| `Ctrl+Shift+N` | `Cmd+Shift+N` | Create a new notebook |
| `Ctrl+Shift+E` | `Cmd+Shift+E` | Add selected text as a source |

## Documentation Index

| Document | Description |
| --- | --- |
| [Architecture & Data Models](docs/architecture.md) | MV3 components, `src/` directory layout, IndexedDB v7 schema, TypeScript interfaces, `MessageType` table, `BroadcastChannel` sync, and tech stack |
| [Features & Transformations](docs/features-and-transforms.md) | Source capture methods, shortcuts, classic vs. agentic chat, citations, suggested links, all 19 transformations, popover config, and background execution |
| [AI Providers & Configuration](docs/providers-and-configuration.md) | All 16 provider configurations, named credentials, model profiles, per-notebook overrides, CSP endpoint constraints, Chrome Built-in AI, and usage analytics |
| [Security & Permissions](docs/security-and-permissions.md) | Required/optional Chrome permissions, `<all_urls>` scope, manifest CSP, agentic tool approvals, DOMPurify sanitization, and sandboxed iframe isolation |
| [Development & Release](docs/development-and-release.md) | Prerequisites, npm scripts, Vitest unit/integration and Puppeteer E2E setup, Husky/commitlint rules, packaging, and `semantic-release` CI |
| [Privacy Policy](PRIVACY.md) | Local-only storage guarantees, direct provider transmission, usage record retention, and permission disclosures |
| [Product Requirements](PRD.md) | Full product specification, roadmap phases (`P0`–`P4`), UI specs, and acceptance criteria |
| [Chrome Web Store Listing](CHROMEWEBSTORE.md) | Store listing copy, permission justifications, remote code policy, data disclosure, and review notes |
| [Deployment Guide](DEPLOY.md) | Chrome Web Store API credential setup, GitHub Secrets, and manual publishing workflow |
| [Changelog](CHANGELOG.md) | Automated release history generated by `semantic-release` |
| [Agent & Contributor Rules](AGENTS.md) | Chrome 140+ target rules, modern Web API requirements, type guards, and documentation maintenance checklist |

## Tech Stack

Dependabot groups npm minor and patch updates. Review major upgrades separately, checking provider peer dependencies and the Node version used for releases.

- **Platform & Language**: Chrome Manifest V3 targeting **Chrome 140+** (native ES2022+, no legacy polyfills), TypeScript (`strict: true`)
- **UI & State**: [Preact](https://preactjs.com/), `@preact/signals`, custom hooks + service layer, native `BroadcastChannel` cross-context sync
- **Build & Packaging**: Vite 7 + [@crxjs/vite-plugin](https://crxjs.dev/vite-plugin) (`modulePreload: false`), ZIP packaging for Chrome Web Store
- **AI Integration**: [Vercel AI SDK](https://sdk.vercel.ai/docs) (`ai` v6) with `@ai-sdk/*` provider packages, `@openrouter/ai-sdk-provider`, and `@built-in-ai/core`
- **Extraction & Rendering**: [@mozilla/readability](https://github.com/mozilla/readability), [Turndown](https://github.com/mixmark-io/turndown), [marked](https://github.com/markedjs/marked), and [DOMPurify](https://github.com/cure53/DOMPurify)
- **Storage**: IndexedDB (`notebooklm-chrome`, schema v7) for notebooks/sources/chat/transforms + `chrome.storage.local` / `chrome.storage.session`
- **Testing & Quality**: Vitest (`jsdom` + `fake-indexeddb`), Puppeteer E2E, ESLint, Husky, Commitlint, and `semantic-release`

## License

[MIT](LICENSE)
