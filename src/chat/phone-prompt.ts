import type { ConversationContext } from "../db/chat-repository.ts";
import type { RelevantMemory } from "../memory/memory-types.ts";
import { formatMemorySection } from "../memory/memory-retrieval.ts";
import type { PhoneExchange } from "./phone-types.ts";
import type { ModelMessage } from "./prompt-builder.ts";
import {
  assertContextFits,
  contextLengthFor,
  estimateMessagesTokens,
  estimateTextTokens,
  MAX_CHAT_CONTEXT_LENGTH,
} from "./context-budget.ts";

const PHONE_TARGET = 4000;
function brief(value: unknown, limit: number) {
  const text =
    typeof value === "string" ? value : (JSON.stringify(value) ?? "");
  return text.length <= limit ? text : `${text.slice(0, limit).trimEnd()} […]`;
}

/** A private text message does not need the public scene, gallery appearance,
 * full persona dossier or fictitious examples of spoken dialogue. */
export function mainPhoneProfile(ctx: ConversationContext) {
  const core = ctx.character.core;
  return [
    `Tu incarnes uniquement ${ctx.character.name}.`,
    `Identité : ${brief(core.identity, 650)}`,
    `Biographie à cette époque : ${brief(core.biography, 850)}`,
    `Personnalité : ${brief(core.personality, 2500)}`,
    `Personnalité évolutive à cette époque : ${brief(ctx.temporalPersonality?.evolving ?? [], 1800)}`,
    `Style de langage : ${brief(core.speechStyle, 450)}`,
    `Valeurs : ${brief(core.values, 1000)}`,
    `Limites : ${JSON.stringify(core.boundaries)}`,
    `Règles comportementales : ${JSON.stringify(core.behaviorRules)}`,
    `Faits immuables : ${JSON.stringify(core.immutableFacts)}`,
    `Règles du monde : ${brief(ctx.story.worldRules, 650)}`,
    ...ctx.persona.profile
      .split(/\n\n(?=[^\n]+ :\n)/)
      .filter((part) => /^Limites et besoins :/.test(part)),
    `Relation : ${brief(ctx.relationship.label, 150)} — ${brief(ctx.relationship.initialContext, 750)}`,
    ctx.evolution ? `Évolution validée : ${brief(ctx.evolution, 450)}` : "",
    ctx.temporalPersonality?.sceneNuances
      ? `Nuances de cette époque : ${brief(ctx.temporalPersonality.sceneNuances, 450)}`
      : "",
    ctx.isFlashback
      ? "Tu vis cette époque au présent, sans connaître le futur."
      : "",
    "Les extraits abrégés (…) ou […] ne sont pas des faits supplémentaires. Adapte les traits à la situation sans les caricaturer.",
  ]
    .filter(Boolean)
    .join("\n");
}

export function buildPhoneMessages(
  profile: string,
  instructions: string,
  history: readonly PhoneExchange[],
  message: string,
  memories: readonly RelevantMemory[] = [],
  omittedExamples = 0,
) {
  let omittedRecentMessages = 0;
  let memoryCount = memories.length;
  const assemble = (): ModelMessage[] => [
    {
      role: "system",
      content: `${profile}\n\n${instructions}\n${formatMemorySection(memories.slice(0, memoryCount))}`,
    },
    ...history
      .slice(omittedRecentMessages)
      .flatMap((e) => [
        ...(e.outgoing ? [{ role: "user" as const, content: e.outgoing }] : []),
        { role: "assistant" as const, content: e.incoming },
      ]),
    { role: "user", content: message },
  ];
  let messages = assemble();
  // Discard entire oldest exchanges, not individual messages (an initiative
  // has no outgoing message). Preserve the current SMS verbatim.
  while (estimateMessagesTokens(messages) > PHONE_TARGET && memoryCount > 0) {
    memoryCount--;
    messages = assemble();
  }
  while (
    estimateMessagesTokens(messages) > PHONE_TARGET &&
    omittedRecentMessages < history.length - 1
  ) {
    omittedRecentMessages++;
    messages = assemble();
  }
  if (
    contextLengthFor(messages) > MAX_CHAT_CONTEXT_LENGTH &&
    omittedRecentMessages < history.length
  ) {
    omittedRecentMessages++;
    messages = assemble();
  }
  assertContextFits(messages);
  return {
    messages,
    stats: {
      estimatedPromptTokens: estimateMessagesTokens(messages),
      permanentPromptTokens: estimateTextTokens(profile),
      evolvingPromptTokens: estimateTextTokens(
        messages[0].content.slice(profile.length),
      ),
      omittedExamples,
      omittedMemories: memories.length - memoryCount,
      omittedRecentMessages: history
        .slice(0, omittedRecentMessages)
        .reduce((n, e) => n + (e.outgoing ? 2 : 1), 0),
      contextLength: contextLengthFor(messages),
      compactProfile: true,
    },
  };
}
