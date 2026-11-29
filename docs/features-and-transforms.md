# Features, Source Collection & Transformations

FolioLM combines local browser source collection, citation-backed AI chat, and 19 configurable content transformations inside Chrome's Side Panel.

## Side Panel Views

- **Add (`AddTab`)**: Capture the active tab (or multi-selected highlighted tabs), browse pickers for open tabs, tab groups, bookmarks, history, and page images, drag and drop links/text, or create manual notes.
- **Chat (`ChatTab`)**: Ask natural-language questions over notebook sources, inspect clickable `[Source N]` citations, refresh or remove sources, review AI-suggested links, and view cached notebook summaries.
- **Transform (`TransformTab`)**: Launch, configure, save, copy, delete, and open fullscreen views for 19 transformation formats.
- **Library (`LibraryTab`)**: Create, select, rename, export (Markdown or JSON via `src/lib/export.ts`), and delete notebooks (folios).
- **Settings & About (`SettingsTab`, `AboutTab`)**: Manage AI profiles, credentials, context mode, Chrome optional permissions, agentic tool permissions, theme preference (`light` / `dark` / `system`), and usage statistics.

## Source Collection & Shortcuts

### Capture Methods

- **Current Tab / Multi-Selected Tabs**: One-click extraction of the active tab or all highlighted browser tabs (`activeTab`).
- **Pickers (`tabs`, `tabGroups`, `bookmarks`, `history` optional permissions)**: Keyboard-accessible selection modals with focus trapping for importing open tabs, entire Chrome tab groups, bookmarks, or history results.
- **Page Images**: Extract and preview images (`>= 100x100px`) from the current page for multimodal AI providers, or add individual images via right-click context menu.
- **Drag & Drop (`DropZone`)**: Drag links, multi-link selections, or plain text directly onto the side panel to add sources.
- **Right-Click Context Menus**: Add current page, target link, image, highlighted text, or links inside a text selection to a specific notebook (or create a new notebook inline).
- **Source Refresh**: Re-extract content from individual URL sources or batch-refresh all URL sources in the active notebook.

### Keyboard Shortcuts

Defined in [`manifest.json`](../manifest.json) and customizable at `chrome://extensions/shortcuts`:

| Windows / Linux | macOS | Action |
| --- | --- | --- |
| `Ctrl+Shift+F` | `Cmd+Shift+F` | Open FolioLM side panel |
| `Ctrl+Shift+S` | `Cmd+Shift+S` | Add current page to active notebook |
| `Ctrl+Shift+N` | `Cmd+Shift+N` | Create a new notebook |
| `Ctrl+Shift+E` | `Cmd+Shift+E` | Add selected text as a source |

## AI Chat, Citations & Discovery

- **Classic vs. Agentic Context Modes (`src/lib/ai.ts`)**:
  - **Classic**: Compresses and builds source context (`two-pass` or `single-pass` per `ModelConfig.compressionMode`) into the system prompt before streaming.
  - **Agentic**: Gives the model on-demand source tools (`listSources`, `readSource`, `findRelevantSources` in `src/lib/agent-tools.ts`) and optional browser tools (`listWindows`, `listTabs`, `listTabGroups`, `readPageContent` in `src/lib/browser-tools.ts`) gated by user-configurable tool permissions and approvals (`src/lib/tool-permissions.ts`, `src/lib/tool-approvals.ts`).
- **Inline Citations**: Parses `[Source N]` citations into clickable cards that open the original source URL with Chrome text-fragment highlighting (`#:~:text=...`).
- **Offline Response Cache**: Caches responses by query and source IDs in IndexedDB (`responseCache`), falling back gracefully when offline or when a provider call fails.
- **Suggested Links (`src/lib/suggested-links.ts`)**: Extracts outbound links during HTML capture, filters noise URLs, and uses the configured AI model to score and recommend up to 10 relevant follow-up links per notebook.

## The 19 Transformations

FolioLM converts collected sources (including image sources when using a vision-capable provider) into 19 formats across five categories:

| Category | Formats | Output & Use Cases |
| --- | --- | --- |
| **Educational** | Quiz, Flashcards, Study Guide | Interactive multiple-choice/true-false quizzes, Q&A study cards, structured study guides |
| **Creative** | Podcast Script, Email, Slide Deck | Multi-speaker dialogue scripts, shareable email summaries, presentation slides with speaker notes |
| **Analytical** | Report, Timeline, Comparison, Data Table, Mind Map | Structured reports, chronological event views, side-by-side comparisons, extracted tables, concept maps |
| **Reference** | Glossary, FAQ, Outline, Citations | Term definitions, grouped Q&A, hierarchical outlines, formatted bibliographies (APA/MLA/Chicago/Harvard/IEEE) |
| **Business** | Action Items, Executive Brief, Key Takeaways, Pros/Cons | Prioritized task lists, decision-maker briefs, concise takeaways, balanced evaluations |

### Configurable Transformations (`src/lib/transform-config.ts`)

Every transformation card exposes a settings popover (`TransformConfigPopover`, built on the HTML Popover API):

- **Cog icon**: Click the cog icon on any transformation card to open its configuration popover.
- **Type-specific options**: Dynamically rendered from `CONFIG_LABELS` (e.g., quiz difficulty and question count, report sections and format, podcast length, speaker count, and tone).
- **Custom Instructions**: Append your own prompt guidance for any transform type.
- **Advanced Prompt Info**: Collapsible section (`PROMPT_INFO`) explaining how the AI prompt is structured.
- **Persistence & Reset**: Configurations persist per transform type in `chrome.storage.local` (`transformConfigs`) and can be reset to defaults at any time.

### Transform Management & Background Execution

- **Save, Copy & Delete**: Persist generated transforms to IndexedDB (`transformations`), copy output to clipboard, or delete transforms from UI and storage.
- **Per-Notebook History**: Switching folios clears unsaved cards and displays only the saved transforms belonging to the selected notebook.
- **Fullscreen Viewing**: Click open-in-new-tab to render interactive transforms (slides, quizzes, flashcards, mind maps) or styled Markdown in a dedicated sandboxed tab (`fullscreen-wrapper.html` -> `fullscreen-sandbox.html`), respecting your active theme.
- **Concurrent Background Execution**: Multiple transforms can run concurrently inside `src/background.ts`. Tasks persist in the `backgroundTransforms` IndexedDB store, continue running if the side panel closes, survive service-worker restarts via `resumePendingTransforms()`, and re-sync when the side panel reopens.

## Accessibility & Theming

- **Themes (`src/lib/theme.ts`)**: Light, dark, and system-preference modes propagate across the side panel, in-panel sandbox, and fullscreen transform tabs.
- **Accessible Modals**: Picker dialogs support keyboard navigation and focus trapping.
