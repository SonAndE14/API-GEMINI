import readline from "node:readline/promises";
import { closeAll, getContext } from "./browser.js";
import { isProviderId } from "./providers/index.js";
import type { ProviderId } from "./types.js";

const LOGIN_URLS: Record<ProviderId, string> = {
  gemini: "https://gemini.google.com/app",
  chatgpt: "https://chatgpt.com/",
};

export async function login(providerArg?: string): Promise<void> {
  if (!providerArg || !isProviderId(providerArg)) {
    throw new Error('Usage: npm run login -- <gemini|chatgpt>');
  }
  const provider = providerArg;

  // Always visible: the user logs in by hand, like scanning the WhatsApp QR once.
  const context = await getContext(provider, { headed: true, visible: true });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(LOGIN_URLS[provider], { waitUntil: "domcontentloaded" });

  console.log(`\nA browser window opened at ${LOGIN_URLS[provider]}`);
  console.log("Log in with your account and wait until the chat UI is fully loaded.\n");

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  await rl.question("Press Enter here when you are done... ");
  rl.close();

  await closeAll();
  console.log(`Session saved in profiles/${provider}/ (treat it like a password).`);
}
