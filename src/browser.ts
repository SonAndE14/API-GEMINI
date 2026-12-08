import fs from "node:fs";
import path from "node:path";
import { chromium, type BrowserContext, type Page } from "playwright";
import { BROWSER_CHANNEL, HEADED_VISIBLE, PROFILE_DIR, isHeaded } from "./config.js";
import type { ProviderId } from "./types.js";

const contexts = new Map<ProviderId, BrowserContext>();
const pages = new Map<ProviderId, Page>();
const queues = new Map<ProviderId, Promise<unknown>>();

/**
 * One persistent browser profile per provider, stored in profiles/<provider>/.
 * Cookies and localStorage survive between runs, exactly like the WhatsApp Web
 * session that is paired once with a QR code.
 */
export async function getContext(
  provider: ProviderId,
  options: { headed?: boolean; visible?: boolean } = {},
): Promise<BrowserContext> {
  const cached = contexts.get(provider);
  if (cached) return cached;

  const userDataDir = path.join(PROFILE_DIR, provider);
  fs.mkdirSync(userDataDir, { recursive: true });

  const headed = options.headed ?? isHeaded(provider);
  const visible = options.visible ?? HEADED_VISIBLE;
  const baseOptions = {
    headless: !headed,
    viewport: { width: 1440, height: 960 },
    locale: "en-US",
    ignoreDefaultArgs: ["--enable-automation"],
    args: [
      "--disable-blink-features=AutomationControlled",
      ...(headed && !visible ? ["--window-position=-2400,-2400"] : []),
    ],
  };

  let context: BrowserContext;
  try {
    context = await chromium.launchPersistentContext(userDataDir, {
      ...baseOptions,
      ...(BROWSER_CHANNEL ? { channel: BROWSER_CHANNEL } : {}),
    });
  } catch (error) {
    if (!BROWSER_CHANNEL) throw error;
    console.warn(`Could not launch browser channel "${BROWSER_CHANNEL}", falling back to bundled Chromium.`);
    context = await chromium.launchPersistentContext(userDataDir, baseOptions);
  }

  contexts.set(provider, context);
  return context;
}

/** Serializes work per provider: one browser chat at a time. */
export function enqueue<T>(provider: ProviderId, task: () => Promise<T>): Promise<T> {
  const previous = queues.get(provider) ?? Promise.resolve();
  const next = previous.then(task, task);
  queues.set(provider, next.catch(() => undefined));
  return next;
}

export async function withProviderPage<T>(
  provider: ProviderId,
  fn: (page: Page) => Promise<T>,
): Promise<T> {
  return enqueue(provider, async () => {
    const context = await getContext(provider);
    let page = pages.get(provider);
    if (!page || page.isClosed()) {
      page = context.pages()[0] ?? (await context.newPage());
      pages.set(provider, page);
    }
    return fn(page);
  });
}

export async function closeAll(): Promise<void> {
  for (const context of contexts.values()) {
    await context.close().catch(() => undefined);
  }
  contexts.clear();
  pages.clear();
}
