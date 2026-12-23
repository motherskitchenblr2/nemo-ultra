/**
 * AI Client - connects to free AI providers (Groq, OpenRouter, CheaperInference)
 * Auto-falls back between providers on failure.
 */

import { readFileSync } from "node:fs";

// ── Auth loading ───────────────────────────────────────────────────────
// Prefer env vars; fall back to auth.json only if env vars are missing.
function loadAuth() {
  try {
    const authPath = process.env.AGY_AUTH_PATH || "/root/.secvibe/auth.json";
    const data = readFileSync(authPath, "utf8");
    return JSON.parse(data);
  } catch {
    return {};
  }
}

let cachedAuth = null;
function getAuth() {
  if (!cachedAuth) cachedAuth = loadAuth();
  return cachedAuth;
}

// ── Providers ──────────────────────────────────────────────────────────

const PROVIDERS = [
  {
    name: "groq",
    baseUrl: "https://api.groq.com/openai/v1",
    models: ["qwen/qwen3.8-27b", "openai/gpt-oss-20b"],
    getApiKey() {
      const auth = getAuth();
      return process.env.GROQ_API_KEY || auth?.groq?.key;
    },
  },
  {
    name: "openrouter",
    baseUrl: "https://openrouter.ai/api/v1",
    models: ["meta-llama/llama-3.3-70b-instruct:free", "qwen/qwen3-8b:free", "google/gemma-2-9b-it:free"],
    getApiKey() {
      const auth = getAuth();
      return process.env.OPENROUTER_API_KEY || auth?.openrouter?.key;
    },
  },
  {
    name: "cheaperinference",
    baseUrl: "https://api.cheaperinference.com/v1",
    models: ["deepseek-v4-flash:free", "mimo-v2.5:free"],
    getApiKey() {
      const auth = getAuth();
      return process.env.CHEAPERINFERENCE_API_KEY || auth?.cheaperinference?.key;
    },
  },
];

// ── URL allowlist for /browse (SSRF protection) ────────────────────────

const ALLOWED_SCHEMES = new Set(["http:", "https:"]);
const BLOCKED_HOSTS = new Set([
  "localhost", "127.0.0.1", "0.0.0.0", "::1",
  "169.254.169.254", // AWS metadata
]);

