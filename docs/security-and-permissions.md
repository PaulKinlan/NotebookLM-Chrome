# Security Architecture, CSP & Chrome Permissions

FolioLM is designed as a local-first Chrome Manifest V3 extension with zero developer servers, strict Content Security Policy (CSP) constraints, explicit user-action extraction triggers, and sandboxed isolation for all AI-generated output.

For full legal disclosures and third-party provider links, see [`PRIVACY.md`](../PRIVACY.md) and [`CHROMEWEBSTORE.md`](../CHROMEWEBSTORE.md).

## Chrome Permissions

Permissions declared in [`manifest.json`](../manifest.json) and managed via [`src/lib/permissions.ts`](../src/lib/permissions.ts):

### Required Permissions

| Permission | Purpose |
| --- | --- |
| `storage` | Persist notebooks, sources, chat events, transform configs, and settings locally |
| `unlimitedStorage` | Store large source collections beyond Chrome's default 5 MB storage quota |
| `sidePanel` | Display the extension interface in Chrome's Side Panel |
| `activeTab` | Extract content or images from the active tab when triggered by the user |
| `scripting` | Inject fallback extraction or selection-link extraction scripts on user action |
| `contextMenus` | Provide right-click menu options for pages, links, images, and text selections |
| `<all_urls>` (host) | Enable extraction from any web page the user chooses to add (only runs on explicit user action) |

### Optional Permissions (User-Granted)

| Permission | Purpose |
| --- | --- |
| `tabs` | List all open tabs in the Tab Picker modal and enable agentic `listWindows` / `listTabs` / `readPageContent` tools |
| `tabGroups` | Import all tabs from Chrome tab groups and enable agentic `listTabGroups` |
| `bookmarks` | Browse and import bookmarks in the Bookmark Picker modal |
| `history` | Search and import pages from browsing history in the History Picker modal |

Optional permissions can be granted or revoked at any time in **Settings**.

## Agentic Tool Permissions & Approvals

When Chat runs in **agentic** mode (`src/lib/tool-permissions.ts`, `src/lib/tool-approvals.ts`):

- **Source Tools (`listSources`, `readSource`, `findRelevantSources`)**: Operate only on sources already stored in the active notebook and are auto-approved by default.
- **Browser Tools (`listWindows`, `listTabs`, `listTabGroups`, `readPageContent`)**: Require explicit user approval by default (plus the underlying Chrome `tabs`/`tabGroups` optional permissions).
- **Approval Scopes & Visibility**: Users can toggle each tool's visibility to the model, toggle `requiresApproval`, and grant approvals for `once`, `session`, or `forever`. Pending approval requests persist in IndexedDB (`approvalRequests`).

## Content Security Policy (CSP)

[`manifest.json`](../manifest.json) enforces a strict `extension_pages` CSP with no remotely hosted code:

```text
script-src 'self';
object-src 'self';
connect-src 'self' https://api.anthropic.com https://api.openai.com https://openrouter.ai https://generativelanguage.googleapis.com https://api.groq.com https://router.huggingface.co https://huggingface.co https://api.mistral.ai https://api.together.xyz https://api.deepinfra.com https://api.perplexity.ai https://api.fireworks.ai https://api.z.ai;
```

- Extension UI pages cannot execute inline scripts or load external JS.
- Network connections from extension pages are restricted to `'self'` and the hardcoded HTTPS provider endpoints listed above.

## Defense-in-Depth Rendering & Sandbox Isolation

AI-generated chat responses and transformations are treated as untrusted content:

### 1. In-Panel Sandbox (`src/lib/sandbox-renderer.ts`, `src/sandbox/sandbox.html`)

1. **Sanitization (`DOMPurify`)**:
   - Standard mode (`SANDBOX_DOMPURIFY_CONFIG`) strips `<script>`, `<style>`, `<iframe>`, `<form>`, `<svg>`, event handlers (`onclick`, `onerror`, etc.), and `data-*` attributes.
   - Interactive mode (`INTERACTIVE_DOMPURIFY_CONFIG`) permits `<style>` and accessibility/data attributes for interactive widgets while keeping `<script>` tags separate and forbidding inline event attributes.
2. **Sandbox Isolation**: Content renders inside `src/sandbox/sandbox.html` (declared in `manifest.json` `sandbox.pages`), isolated without `allow-same-origin` and with zero access to `chrome.*` extension APIs or IndexedDB.
3. **Strict `postMessage` Boundary**: The side panel communicates with the sandbox solely via `postMessage` (`RENDER_CONTENT`, `RENDER_INTERACTIVE`, `SET_THEME`, `CLEAR_CONTENT`, height sync). `sandbox.html` also enforces `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'self' 'unsafe-inline';">`.

### 2. Fullscreen Transform Security (`fullscreen-wrapper` + `fullscreen-sandbox`)

Opening interactive transformations (quizzes, slide decks, flashcards, mind maps) in a new browser tab uses a wrapper/bridge architecture (`src/sandbox/fullscreen-wrapper.ts` -> `src/sandbox/fullscreen-sandbox.ts`):

```text
Side Panel ──chrome.tabs.sendMessage──> Wrapper Page (extension origin) ──postMessage──> Sandbox Page (manifest sandbox) ──srcdoc──> Inner Content Iframe (sandbox="allow-scripts allow-forms")
```

- **Why this pattern**: Pages listed in `manifest.json` `sandbox.pages` cannot use `chrome.*` APIs (or `BroadcastChannel` across extension origins). `fullscreen-wrapper.html` is a non-sandboxed extension page that receives `FULLSCREEN_CONTENT` via `chrome.tabs.sendMessage` and forwards it via `postMessage` to `fullscreen-sandbox.html` (verifying `event.source`).
- **Double Boundary**: `fullscreen-sandbox.html` runs under Chrome's manifest sandbox (allowing inline scripts/eval needed by interactive HTML transforms) and renders the final payload inside an inner `<iframe id="content-frame" sandbox="allow-scripts allow-forms">` loaded via `srcdoc`, restricting top-level navigation and extension access.

## API Keys & Local Data Privacy

- **Local-Only Storage**: API keys, notebooks, extracted content, chat history, and usage records stay exclusively on your device in IndexedDB and `chrome.storage.local`.
- **Direct HTTPS Transmission**: Requests go directly from your browser to the configured AI provider over HTTPS; no proxy or author-operated backend sits in the path.
- **No Telemetry**: FolioLM includes no analytics trackers or external telemetry.
