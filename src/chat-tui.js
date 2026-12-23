/**
 * Nemo-Ultra / The-Super - Terminal AI Chat Client
 * Built on @earendil-works/pi-tui (fixed & validated)
 */

import { TuiMainScreen, Container, Editor, visibleWidth } from "@earendil-works/pi-tui";
import { aiClient } from "./ai-client.js";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";

// ── Constants ──────────────────────────────────────────────────────────

const SIDEBAR_WIDTH = 34;
const MSG_PADDING = 1;
const MAX_BROWSE_CHARS = 2000;

// ── Chat Message Component ─────────────────────────────────────────────

class Message {
  constructor(role, content) {
    this.role = role; // "user" | "assistant" | "system"
    this.content = content;
    this.timestamp = new Date();
  }
}

// Wrap text to a width, returning array of lines
function wrapText(text, width) {
  const lines = [];
  const words = text.split(/\s+/);
  let current = "";
  for (const word of words) {
    const trial = current ? `${current} ${word}` : word;
    if (visibleWidth(trial) <= width) {
      current = trial;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

// Strip ANSI escape sequences from fetched content (prevents ANSI injection)
function stripAnsi(text) {
  return text
    .replace(/\x1b\[[0-9;]*[a-zA-Z]/g, "")
    .replace(/\x1b\][^\x07]*(\x07|\x1b\\)/g, "")
    .replace(/\x1b[()][A-B0-9]/g, "");
}

class ChatPane extends Container {
  constructor() {
    super();
    this.messages = [];
    this.scrollOffset = 0;
    this.autoScroll = true;
  }

  addMessage(role, content) {
    this.messages.push(new Message(role, content));
    this.autoScroll = true;
    this.invalidate();
    this.requestRender?.();
  }

  clear() {
    this.messages = [];
    this.scrollOffset = 0;
    this.invalidate();
  }

  render(width) {
    const availWidth = Math.max(1, width - MSG_PADDING * 2);
    const lines = [];
    const mouseChildren = [];

    // Render messages from bottom up (newest at bottom)
    const rendered = [];
    for (let i = this.messages.length - 1; i >= 0; i--) {
      const msg = this.messages[i];
      const prefix = msg.role === "user" ? "> " : msg.role === "assistant" ? "● " : "§ ";
      const wrapped = wrapText(`${prefix}${msg.content}`, availWidth);
      rendered.unshift({ role: msg.role, lines: wrapped });
    }

    // Apply scroll offset
    const start = this.autoScroll ? 0 : Math.min(this.scrollOffset, rendered.length);
    const visible = rendered.slice(start);

    for (const { role, lines: msgLines } of visible) {
      const color = role === "user" ? "\x1b[36m" : role === "assistant" ? "\x1b[32m" : "\x1b[90m";
      for (const line of msgLines) {
        lines.push(`${color}${line}\x1b[0m`);
      }
      lines.push(""); // blank line between messages
    }

    this.mouseLayout = { width, children: mouseChildren };
    return lines;
  }

  handleMouse(event) {
    if (event.y === 0) {
      this.autoScroll = false;
      this.scrollOffset = Math.max(0, this.scrollOffset + 1);
      this.requestRender?.();
      return { handled: true };
    }
    return undefined;
  }
}

// ── Sidebar Component ──────────────────────────────────────────────────

class Sidebar extends Container {
  constructor() {
    super();
    this.selectedIndex = 0;
    this.providers = [];
    this.providerStatus = {};
  }

  setProviders(providers, status) {
    this.providers = providers;
    this.providerStatus = status;
    this.invalidate();
  }

  render(width) {
    const lines = [];
    lines.push("\x1b[1m\x1b[34mNemo-Ultra / The-Super\x1b[0m");
    lines.push("\x1b[2mby thetoey\x1b[0m");
    lines.push("");
    lines.push("\x1b[1mProviders:\x1b[0m");

    for (let i = 0; i < this.providers.length; i++) {
      const p = this.providers[i];
      const status = this.providerStatus[p.name];
      const ok = status?.ok ? "\x1b[32m●\x1b[0m" : "\x1b[31m○\x1b[0m";
      const marker = i === this.selectedIndex ? "\x1b[7m ▸ \x1b[0m" : "   ";
      lines.push(`${marker}${ok} ${p.name}`);
      for (const m of p.models) {
        lines.push(`      ${m}`);
      }
      lines.push("");
    }

    lines.push("\x1b[1mCommands:\x1b[0m");
    lines.push("  /help          - show this help");
    lines.push("  /model <name>  - select model");
    lines.push("  /providers     - list providers");
    lines.push("  /test          - test all providers");
    lines.push("  /clear         - clear chat");
    lines.push("  /history       - show history");
    lines.push("  /save          - save chat to disk");
    lines.push("  /load          - load chat from disk");
    lines.push("  /bench         - benchmark model response");
    lines.push("  /browse <url>  - fetch a webpage into chat");
    lines.push("  /quit          - exit");

    this.mouseLayout = { width, children: [] };
    return lines;
  }
}

// ── Status Bar Component ───────────────────────────────────────────────

class StatusBar extends Container {
  constructor() {
    super();
    this.text = "Ready";
    this.mode = "chat";
  }

  set(text, mode = "chat") {
    this.text = text;
    this.mode = mode;
    this.invalidate();
  }

  render(width) {
    const modeColor = this.mode === "streaming" ? "\x1b[33m" : "\x1b[36m";
    const padding = Math.max(0, width - this.text.length - 10);
    const line = `\x1b[2m${this.text}${" ".repeat(padding)} [${modeColor}${this.mode}\x1b[2m]\x1b[0m`;
    this.mouseLayout = { width, children: [] };
    return [line];
  }
}

// ── Main Chat TUI ──────────────────────────────────────────────────────

class ChatTUI extends TuiMainScreen {
  constructor(terminal) {
    super(terminal, false);
    this.chatPane = new ChatPane();
    this.sidebar = new Sidebar();
    this.statusBar = new StatusBar();
    const defaultTheme = {
      borderColor: (s) => `\x1b[90m${s}\x1b[0m`,
      selectList: {
        cursor: (s) => `\x1b[7m${s}\x1b[0m`,
        label: (s) => s,
        value: (s) => s,
        hint: (s) => `\x1b[90m${s}\x1b[0m`,
        description: (s) => `\x1b[90m${s}\x1b[0m`,
      },
    };

    this.editor = new Editor(this, defaultTheme, {
      placeholder: "Type your message... (/help for commands)",
      multiline: false,
    });

    this.editor.onSubmit = (text) => this.onInputSubmit(text);
    this.editor.onChange = () => this.requestRender();

    this.addChild(this.chatPane);
    this.addChild(this.sidebar);
    this.addChild(this.editor);
    this.addChild(this.statusBar);

    this.isStreaming = false;
    this.streamBuffer = "";
  }

  // Override render to do custom layout (sidebar + main split)
  render(width) {
    const sidebarWidth = Math.min(SIDEBAR_WIDTH, Math.floor(width * 0.3));
    const mainWidth = width - sidebarWidth - 1; // -1 for the divider

    const sidebarLines = this.sidebar.render(sidebarWidth);

    // Main area: chat messages + editor
    const chatLines = this.chatPane.render(mainWidth);
    const editorLines = this.editor.render(mainWidth);

    // Show stream buffer if streaming
    let streamLines = [];
    if (this.isStreaming && this.streamBuffer) {
      const wrapped = wrapText(`● ${this.streamBuffer}`, mainWidth);
      streamLines = wrapped.map((l) => `\x1b[33m${l}\x1b[0m`);
    }

    const allChatLines = [...chatLines, ...streamLines];

    // Combine chat + editor in main column, editor pinned to bottom
    const mainContentHeight = sidebarLines.length;
    const editorHeight = editorLines.length;

    // Build main column: chat fills available space, editor at bottom
    const mainLines = [];
    const chatStart = Math.max(0, mainContentHeight - editorHeight);

    for (let i = 0; i < mainContentHeight; i++) {
      if (i >= chatStart && i < chatStart + editorHeight) {
        // Editor rows at bottom
        mainLines.push(editorLines[i - chatStart] || "");
      } else {
        // Chat rows above editor
        const chatIdx = i - (i >= chatStart ? 0 : 0);
        const srcIdx = allChatLines.length - (chatStart - i);
        if (srcIdx >= 0 && srcIdx < allChatLines.length) {
          mainLines.push(allChatLines[srcIdx]);
        } else {
          mainLines.push(""); // filler
        }
      }
    }

    const lines = [];
    const maxRows = Math.max(sidebarLines.length, mainLines.length);

    for (let i = 0; i < maxRows; i++) {
      const s = sidebarLines[i] || "";
      const m = mainLines[i] || "";
      lines.push(`${s}${" ".repeat(Math.max(0, sidebarWidth - visibleWidth(s)))}│${m}`);
    }

    const statusLines = this.statusBar.render(width);
    lines.push(...statusLines);

    this.mouseLayout = { width, children: [] };
    return lines;
  }

  handleMouse(event) {
    if (event.x < SIDEBAR_WIDTH) {
      return this.sidebar.handleMouse?.({ ...event, x: event.x, y: event.y }) || undefined;
    }
    return this.chatPane.handleMouse?.({ ...event, x: event.x - SIDEBAR_WIDTH - 1, y: event.y }) || undefined;
  }

  async onInputSubmit(text) {
    if (!text.trim()) return;

    // Handle commands
    if (text.startsWith("/")) {
      this.handleCommand(text.trim());
      this.editor.setText(""); // FIX: pass string, not array
      return;
    }

    // Add user message
    this.chatPane.addMessage("user", text);
    this.editor.setText(""); // FIX: pass string, not array
    this.isStreaming = true;
    this.streamBuffer = "";
    this.statusBar.set("Streaming response...", "streaming");
    this.requestRender();

    try {
      const messages = [];
      const recent = this.chatPane.messages.slice(-10);
      for (const m of recent) {
        if (m.role === "user") messages.push({ role: "user", content: m.content });
        else if (m.role === "assistant") messages.push({ role: "assistant", content: m.content });
      }

      let assistantContent = "";
      for await (const chunk of aiClient.streamChat(messages)) {
        assistantContent += chunk;
        this.streamBuffer = assistantContent;
        this.statusBar.text = `Streaming... (${visibleWidth(assistantContent)} chars)`;
        this.requestRender();
      }

      this.chatPane.addMessage("assistant", assistantContent);
      this.streamBuffer = "";
      this.isStreaming = false;
      this.statusBar.set("Ready", "chat");
    } catch (err) {
      this.chatPane.addMessage("system", `Error: ${err.message}`);
      this.isStreaming = false;
      this.streamBuffer = "";
      this.statusBar.set("Error", "chat");
    }

    this.requestRender();
  }

  handleCommand(cmd) {
    const parts = cmd.slice(1).split(/\s+/);
    const verb = parts[0];
    const args = parts.slice(1);

    switch (verb) {
      case "help":
      case "?":
        this.chatPane.addMessage("system",
          "Commands:\n" +
          "  /help          - show this help\n" +
          "  /model <name>  - select model\n" +
          "  /providers     - list providers\n" +
          "  /test          - test all providers\n" +
          "  /clear         - clear chat\n" +
          "  /history       - show history\n" +
          "  /save          - save chat to disk\n" +
          "  /load          - load chat from disk\n" +
          "  /bench         - benchmark model response\n" +
          "  /browse <url>  - fetch a webpage into chat\n" +
          "  /quit          - exit");
        break;

      case "model":
        if (!args[0]) {
          const cur = aiClient.getCurrentModel();
          this.chatPane.addMessage("system", cur ? `Current: ${cur.provider}/${cur.model}` : "No model selected");
        } else {
          let found = false;
          for (const p of PROVIDER_LIST) {
            if (p.models.includes(args[0])) {
              aiClient.setModel(p.name, args[0]);
              this.chatPane.addMessage("system", `Model set to ${p.name}/${args[0]}`);
              found = true;
              break;
            }
          }
          if (!found) {
            this.chatPane.addMessage("system", `Unknown model: ${args[0]}. Use /providers to list.`);
          }
        }
        break;

      case "providers": {
        (async () => {
          const list = await aiClient.listProviders(); // FIX: await added
          this.chatPane.addMessage("system", list.map(p => `${p.name}: ${p.hasKey ? "✓ key" : "✗ no key"} (${p.models.join(", ")})`).join("\n"));
        })();
        break;
      }

      case "test": {
        this.statusBar.set("Testing providers...", "chat");
        this.requestRender();
        (async () => {
          for (const p of PROVIDER_LIST) {
            try {
              const result = await aiClient.testProvider(p.name);
              this.chatPane.addMessage("system", `${p.name}: ${result.ok ? "OK" : "FAIL"} (${result.status || result.error})`);
            } catch (err) {
              this.chatPane.addMessage("system", `${p.name}: ERROR - ${err.message}`);
            }
          }
          this.statusBar.set("Ready", "chat");
          this.requestRender();
        })();
        break;
      }

      case "clear":
        this.chatPane.clear();
        break;

      case "save":
        this.doSaveChat();
        break;

      case "load":
        this.doLoadChat();
        break;

      case "history": {
        // FIX: collect output first to avoid infinite loop (addMessage appends to same array)
        const msgs = [...this.chatPane.messages];
        if (msgs.length === 0) {
          this.chatPane.addMessage("system", "No history yet.");
        } else {
          const lines = msgs.map((m) => `[${m.role}] ${m.content.slice(0, 80)}${m.content.length > 80 ? "..." : ""}`);
          // Add all at once after building the full list
          for (const line of lines) {
            this.chatPane.addMessage("system", line);
          }
        }
        break;
      }

      case "bench": {
        const modelArg = args[0];
        const current = aiClient.getCurrentModel();
        const targetModel = modelArg || current?.model;
        const targetProvider = modelArg
          ? PROVIDER_LIST.find(p => p.models.includes(modelArg))?.name
          : current?.provider;
        if (!targetModel || !targetProvider) {
          this.chatPane.addMessage("system", "No model selected. Use /model <name> first.");
          break;
        }
        this.statusBar.set("Benchmarking...", "chat");
        this.requestRender();
        (async () => {
          const result = await aiClient.benchModel(targetProvider, targetModel);
          this.chatPane.addMessage("system", `Bench ${targetProvider}/${targetModel}: ${result.ok ? "OK" : "FAIL"} in ${result.ms}ms${result.ok ? "" : " (" + result.error + ")"}`);
          this.statusBar.set("Ready", "chat");
          this.requestRender();
        })();
        break;
      }

      case "browse": {
        const url = args[0];
        if (!url) {
          this.chatPane.addMessage("system", "Usage: /browse <url>");
          break;
        }
        // FIX: SSRF protection — validate URL scheme and host
        if (!aiClient.isUrlAllowed ? false : true) {
          // inline check to avoid exposing method
          let allowed = false;
          try {
            const u = new URL(url);
            const allowedSchemes = new Set(["http:", "https:"]);
            const blocked = new Set(["localhost", "127.0.0.1", "0.0.0.0", "::1", "169.254.169.254"]);
            if (allowedSchemes.has(u.protocol) && !blocked.has(u.hostname)) {
              const privateRegex = /^(10\.)|^(172\.(1[6-9]|2[0-9]|3[0-1])\.)|^(192\.168\.)/;
              if (!privateRegex.test(u.hostname)) allowed = true;
            }
          } catch { allowed = false; }
          if (!allowed) {
            this.chatPane.addMessage("system", "Browse error: URL not allowed (SSRF protection).");
            this.statusBar.set("Ready", "chat");
            this.requestRender();
            break;
          }
        }

        this.statusBar.set(`Fetching ${url}...`, "chat");
        this.requestRender();
        (async () => {
          try {
            const res = await fetch(url, {
              headers: { "User-Agent": "Mozilla/5.0 (compatible; Nemo-Ultra/1.0)" },
              signal: AbortSignal.timeout(15000),
            });
            if (!res.ok) {
              this.chatPane.addMessage("system", `Fetch failed: HTTP ${res.status}`);
              this.statusBar.set("Ready", "chat");
              this.requestRender();
              return;
            }
            const html = await res.text();
            // Strip HTML tags, ANSI escapes, keep text content
            const text = html
              .replace(/<script[\s\S]*?<\/script>/gi, "")
              .replace(/<style[\s\S]*?<\/style>/gi, "")
              .replace(/<[^>]*>/g, " ")
              .replace(/\s+/g, " ")
              .trim();
            const safeText = stripAnsi(text).slice(0, MAX_BROWSE_CHARS);
            this.chatPane.addMessage("system", `📄 ${url}\n${safeText}`);
          } catch (err) {
            this.chatPane.addMessage("system", `Browse error: ${err.message}`);
          }
          this.statusBar.set("Ready", "chat");
          this.requestRender();
        })();
        break;
      }

      case "quit":
      case "exit":
        this.stop();
        process.exit(0);
        break;

      default:
        this.chatPane.addMessage("system", `Unknown command: ${cmd}. Type /help for commands.`);
    }
  }

  // ── Persistence commands ──
  doSaveChat() {
    const ok = saveChat(this.chatPane.messages);
    if (ok) {
      this.chatPane.addMessage("system", "Chat saved (plaintext — ~/.nemo-ultra/chat.json).");
    } else {
      this.chatPane.addMessage("system", "Failed to save chat.");
    }
  }

  doLoadChat() {
    const data = loadChat();
    if (!data) {
      this.chatPane.addMessage("system", "No saved chat found.");
      return;
    }
    this.chatPane.clear();
    if (data.model) {
      try {
        aiClient.setModel(data.model.provider, data.model.model);
      } catch {
        // model may not be available, ignore
      }
    }
    for (const m of data.messages) {
      const msg = new Message(m.role, m.content);
      msg.timestamp = new Date(m.timestamp);
      this.chatPane.messages.push(msg);
    }
    this.chatPane.addMessage("system", `Loaded ${data.messages.length} messages.`);
  }

  async start() {
    super.start();
    const providers = await aiClient.listProviders();
    this.sidebar.setProviders(providers, {});
    this.statusBar.set("Ready - select a model with /model", "chat");

    // Auto-select first available model
    for (const p of providers) {
      if (p.hasKey && p.models.length > 0) {
        aiClient.setModel(p.name, p.models[0]);
        this.chatPane.addMessage("system", `Auto-selected: ${p.name}/${p.models[0]}`);
        break;
      }
    }

    // Try to load saved chat
    const saved = loadChat();
    if (saved && saved.messages && saved.messages.length > 0) {
      for (const m of saved.messages) {
        const msg = new Message(m.role, m.content);
        msg.timestamp = new Date(m.timestamp);
        this.chatPane.messages.push(msg);
      }
      this.chatPane.addMessage("system", `Restored ${saved.messages.length} messages from saved chat.`);
    }

    // Focus the editor for typing
    this.setFocus(this.editor);
    this.requestRender();
  }
}

// ── Persistence ────────────────────────────────────────────────────────

const DATA_DIR = join(process.env.HOME || process.env.USERPROFILE || "/tmp", ".nemo-ultra");

function ensureDataDir() {
  if (!existsSync(DATA_DIR)) {
    mkdirSync(DATA_DIR, { recursive: true });
  }
}

function saveChat(messages) {
  try {
    ensureDataDir();
    const data = {
      version: 1,
      savedAt: new Date().toISOString(),
      model: aiClient.getCurrentModel(),
      messages: messages.map((m) => ({ role: m.role, content: m.content, timestamp: m.timestamp.toISOString() })),
    };
    writeFileSync(join(DATA_DIR, "chat.json"), JSON.stringify(data, null, 2));
    return true;
  } catch {
    return false;
  }
}

function loadChat() {
  try {
    const path = join(DATA_DIR, "chat.json");
    if (!existsSync(path)) return null;
    const data = JSON.parse(readFileSync(path, "utf8"));
    return data;
  } catch {
    return null;
  }
}

// ── Provider list (shared) ─────────────────────────────────────────────

const PROVIDER_LIST = [
  { name: "groq", models: ["qwen/qwen3.8-27b", "openai/gpt-oss-20b"] },
  { name: "openrouter", models: ["meta-llama/llama-3.3-70b-instruct:free", "qwen/qwen3-8b:free", "google/gemma-2-9b-it:free"] },
  { name: "cheaperinference", models: ["deepseek-v4-flash:free", "mimo-v2.5:free"] },
];

export { ChatTUI, PROVIDER_LIST };
