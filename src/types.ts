export type ProviderId = "gemini" | "chatgpt";

export interface ChatTurn {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatProvider {
  id: ProviderId;
  label: string;
  ask(turns: ChatTurn[]): Promise<string>;
}
