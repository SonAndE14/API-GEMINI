import path from "node:path";
import type { ProviderId } from "./types.js";

export const ROOT = process.cwd();

export const PROFILE_DIR = process.env.PROFILE_DIR
  ? path.resolve(process.env.PROFILE_DIR)
  : path.join(ROOT, "profiles");

export const PORT = Number(process.env.PORT ?? 3210);
export const HOST = process.env.HOST ?? "127.0.0.1";

// HEADLESS=1 forces headless, HEADLESS=0 forces a visible browser.
// Unset = automatic: Gemini runs headless, ChatGPT needs a real headed browser to
// pass Cloudflare (`--window-position` keeps that window off-screen).
export const HEADLESS_ENV = process.env.HEADLESS;
export const HEADED_VISIBLE = process.env.HEADED_VISIBLE === "1";

export function isHeaded(provider: ProviderId): boolean {
  if (HEADLESS_ENV === "0") return true;
  if (HEADLESS_ENV === "1") return false;
  return provider === "chatgpt";
}

// Empty = Playwright's bundled Chromium. "chrome" = the installed Google Chrome.
export const BROWSER_CHANNEL = process.env.BROWSER_CHANNEL ?? "";

export const CHAT_TIMEOUT_MS = Number(process.env.CHAT_TIMEOUT_MS ?? 240_000);
export const STABLE_MS = Number(process.env.STABLE_MS ?? 2_500);
