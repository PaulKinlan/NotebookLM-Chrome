# Architecture, Components & Data Models

FolioLM is a Chrome Manifest V3 extension targeting **Chrome 140+**, built with TypeScript, Preact, Preact Signals, Vite 7 (`@crxjs/vite-plugin`), and the Vercel AI SDK (`ai` v6).

For security boundaries, permissions, and iframe sandboxing, see [Security & Permissions](security-and-permissions.md).

## Extension Components

FolioLM runs across four isolated Chrome MV3 contexts that communicate via `chrome.runtime` messages, `chrome.storage.session`, `BroadcastChannel`, and `postMessage`:

1. **Content Script (`src/content-script.ts`)** — Injected at `document_idle` on `<all_urls>` to extract readable page content and candidate links when requested by the background service worker.
2. **Background Service Worker (`src/background.ts`)** — Manages side-panel behavior, context menus, keyboard commands, content extraction (including inline fallback injection for tabs open prior to extension install), browser-tool queries, and durable background transformations.
3. **Side Panel UI (`src/sidepanel/`)** — Preact + Signals interface hosted in Chrome's Side Panel (`Add`, `Chat`, `Transform`, `Library`, `Settings`, and `About` views).
4. **Sandboxed Renderers (`src/sandbox/`)** — Dedicated sandboxed pages (`sandbox.html` and `fullscreen-wrapper.html` -> `fullscreen-sandbox.html`) for rendering sanitized Markdown and interactive HTML transforms without access to Chrome extension APIs.

## Project Structure

```text
src/
├── background.ts              # Service worker: context menus, commands, extraction, transforms
├── content-script.ts          # HTML -> Markdown extraction (Readability + Turndown) & link extraction
├── lib/                       # Shared core logic
│   ├── agent-tools.ts         # Agentic source tools (listSources, readSource, findRelevantSources)
│   ├── ai.ts                  # AI provider integration, chat streaming, citations, transforms
│   ├── browser-tools.ts       # Agentic browser tools (listWindows, listTabs, listTabGroups, readPageContent)
│   ├── chrome-ai.ts           # Chrome Built-in AI (Gemini Nano) availability & download utilities
│   ├── credentials.ts         # Named API key management with deduplication
│   ├── db.ts                  # IndexedDB schema (DB_NAME: notebooklm-chrome, DB_VERSION: 7)
│   ├── errors.ts              # Error categorization, user-friendly messages, retry logic
│   ├── export.ts              # Notebook export (Markdown and JSON)
│   ├── markdown-renderer.ts   # Markdown-to-HTML conversion & escaping
│   ├── model-configs.ts       # Model profile management, defaults, and legacy migration
│   ├── onboarding.ts          # First-run onboarding state
│   ├── permissions.ts         # Chrome optional permissions helpers
│   ├── provider-registry.ts   # Centralized 16-entry provider registry, endpoints, & pricing
│   ├── sandbox-renderer.ts    # DOMPurify sanitization & postMessage iframe rendering
│   ├── selection-links.ts     # Selection link extraction helpers
│   ├── settings.ts            # AISettings persistence & context mode (classic vs agentic)
│   ├── storage.ts             # IndexedDB StorageAdapter & entity factory functions
│   ├── suggested-links.ts     # AI-filtered suggested link discovery & caching
│   ├── theme.ts               # Light / dark / system theme persistence
│   ├── tool-approvals.ts      # Tool execution approval requests & event emitter
│   ├── tool-permissions.ts    # Per-tool visibility, approval policy, and session/forever scopes
│   ├── transform-config.ts    # Default configs, CONFIG_LABELS, PROMPT_INFO, chrome.storage.local
│   ├── transforms/            # 19 transformation generators + summary & shared prompt helpers
│   ├── usage.ts               # Token usage & USD cost tracking (rolling 10,000 records)
│   └── vertex-express.ts      # Google Vertex Express provider client
├── sandbox/                   # Sandboxed iframe targets & bridge
│   ├── sandbox.html           # In-panel sandbox (embedded in side panel)
│   ├── sandbox.ts
│   ├── fullscreen-wrapper.html# Bridge extension page for fullscreen view (NOT sandboxed)
│   ├── fullscreen-wrapper.ts  # chrome.tabs.sendMessage -> postMessage bridge
│   ├── fullscreen-sandbox.html# Fullscreen sandbox (declared in manifest sandbox.pages)
│   └── fullscreen-sandbox.ts
├── sidepanel/                 # Main Preact UI
│   ├── index.html
│   ├── main.tsx               # Preact render entry point
│   ├── App.tsx                # Root component
│   ├── index.ts               # Barrel re-exports for hooks & services
│   ├── chrome-bridge.ts       # Persistent Chrome event & pendingAction listeners
│   ├── lib/
│   │   └── broadcast.ts       # Cross-context BroadcastChannel helpers (foliolm:*)
│   ├── store/
│   │   ├── index.ts
│   │   └── signals.ts         # Global Preact Signals (notebooks, tabs, notifications, pendingTransforms)
│   ├── hooks/                 # Custom Preact hooks (useChat, useNotebook, useSources, useTransform, etc.)
│   ├── services/              # Business logic layer (notebooks.ts, permissions.ts, sources.ts)
│   ├── components/            # Preact UI components (AddTab, ChatTab, TransformTab, SettingsTab, etc.)
│   └── styles.css             # UI styling & theme tokens
└── types/                     # Modular TypeScript definitions
    ├── index.ts               # Barrel export
    ├── core.ts                # Notebook, Source, ChatEvent, Citation, UsageRecord, etc.
    ├── config.ts              # Credential, ModelConfig, AISettings, ToolPermission, StreamEvent
    ├── transform.ts           # 19 TransformationType configs & BackgroundTransform
    ├── storage.ts             # StorageAdapter interface
    ├── sync.ts                # SyncStatus & SyncableEntity
    └── ui.ts                  # ThemePreference, PermissionStatus, MessageType, Message
```

