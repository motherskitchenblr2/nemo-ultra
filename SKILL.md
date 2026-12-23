# AGY-TUI Chat Skill

by **motherskitchenblr2**

Terminal AI chat client built on `@earendil-works/pi-tui` with free AI providers. Runs entirely in your terminal — no browser, no X11, no API key required for free-tier models.

## What it does

Launches a split-pane TUI chat client in your terminal:

- **Sidebar** — provider list (Groq, OpenRouter, CheaperInference) + command reference
- **Chat pane** — color-coded user/assistant/system messages with text wrapping
- **Editor** — pinned to bottom for message input
- **Status bar** — connection status, mode indicator, streaming char count

## Commands

| Command | Description |
|---------|-------------|
| `/model <name>` | Select a model (e.g. `/model qwen/qwen3.8-27b`) |
| `/providers` | List all providers and their status |
| `/test` | Test all provider endpoints |
| `/clear` | Clear the chat |
| `/save` | Save chat to `~/.agy-tui-chat/chat.json` |
| `/load` | Load chat from disk |
| `/bench [model]` | Benchmark model response time |
| `/history` | Show recent message history |
| `/quit` | Exit |

## Providers (free tier, no credit card)

| Provider | Example Models |
|----------|----------------|
| Groq | `qwen/qwen3.8-27b`, `openai/gpt-oss-20b` |
| OpenRouter | `meta-llama/llama-3.3-70b-instruct:free` |
| CheaperInference | `deepseek-v4-flash:free`, `mimo-v2.5:free` |

## Install

```bash
cd /root/agy-tui-chat
npm install
```

## Run

```bash
node index.js
```

Or via Antigravity skill launcher once registered.

## API Keys

Add keys to `/root/.secvibe/auth.json`:

```json
{
  "groq": { "type": "api_key", "key": "gsk_..." },
  "openrouter": { "type": "api_key", "key": "sk-or-v1-..." },
  "cheaperinference": { "type": "api_key", "key": "ci_live_..." }
}
```

## Platform

Works on android-arm64/Termux (pure Node.js, no native binaries).