function isUrlAllowed(url) {
  try {
    const u = new URL(url);
    if (!ALLOWED_SCHEMES.has(u.protocol)) return false;
    if (BLOCKED_HOSTS.has(u.hostname)) return false;
    // Block private IP ranges (RFC 1918)
    const privateRegex = /^(10\.)|^(172\.(1[6-9]|2[0-9]|3[0-1])\.)|^(192\.168\.)/;
    if (privateRegex.test(u.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

// ── ANSI escape stripper ─────────────────────────────────────────────

function stripAnsi(text) {
  return text
    .replace(/\x1b\[[0-9;]*[a-zA-Z]/g, "")      // CSI sequences
    .replace(/\x1b\][^\x07]*(\x07|\x1b\\)/g, "") // OSC sequences
    .replace(/\x1b[()][A-B0-9]/g, "")            // charset
    .replace(/\x1b[0-9;]*[a-zA-Z]/g, "");        // any remaining ESC sequences
}

// ── SSE line buffer ────────────────────────────────────────────────────

class LineBuffer {
  constructor() {
    this.buffer = "";
  }

  feed(chunk) {
    this.buffer += chunk;
    const lines = [];
    // Handle \r\n, \n, \r
    const parts = this.buffer.split(/\r\n|\n|\r/);
    // Keep the last part as incomplete line (may be split across chunks)
    this.buffer = parts.pop() || "";
    for (const part of parts) lines.push(part);
    return lines;
  }

  flush() {
    const remaining = this.buffer;
    this.buffer = "";
    return remaining ? [remaining] : [];
  }
}

export class AIClient {
  constructor() {
    this.currentProvider = null;
    this.currentModel = null;
    this.abortController = null;
  }

  async listProviders() {
    const results = [];
    for (const p of PROVIDERS) {
      const key = p.getApiKey();
      results.push({
        name: p.name,
        hasKey: Boolean(key),
        models: p.models,
        baseUrl: p.baseUrl,
      });
    }
    return results;
  }

  async testProvider(name) {
    const p = PROVIDERS.find((x) => x.name === name);
    if (!p) throw new Error(`Unknown provider: ${name}`);
    const key = p.getApiKey();
    if (!key) throw new Error(`No API key for ${name}`);
    try {
      const res = await fetch(`${p.baseUrl}/models`, {
        headers: { Authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(5000),
      });
      return { ok: res.ok, status: res.status };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  async benchModel(providerName, model) {
    const p = PROVIDERS.find((x) => x.name === providerName);
    if (!p) throw new Error(`Unknown provider: ${providerName}`);
    const key = p.getApiKey();
    if (!key) throw new Error(`No API key for ${providerName}`);

    const start = Date.now();
    try {
      const res = await fetch(`${p.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content: "hi" }],
          stream: false,
          max_tokens: 10,
        }),
        signal: AbortSignal.timeout(15000),
      });
      const ms = Date.now() - start;
      return { ok: res.ok, status: res.status, ms };
    } catch (err) {
      const ms = Date.now() - start;
      return { ok: false, error: err.message, ms };
    }
  }

  // Resolve a model for a specific provider. If the model isn't in that
  // provider's list, fall back to its first available model.
  resolveModelForProvider(providerName, preferredModel) {
    const p = PROVIDERS.find((x) => x.name === providerName);
    if (!p) return null;
    if (p.models.includes(preferredModel)) return preferredModel;
    return p.models.length > 0 ? p.models[0] : null;
  }

  setModel(providerName, model) {
    const p = PROVIDERS.find((x) => x.name === providerName);
    if (!p) throw new Error(`Unknown provider: ${providerName}`);
    this.currentProvider = p;
    this.currentModel = model;
  }

  getCurrentModel() {
    return this.currentProvider && this.currentModel
      ? { provider: this.currentProvider.name, model: this.currentModel }
      : null;
  }

  async *streamChat(messages, onChunk) {
    if (!this.currentProvider) {
      throw new Error("No model selected. Use /model to pick one.");
    }

    this.abortController = new AbortController();

    // Build ordered provider list: current first, then others.
    // When falling back, resolve a model that the fallback provider supports.
    const providersToTry = [this.currentProvider, ...PROVIDERS.filter((p) => p.name !== this.currentProvider.name)];

    for (const p of providersToTry) {
      const k = p.getApiKey();
      if (!k) continue;

      const modelForThisProvider = this.resolveModelForProvider(p.name, this.currentModel);
      if (!modelForThisProvider) continue;

      try {
        const res = await fetch(`${p.baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${k}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: modelForThisProvider,
            messages,
            stream: true,
            temperature: 0.7,
            max_tokens: 4096,
          }),
          signal: this.abortController.signal,
        });

        if (!res.ok || !res.body) {
          continue; // try next provider
        }

        this.currentProvider = p;
        this.currentModel = modelForThisProvider;

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        const lineBuf = new LineBuffer();

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const text = decoder.decode(value, { stream: true });
          const lines = lineBuf.feed(text);

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("data: ")) continue;
            const payload = trimmed.slice(6).trim();
            if (payload === "[DONE]") {
              this.abortController = null;
              // Flush any remaining buffer
              const remaining = lineBuf.flush();
              for (const rem of remaining) {
                if (rem.startsWith("data: ")) {
                  const remPayload = rem.slice(6).trim();
                  if (remPayload !== "[DONE]") {
                    try {
                      const json = JSON.parse(remPayload);
                      const delta = json.choices?.[0]?.delta?.content;
                      if (delta) {
                        yield delta;
                        if (onChunk) onChunk(delta);
                      }
                    } catch {}
                  }
                }
              }
              return;
            }
            try {
              const json = JSON.parse(payload);
              const delta = json.choices?.[0]?.delta?.content;
              if (delta) {
                yield delta;
                if (onChunk) onChunk(delta);
              }
            } catch {
              // ignore parse errors on partial lines
            }
          }
        }

        // Flush remaining buffer on stream end
        const remaining = lineBuf.flush();
        for (const rem of remaining) {
          if (rem.startsWith("data: ")) {
            const remPayload = rem.slice(6).trim();
            if (remPayload !== "[DONE]") {
              try {
                const json = JSON.parse(remPayload);
                const delta = json.choices?.[0]?.delta?.content;
                if (delta) {
                  yield delta;
                  if (onChunk) onChunk(delta);
                }
              } catch {}
            }
          }
        }

        this.abortController = null;
        return;
      } catch (err) {
        if (err.name === "AbortError") {
          this.abortController = null;
          return;
        }
        continue; // try next provider
      }
    }

    this.abortController = null;
    throw new Error("All AI providers failed. Check your API keys and network.");
  }

  abort() {
    if (this.abortController) {
      this.abortController.abort();
    }
  }
}

export const aiClient = new AIClient();
