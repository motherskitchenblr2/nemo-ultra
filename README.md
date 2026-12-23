# AGY-TUI Chat

by **motherskitchenblr2**

Terminal AI chat client built on [@earendil-works/pi-tui](https://github.com/earendil-works/pi) with free AI providers. Runs entirely in your terminal — no browser, no X11, no API key required for free-tier models.

## Features

- **TUI interface** — split layout: provider sidebar + chat stream + input editor
- **Free AI providers** — Groq, OpenRouter, CheaperInference (no credit card needed)
- **Auto-failover** — if one provider fails, automatically tries the next
- **Model switching** — `/model <name>` to change models at any time
- **Chat persistence** — `/save` and `/load` to disk (`~/.agy-tui-chat/chat.json`)
- **Provider testing** — `/test` to check all provider endpoints
- **Works on android-arm64/Termux** — pure Node.js, no native binaries

## Install

```bash
npm install -g /path/to/agy-tui-chat
agy-chat
```

Or run directly:

```bash
cd /path/to/agy-tui-chat
node index.js
```

## Commands

| Command | Description |
|---------|-------------|
| `/model <name>` | Select a model (e.g. `/model qwen/qwen3.8-27b`) |
| `/providers` | List all providers and their status |
| `/test` | Test all provider endpoints |
| `/clear` | Clear the chat |
| `/save` | Save chat to disk |
| `/load` | Load chat from disk |
| `/history` | Show recent message history |
| `/quit` or `/exit` | Exit the chat |

## Providers

| Provider | Free Tier | Credit Card | Example Models |
|----------|-----------|-------------|----------------|
| Groq | Yes | No | `qwen/qwen3.8-27b`, `openai/gpt-oss-20b` |
| OpenRouter | Yes (free models) | No | `meta-llama/llama-3.3-70b-instruct:free` |
| CheaperInference | Yes | No | `deepseek-v4-flash:free`, `mimo-v2.5:free` |

API keys are read from `/root/.secvibe/auth.json` or environment variables.

## Keys

Add keys to `/root/.secvibe/auth.json`:

```json
{
  "groq": { "type": "api_key", "key": "gsk_..." },
  "openrouter": { "type": "api_key", "key": "sk-or-v1-..." },
  "cheaperinference": { "type": "api_key", "key": "ci_live_..." }
}
```

## Built With

- [@earendil-works/pi-tui](https://github.com/earendil-works/pi) — TUI library (7 bugs fixed, validated)
- Node.js — no native dependencies, works on android-arm64
