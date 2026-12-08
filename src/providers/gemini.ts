import type { Page } from "playwright";
import { withProviderPage } from "../browser.js";
import { CHAT_TIMEOUT_MS, STABLE_MS } from "../config.js";
import type { ChatProvider, ChatTurn } from "../types.js";
import { flattenTurns } from "../util.js";
import { assertNoCloudflare, countReplies, firstVisible, waitForStableReply } from "./shared.js";

const URL = "https://gemini.google.com/app";

// Update these selectors when Google changes the DOM.
const EDITOR_SELECTORS = [
  'rich-textarea [contenteditable="true"]',
  'div.ql-editor[contenteditable="true"]',
  '[contenteditable="true"][role="textbox"]',
];
const NEW_CHAT_SELECTORS = [
  'button[aria-label*="New chat" i]',
  'a[aria-label*="New chat" i]',
  '[data-test-id="new-chat-button"]',
];
const REPLY_SELECTORS = [
  "model-response message-content",
  "model-response .markdown",
  "model-response",
];
const STOP_SELECTORS = ['button[aria-label*="Stop" i]', "button.stop-icon"];
const SEND_SELECTORS = ['button[aria-label*="Send" i]', "button.send-button"];

async function waitForGenerationStart(page: Page, baselineCount: number): Promise<boolean> {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    if ((await page.locator(STOP_SELECTORS.join(", ")).count()) > 0) return true;
    if ((await page.locator("model-response").count()) > baselineCount) return true;
    await page.waitForTimeout(300);
  }
  return false;
}

async function assertLoggedIn(page: Page): Promise<void> {
  if (page.url().includes("accounts.google.com")) {
    throw new Error('Not logged in to Gemini. Run "npm run login -- gemini" first.');
  }
  const signIn = page.locator('a[href*="accounts.google.com"], button:has-text("Sign in")').first();
  if ((await signIn.count()) > 0 && (await signIn.isVisible().catch(() => false))) {
    throw new Error('Not logged in to Gemini. Run "npm run login -- gemini" first.');
  }
}

async function ask(turns: ChatTurn[]): Promise<string> {
  const prompt = flattenTurns(turns);
  return withProviderPage("gemini", async (page) => {
    await page.goto(URL, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await assertNoCloudflare(page);
    await assertLoggedIn(page);

    const newChat = page.locator(NEW_CHAT_SELECTORS.join(", ")).first();
    if ((await newChat.count()) > 0) await newChat.click({ timeout: 5_000 }).catch(() => undefined);

    const editor = await firstVisible(page, EDITOR_SELECTORS, 45_000);
    const baselineCount = await countReplies(page, REPLY_SELECTORS);

    await editor.click();
    await page.keyboard.insertText(prompt);

    const sendButton = page.locator(SEND_SELECTORS.join(", ")).first();
    const hasSendButton = (await sendButton.count()) > 0;
    if (hasSendButton) await sendButton.click({ timeout: 5_000 }).catch(() => undefined);
    else await page.keyboard.press("Enter");

    // Verify that generation actually started; retry once if the UI ignored us.
    if (!(await waitForGenerationStart(page, baselineCount))) {
      if (hasSendButton) await sendButton.click({ timeout: 5_000 }).catch(() => undefined);
      else {
        await editor.click();
        await page.keyboard.press("Enter");
      }
    }

    return waitForStableReply(page, {
      replySelectors: REPLY_SELECTORS,
      stopSelectors: STOP_SELECTORS,
      timeoutMs: CHAT_TIMEOUT_MS,
      stableMs: STABLE_MS,
      baselineCount,
    });
  });
}

export const geminiProvider: ChatProvider = { id: "gemini", label: "Gemini (web)", ask };
