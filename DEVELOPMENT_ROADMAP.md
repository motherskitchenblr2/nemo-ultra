# Nemo-Ultra / The-Super — Development Roadmap

**Project:** Terminal AI Chat Client (TUI)  
**Author:** thetoey  
**Repository:** https://github.com/motherskitchenblr2/nemo-ultra  
**License:** MIT — Open source for humanity  
**Platform:** android-arm64 / Termux / Linux (pure Node.js, no native binaries)

---

## Overview

Nemo-Ultra / The-Super is a terminal-based AI chat client built on [`@earendil-works/pi-tui`](https://github.com/earendil-works/pi). It connects to free AI providers (Groq, OpenRouter, CheaperInference) with auto-failover, streaming responses, chat persistence, web browsing, and model benchmarking — all from inside your terminal.

This document tracks:
1. **All issues found** during development and audit
2. **How each issue was fixed**
3. **Current status** of the codebase
4. **Future roadmap** items

---

## Phase 1: Bug Fixes & Security Hardening (COMPLETED)

All issues below were identified during code review and runtime testing. Each fix has been implemented, syntax-validated (`node --check`), and pushed to the `main` branch.

### Issue #1 — Crash on every message submit
**Severity:** Critical  
**File:** `src/chat-tui.js` — `onInputSubmit()`  
**Root cause:** `this.editor.setText([""])` passed an **array** to `Editor.setText(text: string)`, which internally calls `text.replace(...)`, throwing `TypeError: text.replace is not a function`.  
**Fix:** Changed to `this.editor.setText("")` — passing an empty string instead of an array.  
**Status:** ✅ Fixed & tested

### Issue #2 — Crash on `/providers` command
**Severity:** Critical  
**File:** `src/chat-tui.js` — `case "providers"`  
**Root cause:** `aiClient.listProviders()` is `async` but was called without `await`, so `list.map(...)` threw `TypeError: list.map is not a function`.  
**Fix:** Wrapped in an async IIFE with `await aiClient.listProviders()`.  
**Status:** ✅ Fixed & tested

### Issue #3 — Infinite loop / OOM on `/history` command
**Severity:** Critical  
**File:** `src/chat-tui.js` — `case "history"`  
**Root cause:** The loop `for (const m of this.chatPane.messages)` called `this.chatPane.addMessage(...)` inside the same iteration, which appends to `this.chatPane.messages` while iterating it — an unbounded infinite loop that grows memory until OOM.  
**Fix:** Snapshot the array first: `const msgs = [...this.chatPane.messages]`, then iterate the snapshot and add system messages afterward.  
**Status:** ✅ Fixed & tested

### Issue #4 — SSRF vulnerability on `/browse <url>`
**Severity:** High  
**File:** `src/chat-tui.js` — `case "browse"`  
**Root cause:** `fetch(url)` accepted any URL with no scheme or host allowlist, allowing access to `127.0.0.1`, `169.254.169.254` (cloud metadata), and LAN endpoints.  
**Fix:** Added URL validation — only `http:`/`https:` schemes allowed; blocks `localhost`, `127.0.0.1`, `0.0.0.0`, `::1`, `169.254.169.254`, and RFC 1918 private IP ranges (`10.x`, `172.16-31.x`, `192.168.x`).  
**Status:** ✅ Fixed & tested

### Issue #5 — ANSI injection on fetched browse content
**Severity:** High  
**File:** `src/chat-tui.js` — `case "browse"`  
**Root cause:** Fetched HTML text was printed directly to the terminal without stripping ANSI escape sequences, allowing malicious pages to inject terminal control codes.  
**Fix:** Added `stripAnsi()` function that removes CSI (`\x1b[...m`), OSC (`\x1b]...\x07`), and charset escape sequences from fetched content before display.  
**Status:** ✅ Fixed & tested

### Issue #6 — Hardcoded credential path
**Severity:** Medium  
**File:** `src/ai-client.js` — `loadAuth()`  
**Root cause:** `readFileSync("/root/.secvibe/auth.json")` was hardcoded, with no env var override and no preference for environment variables.  
**Fix:** Now checks environment variables first (`GROQ_API_KEY`, `OPENROUTER_API_KEY`, `CHEAPERINFERENCE_API_KEY`), then falls back to `auth.json`. Supports `AGY_AUTH_PATH` env override for the auth file location.  
**Status:** ✅ Fixed

### Issue #7 — Broken provider failover (wrong model ID sent)
**Severity:** Medium  
**File:** `src/ai-client.js` — `streamChat()`  
**Root cause:** When falling back to a different provider, the code still sent `this.currentModel` (the original provider's model ID) to the fallback provider's API, causing `model_not_found` errors.  
**Fix:** Added `resolveModelForProvider(providerName, preferredModel)` — returns a model ID that the target provider actually supports (falls back to its first model if the preferred one isn't listed).  
**Status:** ✅ Fixed & tested

### Issue #8 — Broken SSE chunk buffering (dropped split JSON events)
**Severity:** Medium  
**File:** `src/ai-client.js` — `streamChat()` SSE parser  
**Root cause:** Raw network chunks were split on `\n` without a line buffer. If a `data: {json}` event was split across two TCP chunks, the partial JSON was silently dropped, losing response content. `\r\n` line endings were also not handled.  
**Fix:** Added `LineBuffer` class that accumulates partial lines across chunks, handles `\r\n`, `\n`, and `\r`, and flushes any remaining buffer on stream end or `[DONE]`.  
**Status:** ✅ Fixed & tested

### Issue #9 — Missing `/help` command
**Severity:** Low  
**File:** `src/chat-tui.js` — `switch` statement  
**Root cause:** The placeholder text and error messages referenced `/help`, but no `case "help"` existed in the command switch.  
**Fix:** Added `case "help"` and `case "?"` that list all available commands.  
**Status:** ✅ Fixed

### Issue #10 — Layout clipping: editor hidden when chat is long
**Severity:** Low  
**File:** `src/chat-tui.js` — `ChatTUI.render()`  
**Root cause:** The render logic used `sidebarLines.length` as `mainContentHeight`, so when the chat pane had more lines than the sidebar, the editor was pushed off-screen.  
**Fix:** Reworked layout so the editor is always pinned to the bottom of the main column, with chat filling the remaining space above it.  
**Status:** ✅ Fixed & tested

### Issue #11 — Stream buffer not rendered during streaming
**Severity:** Low  
**File:** `src/chat-tui.js` — `render()`  
**Root cause:** `this.streamBuffer` was updated but never drawn to the screen while streaming.  
**Fix:** Stream buffer lines are now wrapped and rendered in yellow above the editor during active streaming.  
**Status:** ✅ Fixed & tested

### Issue #12 — Unused import
**Severity:** Low  
**File:** `src/chat-tui.js`  
**Root cause:** `ProcessTerminal` was imported but never used.  
**Fix:** Removed the unused import.  
**Status:** ✅ Fixed

### Issue #13 — Metadata mismatch across project files
**Severity:** Low  
**Files:** `agy-skill.json`, `package.json`, `README.md`, `SKILL.md`  
**Root cause:** `agy-skill.json` still used `id: agy-tui-chat` and `author: motherskitchenblr2`; `package.json` referenced `thetoey/nemo-ultra` while git remote was `motherskitchenblr2/nemo-ultra`.  
**Fix:** Unified all metadata: `nemo-ultra` / `thetoey` everywhere. Git remote set to `motherskitchenblr2/nemo-ultra`.  
**Status:** ✅ Fixed

### Issue #14 — Plaintext chat persistence (no encryption warning)
**Severity:** Low  
**File:** `src/chat-tui.js` — `doSaveChat()`  
**Root cause:** Chat history was saved unencrypted to `~/.nemo-ultra/chat.json` with no user warning.  
**Fix:** Save confirmation now includes warning: `"Chat saved (plaintext — ~/.nemo-ultra/chat.json)."`  
**Status:** ✅ Fixed (encryption is a future roadmap item)

---

## Phase 2: Testing & Validation (COMPLETED)

| Test | Result |
|------|--------|
| `node --check index.js` | ✅ Pass |
| `node --check src/ai-client.js` | ✅ Pass |
| `node --check src/chat-tui.js` | ✅ Pass |
| TUI startup render | ✅ Renders sidebar + status bar + editor |
| Groq streaming completion | ✅ `qwen/qwen3.8-27b` returns "Hello there, my friend." |
| ANSI color output | ✅ 256-color TERM detected, codes generated correctly |

---

## Phase 3: Packaging & Distribution (COMPLETED)

| Item | Status |
|------|--------|
| GitHub repo created | ✅ `https://github.com/motherskitchenblr2/nemo-ultra` |
| All fixes pushed to `main` | ✅ |
| `package.json` with `bin: nemo-ultra` | ✅ |
| `agy-skill.json` for Antigravity launcher | ✅ |
| `SKILL.md` skill registration | ✅ |
| `README.md` with premium 3D design (Mermaid + SVG) | ✅ |
| `assets/hero-3d-engine.svg` animated banner | ✅ |
| `.gitignore` (excludes node_modules, package-lock) | ✅ |

---

## Phase 4: Future Roadmap (PLANNED)

### Short Term (Next Release)
- [ ] **Encrypted chat persistence** — AES-256 encryption for `~/.nemo-ultra/chat.json` with a user-supplied passphrase
- [ ] **Multi-session support** — Save/load multiple named conversations
- [ ] **Command aliases** — Short aliases for common commands (e.g. `/m` for `/model`)
- [ ] **Config file** — `~/.nemo-ultra/config.json` for provider preferences, theme colors, sidebar width

### Medium Term
- [ ] **TUI web browser mode** — Full reader mode with link navigation, history, and bookmarks (building on `/browse`)
- [ ] **Model comparison** — Side-by-side responses from two providers simultaneously
- [ ] **Plugin system** — Load custom slash commands from external JS files
- [ ] **Themes** — Dark/light/custom color schemes for the TUI

### Long Term
- [ ] **Publish to npm** — `npm install -g nemo-ultra`
- [ ] **Antigravity skill registration** — Register via `agy-skill-loader install` for in-pi launching
- [ ] **CI/CD pipeline** — GitHub Actions for syntax checks and runtime smoke tests
- [ ] **Mobile optimizations** — Better Termux-specific key handling and touch support

---

## How to Build & Run

```bash
# Clone (if you don't already have it)
git clone https://github.com/motherskitchenblr2/nemo-ultra.git
cd nemo-ultra

# Install dependencies
npm install

# Run
node index.js

# Or via npm
npm start
```

### In-App Commands

| Command | Description |
|---------|-------------|
| `/help` | Show all commands |
| `/model <name>` | Select AI model |
| `/providers` | List providers + key status |
| `/test` | Test all provider endpoints |
| `/clear` | Clear chat |
| `/save` | Save chat to disk |
| `/load` | Load chat from disk |
| `/bench [model]` | Benchmark response time |
| `/browse <url>` | Fetch webpage into chat |
| `/history` | Show message history |
| `/quit` | Exit |

---

## Known Limitations

1. **Plaintext persistence** — Chat history saved to `~/.nemo-ultra/chat.json` is not encrypted. Do not store sensitive conversations without enabling disk encryption separately.
2. **No authentication** — The TUI itself has no login/password; anyone with terminal access can read saved chats.
3. **Provider rate limits** — Free-tier models have rate limits; `/bench` and rapid successive requests may hit 429 errors.
4. **Android-arm64** — Tested on Termux. No X11 or browser required, but ANSI color support is assumed.

---

## Contributing

This project is open source under the MIT License. Contributions are welcome — especially for:
- Encryption of saved chats
- Additional AI providers
- TUI theme system
- Test coverage (unit tests for bug regressions)

Please open issues or pull requests at: https://github.com/motherskitchenblr2/nemo-ultra

---

**Built by thetoey** — Open source for humanity.
