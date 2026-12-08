import { getContext, closeAll } from "../src/browser.js";
import type { ProviderId } from "../src/types.js";

const provider = (process.argv[2] ?? "chatgpt") as ProviderId;
const url = provider === "gemini" ? "https://gemini.google.com/app" : "https://chatgpt.com/";

const context = await getContext(provider);
const page = context.pages()[0] ?? (await context.newPage());
await page.goto(url, { waitUntil: "domcontentloaded", timeout: 90000 });
await page.waitForTimeout(6000);

console.log("URL:", page.url());
console.log("TITLE:", await page.title());
const text = await page.locator("body").innerText().catch(() => "");
console.log("BODY TEXT (first 2500 chars):");
console.log(text.slice(0, 2500));

const probes: Record<string, string> = {
  "login-button": '[data-testid="login-button"]',
  "prompt-textarea": "#prompt-textarea",
  proseMirror: "div.ProseMirror",
  "any contenteditable": '[contenteditable="true"]',
  textarea: "textarea",
  cloudflare: "#challenge-form, #cf-challenge-running, .cf-turnstile",
};
for (const [name, selector] of Object.entries(probes)) {
  console.log(`PROBE ${name}: ${await page.locator(selector).count()}`);
}
await closeAll();
