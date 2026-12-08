import { createApp } from "../src/server.js";

// Starts the API on a random port, checks the routes that do not need a browser session.
const app = createApp();
const server = app.listen(0, "127.0.0.1", async () => {
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No port");
  const base = `http://127.0.0.1:${address.port}`;

  for (const route of ["/health", "/v1/models"]) {
    const response = await fetch(base + route);
    console.log(route, response.status, await response.text());
  }

  const bad = await fetch(base + "/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: "nope", messages: [{ role: "user", content: "hi" }] }),
  });
  console.log("/v1/chat/completions (bad model)", bad.status, await bad.text());

  server.close();
});
