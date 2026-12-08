import type { Locator, Page } from "playwright";
import { withProviderPage } from "../browser.js";
import { CHAT_TIMEOUT_MS, STABLE_MS } from "../config.js";
import type { ChatProvider, ChatTurn } from "../types.js";
import { flattenTurns } from "../util.js";
import { assertNoCloudflare, countReplies, firstVisible, waitForStableReply } from "./shared.js";

const URL = "https://chatgpt.com/";

// Update these selectors when OpenAI changes the DOM.
const EDITOR_SELECTORS = [
  "#prompt-textarea",
  'textarea[data-testid="prompt-textarea"]',
  'div.ProseMirror[contenteditable="true"]',
  'div[contenteditable="true"][data-placeholder]',
  "textarea",
];
const SEND_SELECTORS = [
  'button[data-testid="send-button"]',
  "#composer-submit-button",
  'button[aria-label*="Send" i]',
];
const NEW_CHAT_SELECTORS = [
  '[data-testid="create-new-chat-button"]',
  'a[data-testid="create-new-chat-button"]',
  'a:has-text("New chat")',
  'button:has-text("New chat")',
];
const REPLY_SELECTORS = [
  '[data-message-author-role="assistant"] .markdown',
  '[data-message-author-role="assistant"]',
  // Guest (logged-out) shell: every message is a plain <li> in <main>.
  "main li",
];
const STOP_SELECTORS = ['[data-testid="stop-button"]', 'button[aria-label*="Stop" i]'];

async function typePrompt(page: Page, editor: Locator, prompt: string): Promise<void> {
  const tagName = await editor.evaluate((el) => el.tagName.toUpperCase());
  if (tagName === "TEXTAREA") {
    await editor.fill(prompt);
    return;
  }
  await editor.click();
  await page.keyboard.insertText(prompt);
}

async function send(page: Page): Promise<void> {
  const button = page.locator(SEND_SELECTORS.join(", ")).first();
  if ((await button.count()) > 0 && (await button.isEnabled().catch(() => false))) {
    await button.click({ timeout: 5_000 }).catch(() => undefined);
    return;
  }
  await page.keyboard.press("Enter");
}

async function ask(turns: ChatTurn[]): Promise<string> {
  const prompt = flattenTurns(turns);
  return withProviderPage("chatgpt", async (page) => {
    await page.goto(URL, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await assertNoCloudflare(page);

    let editor: Locator;
    try {
      editor = await firstVisible(page, EDITOR_SELECTORS, 30_000);
    } catch (error) {
      await assertNoCloudflare(page);
      if (page.url().includes("auth.openai.com")) {
        throw new Error('Not logged in to ChatGPT. Run "npm run login -- chatgpt" first.');
      }
      throw error;
    }

    const newChat = page.locator(NEW_CHAT_SELECTORS.join(", ")).first();
    if ((await newChat.count()) > 0) await newChat.click({ timeout: 5_000 }).catch(() => undefined);

    const baselineCount = await countReplies(page, REPLY_SELECTORS);
    await typePrompt(page, editor, prompt);
    await send(page);

    return waitForStableReply(page, {
      replySelectors: REPLY_SELECTORS,
      stopSelectors: STOP_SELECTORS,
      timeoutMs: CHAT_TIMEOUT_MS,
      stableMs: STABLE_MS,
      baselineCount,
      ignoreText: prompt,
    });
  });
}

export const chatgptProvider: ChatProvider = { id: "chatgpt", label: "ChatGPT (web)", ask };