## Key Components

### Background Service Worker (`src/background.ts`)

Handles extension-level operations:

- **Side Panel Behavior**: Opens the side panel when clicking the toolbar action (`chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })`).
- **Context Menus**: Builds notebook-scoped submenus for adding pages, links, images, selected text, and links in selected text. If the side panel is closed, pending notebook-creation actions are persisted to `chrome.storage.session` (`pendingAction`) and consumed on panel open via `src/sidepanel/chrome-bridge.ts`.
- **Keyboard Commands**: Handles `add-page-to-notebook`, `create-new-notebook`, and `add-selection-as-source` shortcuts defined in `manifest.json`.
- **Content Extraction Coordination**: Sends `extractContent` to `src/content-script.ts`, falling back to `chrome.scripting.executeScript` inline extraction for pages loaded before extension install or restricted timing states.
- **Background Transforms**: Executes AI transformations in the service worker so generation continues when the side panel is closed. Tasks persist to the `backgroundTransforms` IndexedDB store, emit progress/completion messages, and resume via `resumePendingTransforms()` if the worker restarts.

### Content Script (`src/content-script.ts`)

Injected into web pages at `document_idle`:

- Uses **[@mozilla/readability](https://github.com/mozilla/readability)** (`charThreshold: 100`, `textLength > 200`) as the primary article extractor.
- Falls back through semantic CSS selectors (`article`, `main`, `[role="main"]`, `.post-content`, `.article-content`, `.entry-content`, `.content`, `#content`) and finally `document.body.innerHTML`.
- Extracts candidate hyperlinks (`extractLinksFromHtml`) prior to Markdown conversion, filtering noise URLs (`NOISE_URL_PATTERNS`) and generic anchor labels.
- Converts extracted HTML to clean Markdown using **[Turndown](https://github.com/mixmark-io/turndown)** with custom rules removing noise tags (`style`, `script`, `noscript`, `iframe`, `nav`, `footer`, `header`, `aside`, `form`, inputs), flattening `<a>` tags to plain text, and stripping `<img>` elements from text extraction.

### Side Panel UI (`src/sidepanel/`)

Built with **Preact** (`preact` + `@preact/signals`) targeting **Chrome 140+**:

- **Global Signals (`store/signals.ts`)**: Manage active tab navigation (`add`, `chat`, `transform`, `library`, `settings`, `about`), active notebook selection, sources, notifications, dialogs, and `pendingTransforms`. (Signals replaced earlier `useNavigation` and `useNotification` hooks.)
- **Hooks (`hooks/`)**: `useNotebook`, `useSources`, `useChat`, `useTransform`, `usePickerModal`, `useDialog`, `usePermissions`, `useToolPermissions`, `useOnboarding`, `useModelConfigs`, `useProviderProfiles`, `useSuggestedLinks`, `useOverview`, `useFuzzyDropdown`, and `useTheme`.
- **Services (`services/`)**: Pure business-logic helpers (`notebooks.ts`, `permissions.ts`, `sources.ts`) shared across hooks and components.
- **Cross-Context Sync (`lib/broadcast.ts`)**: Uses native `BroadcastChannel` (`foliolm:sources`, `foliolm:notebooks`, `foliolm:chat`, `foliolm:settings`) so background mutations, storage writes, and side-panel views stay synchronized without polling or a server.

### Storage Layer (`src/lib/db.ts`, `src/lib/storage.ts`)

Persistence combines **IndexedDB** (database `notebooklm-chrome`, schema **v7**) and `chrome.storage`:

- **IndexedDB Object Stores**:
  - `notebooks` — Folio containers with optional per-notebook `modelConfigId` and `credentialOverrideId`
  - `sources` — Extracted Markdown/HTML, links, image metadata, and AI summaries
  - `chatEvents` — Structured chat timeline (`user`, `assistant`, `tool-result` events; migrated from deprecated `chatMessages` v5 store)
  - `transformations` — Saved transformation outputs
  - `settings` — Key-value store for `aiSettings`, `credentialSettings`, `modelConfigSettings`, `toolPermissions`, etc.
  - `responseCache` — Offline/error fallback cache keyed by query + source IDs
  - `summaries` — Cached notebook overviews
  - `providerConfigs` — Provider config entries
  - `toolResults` — Cached agentic tool results with 1-hour TTL
  - `approvalRequests` — Persisted tool-approval requests
  - `backgroundTransforms` — Pending/running/completed/failed/cancelled service-worker transform tasks
- **Factory Functions (`src/lib/storage.ts`)**: `createNotebook()`, `createSource()`, `createUserEvent()`, `createAssistantEvent()`, `createToolResultEvent()`, `createTransformation()`, `createCachedResponse()`, `createSummary()`, `createBackgroundTransform()` (plus deprecated `createChatMessage()`).
- **Sync-Ready Entities**: Core entities implement `SyncableEntity` (`syncStatus: 'local' | 'synced' | 'pending' | 'conflict'`, `remoteId?`, `lastSynced?`) for future cloud sync.
- **`chrome.storage.local` & `chrome.storage.session`**: Stores transform configurations (`transformConfigs`), rolling usage records (`usageRecords`), cached provider model lists (`<provider>_models_cache`), UI theme/tab state, and transient `pendingAction` payloads.

## Data Models

Core TypeScript interfaces live in [`src/types/`](../src/types/index.ts):

```typescript
// From src/types/sync.ts & src/types/core.ts

interface SyncableEntity {
  id: string
  remoteId?: string
  syncStatus: 'local' | 'synced' | 'pending' | 'conflict'
  lastSynced?: number
  createdAt: number
  updatedAt: number
}

interface Notebook extends SyncableEntity {
  name: string
  modelConfigId?: string        // Optional per-notebook ModelConfig override
  credentialOverrideId?: string // Optional per-notebook Credential override
}

interface Source extends SyncableEntity {
  notebookId: string
  type: 'tab' | 'bookmark' | 'history' | 'manual' | 'text' | 'note' | 'image'
  url: string
  title: string
  content: string               // Extracted markdown content
  htmlContent?: string
  links?: ExtractedLink[]
  metadata?: {
    favicon?: string
    description?: string
    wordCount?: number
    // Image-specific metadata (for type: 'image')
    imageUrl?: string
    thumbnailUrl?: string       // Data URL for thumbnail (base64)
    dimensions?: { width: number, height: number }
    altText?: string
    sourcePageUrl?: string
  }
  aiSummary?: {
    content: string
    keyPoints: string[]
    generatedAt: number
  }
}

type ChatEvent = UserEvent | AssistantEvent | ToolResultEvent

interface Citation {
  sourceId: string
  sourceTitle: string
  excerpt: string
}

// From src/types/config.ts

interface Credential {
  id: string
  name: string                  // User-defined name (e.g., "Work OpenAI")
  apiKey: string
  createdAt: number
  updatedAt: number
}

interface ModelConfig {
  id: string
  name: string                  // Profile name (e.g., "GPT-4 Turbo")
  credentialId: string          // References Credential.id
  providerId: string            // References PROVIDER_REGISTRY key
  model: string                 // Model identifier
  temperature?: number
  maxTokens?: number
  isDefault?: boolean
  compressionMode?: 'two-pass' | 'single-pass'
  createdAt: number
  updatedAt: number
}

// From src/sidepanel/store/signals.ts & src/types/transform.ts

interface PendingTransform {
  id: string
  type: TransformationType
  notebookId: string
  sourceIds: string[]
  startTime: number
}

type BackgroundTransformStatus = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled'

interface BackgroundTransform {
  id: string
  type: TransformationType
  notebookId: string
  sourceIds: string[]
  status: BackgroundTransformStatus
  createdAt: number
  startedAt?: number
  completedAt?: number
  content?: string
  error?: string
  progress?: number
}
```

> [!NOTE]
> `ChatMessage` (with `role: 'user' | 'assistant'`) in `src/types/core.ts` is deprecated in favor of `ChatEvent` (`UserEvent | AssistantEvent | ToolResultEvent`), which preserves tool call timelines alongside messages.

## Message Passing

Messages defined in `MessageType` (`src/types/ui.ts`):

| Message Type | Direction | Purpose |
| --- | --- | --- |
| `EXTRACT_CONTENT` | Side Panel -> Background | Extract content from the active tab |
| `EXTRACT_FROM_URL` | Side Panel -> Background | Open/extract content from a URL |
| `CONTENT_EXTRACTED` | Content / Background -> Side Panel | Deliver extracted content payload |
| `ADD_SOURCE` | Background <-> Side Panel | Add or notify source added |
| `REMOVE_SOURCE` / `GET_SOURCES` / `QUERY_SOURCES` | Side Panel -> Background | Source retrieval/query operations |
| `SOURCE_ADDED` / `SOURCE_REFRESHED` | Background -> Side Panel | Notify UI of source changes |
| `REFRESH_SOURCE` / `REFRESH_ALL_SOURCES` | Side Panel -> Background | Re-extract one or all URL sources in a notebook |
| `REQUEST_PERMISSION` | Side Panel -> Background | Permission request coordination |
| `REBUILD_CONTEXT_MENUS` | Side Panel -> Background | Rebuild notebook context menu entries |
| `CREATE_NOTEBOOK` / `CREATE_NOTEBOOK_AND_ADD_*` | Background -> Side Panel | Context-menu / shortcut flows (`PAGE`, `LINK`, `IMAGE`, `SELECTION`, `SELECTION_LINKS`) |
| `LIST_WINDOWS` / `LIST_TABS` / `LIST_TAB_GROUPS` / `READ_PAGE_CONTENT` | Side Panel -> Background | Browser tool execution (requires optional `tabs` / `tabGroups`) |
| `START_TRANSFORM` | Side Panel -> Background | Queue and run a background transformation |
| `CANCEL_TRANSFORM` | Side Panel -> Background | Cancel a pending or running transform |
| `GET_PENDING_TRANSFORMS` | Side Panel -> Background | Sync pending/running transforms on panel open |
| `TRANSFORM_STARTED` / `TRANSFORM_PROGRESS` / `TRANSFORM_COMPLETE` / `TRANSFORM_ERROR` | Background -> Side Panel | Background transform lifecycle notifications |

## Tech Stack

- **Runtime**: Chrome Extension Manifest V3 targeting **Chrome 140+** (native ES2022+, no legacy polyfills)
- **Language**: TypeScript (`strict: true`)
- **UI Framework**: [Preact](https://preactjs.com/) + `@preact/signals`
- **Build**: Vite 7 + [@crxjs/vite-plugin](https://crxjs.dev/vite-plugin) (`modulePreload: false`)
- **AI**: [Vercel AI SDK](https://sdk.vercel.ai/docs) (`ai` v6) with `@ai-sdk/anthropic`, `@ai-sdk/openai`, `@ai-sdk/google`, `@ai-sdk/groq`, `@ai-sdk/huggingface`, `@ai-sdk/openai-compatible`, `@openrouter/ai-sdk-provider`, and `@built-in-ai/core`
  - OpenRouter 2 and built-in AI 3 both require `ai` 6. Check both peer ranges before upgrading the SDK; do not override them.
- **Extraction & Markdown**: [@mozilla/readability](https://github.com/mozilla/readability), [Turndown](https://github.com/mixmark-io/turndown), [marked](https://github.com/markedjs/marked)
- **Sanitization**: [DOMPurify](https://github.com/cure53/DOMPurify)
