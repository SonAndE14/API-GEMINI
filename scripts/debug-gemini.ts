import { getContext, closeAll } from "../src/browser.js";

const context = await getContext("gemini");
const page = context.pages()[0] ?? (await context.newPage());
await page.goto("https://gemini.google.com/app", { waitUntil: "domcontentloaded", timeout: 90000 });
await page.waitForTimeout(4000);
console.log("URL:", page.url());
console.log("TITLE:", await page.title());

const editor = page.locator('rich-textarea [contenteditable="true"], div.ql-editor[contenteditable="true"], [contenteditable="true"][role="textbox"]').first();
console.log("EDITOR count:", await editor.count());
if ((await editor.count()) === 0) {
  console.log("BODY:", (await page.locator("body").innerText()).slice(0, 1500));
  await closeAll();
  process.exit(0);
}

const replySel = "model-response";
const before = await page.locator(replySel).count();
console.log("REPLIES BEFORE:", before);

await editor.click();
await page.keyboard.insertText("Responde solo: test-gemini-123");
await page.keyboard.press("Enter");

for (let i = 0; i < 12; i++) {
  await page.waitForTimeout(5000);
  const count = await page.locator(replySel).count();
  const last = count ? (await page.locator(replySel).last().innerText()).trim().slice(0, 120).replace(/\n/g, " | ") : "";
  const stop = await page.locator('button[aria-label*="Stop" i]').count();
  console.log(`t=${(i + 1) * 5}s replies=${count} stop=${stop} last="${last}"`);
  if (count > before && !stop && i > 1) break;
}
console.log("BODY TAIL:", (await page.locator("body").innerText()).slice(-1200));
await closeAll();
