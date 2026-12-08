import type { ChatProvider, ProviderId } from "../types.js";
import { chatgptProvider } from "./chatgpt.js";
import { geminiProvider } from "./gemini.js";

const providers: Record<ProviderId, ChatProvider> = {
  gemini: geminiProvider,
  chatgpt: chatgptProvider,
};

export function getProvider(id: ProviderId): ChatProvider {
  return providers[id];
}

export function isProviderId(value: string): value is ProviderId {
  return value === "gemini" || value === "chatgpt";
}

export const providerList: ChatProvider[] = Object.values(providers);
