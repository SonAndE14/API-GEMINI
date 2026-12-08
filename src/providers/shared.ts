import type { Locator, Page } from "playwright";

export async function firstVisible(page: Page, selectors: string[], timeoutMs: number): Promise<Locator> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    for (const selector of selectors) {
      const locator = page.locator(selector).first();
      const count = await locator.count();
      if (count > 0 && (await locator.isVisible().catch(() => false))) return locator;
    }
    await page.waitForTimeout(250);
  }
  throw new Error(`None of these elements appeared within ${timeoutMs} ms: ${selectors.join(" | ")}`);
}

export async function assertNoCloudflare(page: Page): Promise<void> {
  const title = await page.title().catch(() => "");
  const challenge =
    (await page.locator("#challenge-form, #cf-challenge-running, .cf-turnstile").count().catch(() => 0)) > 0;
  if (challenge || /just a moment|attention required|verify you are human/i.test(title)) {
    throw new Error(
      "The site is showing a Cloudflare/bot check. Run the server with HEADLESS=0 (visible browser) " +
        "and/or BROWSER_CHANNEL=chrome, and complete the check once in the window.",
    );
  }
}

interface LastReply {
  text: string;
  count: number;
}

async function lastReplyInfo(page: Page, selectors: string[]): Promise<LastReply> {
  for (const selector of selectors) {
    const locator = page.locator(selector);
    const count = await locator.count();
    if (count > 0) {
      const text = (await locator.nth(count - 1).innerText()).trim();
      return { text, count };
    }
  }
  return { text: "", count: 0 };
}

export async function countReplies(page: Page, selectors: string[]): Promise<number> {
  return (await lastReplyInfo(page, selectors)).count;
}

export interface WaitForReplyOptions {
  replySelectors: string[];
  stopSelectors: string[];
  timeoutMs: number;
  stableMs: number;
  /** Replies already on screen before sending; older ones are ignored. */
  baselineCount: number;
  /** Text to ignore (the user's own message when the UI has no role attributes). */
  ignoreText?: string;
}

/**
 * The web UIs stream text into the DOM. We consider an answer finished when
 * the text stopped changing for stableMs and the "stop generating" control is gone.
 */
export async function waitForStableReply(page: Page, options: WaitForReplyOptions): Promise<string> {
  const deadline = Date.now() + options.timeoutMs;
  let lastText = "";
  let stableSince = Date.now();

  const hardStableMs = Math.max(options.stableMs * 4, 15_000);

  while (Date.now() < deadline) {
    const reply = await lastReplyInfo(page, options.replySelectors);
    const ignored = options.ignoreText?.trim();
    const text = reply.count > options.baselineCount && reply.text !== ignored ? reply.text : "";

    if (text && text !== lastText) {
      lastText = text;
      stableSince = Date.now();
    } else if (text && Date.now() - stableSince >= options.stableMs) {
      let generating = false;
      for (const selector of options.stopSelectors) {
        if ((await page.locator(selector).count()) > 0) {
          generating = true;
          break;
        }
      }
      // Accept when generation is over, or when the text has been frozen for a long time anyway.
      if (!generating || Date.now() - stableSince >= hardStableMs) return text;
    }
    await page.waitForTimeout(350);
  }
  throw new Error(`Timed out after ${options.timeoutMs} ms waiting for the answer.`);
}
