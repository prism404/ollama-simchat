import { MemoryWorkflowError } from "../memory/memory-types.ts";
import type { ModelMessage } from "./prompt-builder.ts";

export const CHAT_CONTEXT_LENGTH = 8192;
export const MAX_CHAT_CONTEXT_LENGTH = 16384;
export const CHAT_RESPONSE_TOKENS = 140;
export const RECENT_MESSAGE_LIMIT = 12;
export const CONTEXT_TARGET = 6000;
export const CONTEXT_CEILING = CHAT_CONTEXT_LENGTH - CHAT_RESPONSE_TOKENS - 512;

// Model-independent heuristic, not a tokenizer. Count non-Latin characters
// conservatively and reserve room for the model's chat template.
export function estimateTextTokens(text: string): number {
  const nonLatin = text.match(/[^\u0000-\u024f\u2000-\u206f]/gu)?.length ?? 0;
  return Math.ceil((text.length - nonLatin) / 3) + nonLatin * 2;
}

export function estimateMessagesTokens(messages: readonly ModelMessage[]) {
  return (
    32 +
    messages.reduce(
      (total, message) => total + 12 + estimateTextTokens(message.content),
      0,
    )
  );
}

export function contextLengthFor(messages: readonly ModelMessage[]) {
  const required =
    estimateMessagesTokens(messages) + CHAT_RESPONSE_TOKENS + 512;
  return Math.max(CHAT_CONTEXT_LENGTH, Math.ceil(required / 4096) * 4096);
}

export function assertContextFits(messages: readonly ModelMessage[]) {
  if (contextLengthFor(messages) > MAX_CHAT_CONTEXT_LENGTH) {
    throw new MemoryWorkflowError(
      422,
      "Même la fenêtre étendue de 16 384 tokens ne suffit pas pour le contexte essentiel. Raccourcis exceptionnellement le dernier message ou les descriptions très longues. Ton message n’a pas été enregistré et aucune donnée n’a été supprimée.",
    );
  }
}
