import { randomUUID } from "node:crypto";
import express, { type NextFunction, type Request, type Response } from "express";
import { HOST, PORT } from "./config.js";
import { getProvider, providerList } from "./providers/index.js";
import type { ChatTurn, ProviderId } from "./types.js";
import { estimateTokens, splitForStreaming } from "./util.js";

class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const MODEL_ALIASES: Record<string, ProviderId> = {
  "gemini-web": "gemini",
  gemini: "gemini",
  "chatgpt-web": "chatgpt",
  chatgpt: "chatgpt",
};

function resolveModel(model: unknown): ProviderId {
  if (typeof model === "string" && MODEL_ALIASES[model]) return MODEL_ALIASES[model];
  throw new HttpError(400, `Unknown model "${String(model)}". Available: gemini-web, chatgpt-web`);
}

function parseMessages(body: any): ChatTurn[] {
  if (!Array.isArray(body?.messages)) throw new HttpError(400, "messages must be an array");
  return body.messages
    .map((message: any): ChatTurn => {
      const role: ChatTurn["role"] =
        message?.role === "system" || message?.role === "assistant" ? message.role : "user";
      let content = "";
      if (typeof message?.content === "string") content = message.content;
      else if (Array.isArray(message?.content)) {
        content = message.content
          .map((part: any) => (typeof part?.text === "string" ? part.text : ""))
          .join("");
      }
      return { role, content };
    })
    .filter((turn: ChatTurn) => turn.content.trim().length > 0);
}

function completionPayload(id: string, model: string, text: string, promptText: string) {
  return {
    id,
    object: "chat.completion",
    created: Math.floor(Date.now() / 1000),
    model,
    choices: [{ index: 0, message: { role: "assistant", content: text }, finish_reason: "stop" }],
    usage: {
      prompt_tokens: estimateTokens(promptText),
      completion_tokens: estimateTokens(text),
      total_tokens: estimateTokens(promptText) + estimateTokens(text),
    },
  };
}

function streamPayload(id: string, model: string, delta: Record<string, unknown>, finishReason: string | null = null) {
  return {
    id,
    object: "chat.completion.chunk",
    created: Math.floor(Date.now() / 1000),
    model,
    choices: [{ index: 0, delta, finish_reason: finishReason }],
  };
}

export function createApp() {
  const app = express();
  app.use(express.json({ limit: "16mb" }));
  app.use((_req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    next();
  });

  app.get("/", (_req, res) => {
    res.json({
      name: "web-llm-bridge",
      docs: "OpenAI-compatible endpoint at /v1. Models: gemini-web, chatgpt-web.",
      endpoints: ["/health", "/v1/models", "/v1/chat/completions"],
    });
  });

  app.get("/health", (_req, res) => {
    res.json({ ok: true, providers: providerList.map((provider) => provider.id) });
  });

  app.get("/v1/models", (_req, res) => {
    res.json({
      object: "list",
      data: providerList.map((provider) => ({
        id: `${provider.id}-web`,
        object: "model",
        created: 0,
        owned_by: "web-llm-bridge",
      })),
    });
  });

  app.post("/v1/chat/completions", async (req: Request, res: Response, next: NextFunction) => {
    try {
      const providerId = resolveModel(req.body?.model);
      const turns = parseMessages(req.body);
      const provider = getProvider(providerId);
      const id = `chatcmpl-${randomUUID()}`;
      const model = String(req.body?.model);
      const promptText = turns.map((turn) => turn.content).join("\n");

      if (!req.body?.stream) {
        const text = await provider.ask(turns);
        res.json(completionPayload(id, model, text, promptText));
        return;
      }

      res.status(200);
      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.flushHeaders();

      const keepAlive = setInterval(() => res.write(": keep-alive\n\n"), 10_000);
      try {
        const text = await provider.ask(turns);
        res.write(`data: ${JSON.stringify(streamPayload(id, model, { role: "assistant" }))}\n\n`);
        for (const chunk of splitForStreaming(text)) {
          res.write(`data: ${JSON.stringify(streamPayload(id, model, { content: chunk }))}\n\n`);
        }
        res.write(`data: ${JSON.stringify(streamPayload(id, model, {}, "stop"))}\n\n`);
        res.write("data: [DONE]\n\n");
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        res.write(`data: ${JSON.stringify({ error: { message, type: "provider_error" } })}\n\n`);
        res.write("data: [DONE]\n\n");
      } finally {
        clearInterval(keepAlive);
        res.end();
      }
    } catch (error) {
      next(error);
    }
  });

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status = error instanceof HttpError ? error.status : 500;
    const message = error instanceof Error ? error.message : String(error);
    if (!res.headersSent) res.status(status).json({ error: { message, type: status === 400 ? "invalid_request_error" : "server_error" } });
    else res.end();
  });

  return app;
}

export function startServer(): void {
  const app = createApp();
  app.listen(PORT, HOST, () => {
    console.log(`web-llm-bridge listening on http://${HOST}:${PORT}`);
    console.log(`OpenAI-compatible base URL: http://${HOST}:${PORT}/v1`);
  });
}
