# AI Providers, Configuration & Usage Analytics

FolioLM uses a centralized registry in [`src/lib/provider-registry.ts`](../src/lib/provider-registry.ts) backed by the Vercel AI SDK (`ai` v6) to support 16 provider configurations across cloud APIs and Chrome's on-device Gemini Nano runtime.

## Supported AI Providers

| Registry ID | Provider | Default Model | API Key Required | Dynamic Model List | Vision Support |
| --- | --- | --- | --- | --- | --- |
| `anthropic` | Anthropic | `claude-sonnet-4-5-20250514` | Yes | Yes | Yes |
| `openai` | OpenAI | `gpt-5` | Yes | Yes | Yes |
| `openrouter` | OpenRouter | `anthropic/claude-3.5-sonnet` | Yes | Yes | Yes |
| `google` | Google (Gemini) | `gemini-3-pro-preview` | Yes | Yes | Yes |
| `vertex-express` | Vertex Express | `gemini-2.5-flash` | Yes | No (curated list) | Yes |
| `groq` | Groq | `llama-3.3-70b-versatile` | Yes | Yes | Yes |
| `huggingface` | Hugging Face | `Qwen/Qwen2.5-Coder-32B-Instruct` | Yes | Yes (key optional to fetch) | No |
| `mistral` | Mistral | `mistral-large-latest` | Yes | Yes | No |
| `together` | Together AI | `meta-llama/Meta-Llama-3.1-70B-Instruct-Turbo` | Yes | Yes | No |
| `deepinfra` | DeepInfra | `meta-llama/Meta-Llama-3.1-70B-Instruct` | Yes | Yes (key optional to fetch) | No |
| `perplexity` | Perplexity | `sonar` | Yes | Yes (via OpenRouter list) | No |
| `fireworks` | Fireworks AI | `accounts/fireworks/models/llama-v3p1-70b-instruct` | Yes | Yes | No |
| `zai-anthropic` | z.ai (GLM - Anthropic) | `glm-4.7` | Yes | Yes | Yes |
| `zai-openai` | z.ai (GLM - OpenAI) | `glm-4.7` | Yes | Yes | No |
| `zai-coding` | z.ai (GLM - Coding) | `glm-4.7` | Yes | Yes | No |
| `chrome` | Chrome Built-in | `chrome-built-in` | No | No | No |

## Credentials & Model Configurations

AI setup separates API keys (`Credential` in `src/lib/credentials.ts`) from model profiles (`ModelConfig` in `src/lib/model-configs.ts`):

1. **Create a Credential**: Add a named API key in Settings (for example, `"Work OpenAI"` or `"Personal Anthropic"`). Duplicate API keys are automatically deduplicated, and keys are stored locally in IndexedDB only.
2. **Create a Model Config**: Link a credential to a registry provider and model ID, with optional `temperature` (`0–2`), `maxTokens`, and `compressionMode` (`two-pass` or `single-pass`).
3. **Set Default Profile**: Choose a default `ModelConfig` for new notebooks. On first install, FolioLM creates a default Chrome Built-in profile (no API key required) when available and seamlessly migrates any legacy `AISettings` records.
4. **Per-Notebook Overrides**: Assign a specific `modelConfigId` or `credentialOverrideId` on individual notebooks to mix providers across folios.

## Advanced Settings & CSP Boundaries

- **Temperature & Max Tokens**: Configurable per model profile (`temperature` `0–2`, `maxTokens`).
- **Context Delivery Mode (`src/lib/settings.ts`)**: Choose between `classic` (source compression into prompt) and `agentic` (on-demand source & browser tool-calling).
- **Dynamic Model Lists**: Providers with `supportsModelFetching: true` fetch available models directly from their APIs and cache results in `chrome.storage.local` (`<provider>_models_cache`) for 24 hours.
- **Endpoint & CSP Constraint**: All provider `baseURL` values are hardcoded in `src/lib/provider-registry.ts` to match the strict `connect-src` allowlist in [`manifest.json`](../manifest.json). Arbitrary runtime custom endpoints (`AISettings.baseURL`) are deprecated; supporting an enterprise or local endpoint requires adding its host to both `src/lib/provider-registry.ts` and `content_security_policy.extension_pages` in `manifest.json` before rebuilding from source.

## Chrome Built-in AI (`src/lib/chrome-ai.ts`)

FolioLM integrates Chrome's on-device **Gemini Nano** Prompt API (`@built-in-ai/core` / global `LanguageModel`):

- **Availability Check**: `checkModelAvailability()` inspects `LanguageModel.availability()` and reports `'unavailable'`, `'downloadable'`, `'downloading'`, or `'available'`.
- **User-Gesture Download**: `triggerModelDownload()` initiates the ~1.5 GB on-device model download (Chrome requires a user gesture) and reports progress callbacks (`0–1`).
- **Onboarding Integration**: First-run onboarding (`useOnboarding` / `Onboarding.tsx`) guides users through triggering or monitoring the on-device download when supported.

## Usage Tracking & Cost Analytics (`src/lib/usage.ts`)

Every AI call (`chat`, `transform`, `ranking`, `summarization`, `test`) records usage locally per `ModelConfig`:

- **Automatic Token & Cost Accounting**: Captures `inputTokens`, `outputTokens`, `totalTokens`, timestamp, and estimated USD cost using embedded per-million pricing tables in `src/lib/provider-registry.ts`.
- **Visual Analytics (`UsageStatsModal`)**: Click the chart icon next to any AI profile in Settings to view daily token bar charts with cost overlays, request counts, and input/output breakdowns.
- **Time Ranges**: Inspect usage over `day`, `week`, `month`, `quarter`, or `year`.
- **Local Retention**: Stored under `usageRecords` in `chrome.storage.local` as a rolling window of up to **10,000 records** (never transmitted externally).
