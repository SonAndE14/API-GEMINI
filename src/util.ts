import type { ChatTurn } from "./types.js";

/**
 * The web UIs have no API: each request starts a fresh chat and the whole
 * conversation is flattened into one prompt so context is not lost.
 */
export function flattenTurns(turns: ChatTurn[]): string {
  const cleaned = turns.filter((turn) => turn.content.trim().length > 0);
  if (cleaned.length === 0) return "";
  if (cleaned.length === 1 && cleaned[0].role === "user") return cleaned[0].content;

  const lines = cleaned.map((turn) => {
    const tag = turn.role === "assistant" ? "Assistant" : turn.role === "system" ? "System" : "User";
    return `${tag}:\n${turn.content}`;
  });

  return [
    "Continue the following conversation. Reply only with the assistant's next message.",
    "",
    lines.join("\n\n"),
    "",
    "Assistant:",
  ].join("\n");
}

export function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

export function splitForStreaming(text: string, size = 24): string[] {
  const chunks: string[] = [];
  for (let i = 0; i < text.length; i += size) chunks.push(text.slice(i, i + size));
  return chunks;
}
