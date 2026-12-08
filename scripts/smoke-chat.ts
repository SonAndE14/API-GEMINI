import { closeAll } from "../src/browser.js";
import { createApp } from "../src/server.js";

// Full end-to-end test: real HTTP API -> browser session -> web UI.
const app = createApp();
const server = app.listen(0, "127.0.0.1", async () => {
  try {
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("No port");
    const base = `http://127.0.0.1:${address.port}`;

    const plain = await fetch(base + "/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "gemini-web",
        messages: [{ role: "user", content: "Responde solo con: prueba-gemini-ok" }],
      }),
    });
    console.log("NON-STREAM", plain.status, (await plain.text()).slice(0, 500));

    const streamed = await fetch(base + "/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "chatgpt-web",
        stream: true,
        messages: [{ role: "user", content: "Responde solo con: prueba-chatgpt-ok" }],
      }),
    });
    const body = await streamed.text();
    console.log("STREAM", streamed.status, "has [DONE]:", body.includes("[DONE]"));
    console.log(body.split("\n").filter((line) => line.startsWith("data: {")).slice(-3).join("\n"));
  } finally {
    server.close();
    await closeAll();
    process.exit(0);
  }
});
