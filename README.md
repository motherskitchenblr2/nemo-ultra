<div align="center">

<img src="https://github.com/thetoey/nemo-ultra/raw/main/assets/hero-3d-engine.svg" alt="Nemo-Ultra / The-Super — 3D Animated TUI Banner" width="100%" />

<br/>

### 🌌 Nemo-Ultra / The-Super — Next-Generation Terminal AI Chat Engine

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js](https://img.shields.io/badge/Node.js-18+-green.svg)](https://nodejs.org/)
[![Platform: android-arm64](https://img.shields.io/badge/Platform-android--arm64-blue.svg)](https://termux.com/)
[![Built by thetoey](https://img.shields.io/badge/Author-thetoey-purple.svg)](https://github.com/thetoey)

[Launch Interactive Space](#) • [System Matrix Specifications](#) • [Explore Theme Nodes](#)

</div>

---

## 📐 Multi-Dimensional System Stack

```mermaid
graph TD
    classDef zTop fill:#0d1117,stroke:#00f2fe,stroke-width:2px,color:#fff,font-weight:bold;
    classDef zMid fill:#161b22,stroke:#ff0844,stroke-width:1px,color:#ccd6f6;
    classDef zBase fill:#090d16,stroke:#30363d,stroke-width:1px,color:#8b949e,stroke-dasharray: 5 5;

    subgraph Top_Layer ["🛸 Z-INDEX 3: Realtime Motion Viewport"]
        A["[🎛️ UI Spatial Projection Render Node]"]:::zTop
    end

    subgraph Mid_Layer ["⚙️ Z-INDEX 2: Matrix & Vector Translation Engine"]
        B1["📊 AI Provider Routing Core"]:::zMid
        B2["🎨 Chat Stream Pipeline"]:::zMid
    end

    subgraph Base_Layer ["🚀 Z-INDEX 1: Native Micro-Architecture Layer"]
        C1["📥 Terminal Input Hub"]:::zBase
        C2["⚡ Zero-Dependency Processing"]:::zBase
    end

    C1 --> B1
    C2 --> B2
    B1 --> A
    B2 --> A
```

---

## 🍱 Architecture Performance Grid

| 🪐 3D Camera Coordinate Space | 💎 Pure Frosted Glass Panel Layouts |
| :--- | :--- |
| Map terminal arrays across clean multi-axis coordinates dynamically with native viewport configurations. | Smooth user components constructed entirely with custom color maps and dynamic vector layers. |

| ☄️ Hyper-Velocity Graphics Pipelines | 🌌 Preconfigured Ecosystem Archetypes |
| :--- | :--- |
| Stream heavy UI component metrics flawlessly through an optimized asynchronous hardware engine. | Beautiful terminal styles shipped natively, crafted explicitly to adapt seamlessly to modern IDE spaces. |

---

## 🚀 Features

- **TUI interface** — split layout: provider sidebar + chat stream + input editor
- **Free AI providers** — Groq, OpenRouter, CheaperInference (no credit card needed)
- **Auto-failover** — if one provider fails, automatically tries the next
- **Model switching** — `/model <name>` to change models at any time
- **Chat persistence** — `/save` and `/load` to disk (`~/.nemo-ultra/chat.json`)
- **Provider testing** — `/test` to check all provider endpoints
- **Web browsing** — `/browse <url>` to fetch a webpage into chat
- **Model benchmarking** — `/bench` to test response time
- **Works on android-arm64/Termux** — pure Node.js, no native binaries

## ⚡ Install

```bash
npm install -g /path/to/nemo-ultra
nemo-ultra
```

Or run directly:

```bash
cd /path/to/nemo-ultra
node index.js
```

## ⌨️ Commands

| Command | Description |
|---------|-------------|
| `/model <name>` | Select a model (e.g. `/model qwen/qwen3.8-27b`) |
| `/providers` | List all providers and their status |
| `/test` | Test all provider endpoints |
| `/clear` | Clear the chat |
| `/save` | Save chat to disk |
| `/load` | Load chat from disk |
| `/bench` | Benchmark model response |
| `/browse <url>` | Fetch a webpage into chat |
| `/history` | Show recent message history |
| `/quit` or `/exit` | Exit the chat |

## 🔑 API Keys

Add keys to `/root/.secvibe/auth.json`:

```json
{
  "groq": { "type": "api_key", "key": "gsk_..." },
  "openrouter": { "type": "api_key", "key": "sk-or-v1-..." },
  "cheaperinference": { "type": "api_key", "key": "ci_live_..." }
}
```

## 🛠️ Built With

- [@earendil-works/pi-tui](https://github.com/earendil-works/pi) — TUI library (7 bugs fixed, validated)
- Node.js — no native dependencies, works on android-arm64

---

<div align="center">

## 🤝 Build The Future Architecture Together

by **thetoey** — Open source for humanity.

[⭐ Star Core Repository](#) • [💬 Sync With Architecture Core Team](#)

</div>

---

## License

MIT — Open source for humanity, by **thetoey**.
