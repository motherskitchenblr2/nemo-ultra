/**
 * AI Client - connects to free AI providers (Groq, OpenRouter, CheaperInference)
 * Auto-falls back between providers on failure.
 */

import { readFileSync } from "node:fs";

let cachedAuth = null;

function loadAuth() {
  if (cachedAuth) return cachedAuth;
  try {
    const data = readFileSync("/root/.secvibe/auth.json", "utf8");
    cachedAuth = JSON.parse(data);
    return cachedAuth;
  } catch {
    return {};
  }
}

const PROVIDERS = [
  {
    name: "groq",
    baseUrl: "https://api.groq.com/openai/v1",
    models: ["qwen/qwen3.8-27b", "openai/gpt-oss-20b"],
    getApiKey() {
      const auth = loadAuth();
      return auth?.groq?.key || process.env.GROQ_API_KEY;
    },
  },
  {
    name: "openrouter",
    baseUrl: "https://openrouter.ai/api/v1",
    models: ["meta-llama/llama-3.3-70b-instruct:free", "qwen/qwen3-8b:free", "google/gemma-2-9b-it:free"],
    getApiKey() {
      const auth = loadAuth();
      return auth?.openrouter?.key || process.env.OPENROUTER_API_KEY;
    },
  },
  {
    name: "cheaperinference",
    baseUrl: "https://api.cheaperinference.com/v1",
    models: ["deepseek-v4-flash:free", "mimo-v2.5:free"],
    getApiKey() {
      const auth = loadAuth();
      return auth?.cheaperinference?.key || process.env.CHEAPERINFERENCE_API_KEY;
    },
  },
];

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
    const key = this.currentProvider.getApiKey();
    if (!key) {
      throw new Error(`No API key for ${this.currentProvider.name}`);
    }

    this.abortController = new AbortController();

    // Try current provider first, then fall back to others
    const providersToTry = [this.currentProvider, ...PROVIDERS.filter((p) => p.name !== this.currentProvider.name)];

    for (const p of providersToTry) {
      const k = p.getApiKey();
      if (!k) continue;

      try {
        const res = await fetch(`${p.baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${k}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: this.currentModel,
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

        this.currentProvider = p; // switch to working provider

        const reader = res.body.getReader();
        const decoder = new TextDecoder();

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const text = decoder.decode(value, { stream: true });
          for (const line of text.split("\n")) {
            if (line.startsWith("data: ")) {
              const payload = line.slice(6);
              if (payload === "[DONE]") {
                this.abortController = null;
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
