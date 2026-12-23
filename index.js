#!/usr/bin/env node
/**
 * Nemo-Ultra / The-Super - Entry point
 * Terminal AI chat client using pi-tui + free AI providers
 */

import { ProcessTerminal } from "@earendil-works/pi-tui/dist/terminal.js";
import { ChatTUI } from "./src/chat-tui.js";

const terminal = new ProcessTerminal();
const tui = new ChatTUI(terminal);

process.on("SIGINT", () => {
  tui.stop();
  process.exit(0);
});

process.on("SIGTERM", () => {
  tui.stop();
  process.exit(0);
});

tui.start().catch((err) => {
  console.error("Failed to start TUI:", err);
  process.exit(1);
});
