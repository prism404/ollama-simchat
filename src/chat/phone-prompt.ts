import type { ConversationContext } from "../db/chat-repository.ts";
import type { RelevantMemory } from "../memory/memory-types.ts";
import { formatMemorySection } from "../memory/memory-retrieval.ts";
import type { PhoneExchange } from "./phone-types.ts";
import type { ModelMessage } from "./prompt-builder.ts";
import { projectHistory } from "./spatial-context.ts";
import { sharedSceneText } from "./message-format.ts";
import { isOutOfRoleReply } from "./roleplay-quality.ts";
import {
  assertContextFits,
  contextLengthFor,
  estimateMessagesTokens,
  estimateTextTokens,
  MAX_CHAT_CONTEXT_LENGTH,
} from "./context-budget.ts";

const PHONE_TARGET = 4000;
export function brief(value: unknown, limit: number) {
  const text =
    typeof value === "string" ? value : (JSON.stringify(value) ?? "");
  return text.length <= limit ? text : `${text.slice(0, limit).trimEnd()} […]`;
}

/** A private text message does not need the public scene, gallery appearance,
 * full persona dossier or fictitious examples of spoken dialogue. */
export function sharedCharacterPrefix(ctx: ConversationContext) {
  const core = ctx.character.core;
  return [
    `Tu incarnes uniquement ${ctx.character.name}. Tu échanges avec ${ctx.persona.name}. Tu ne dois jamais parler à sa place, ni décider de ses actions, de ses pensées ou de ses émotions.`,
    `Identité : ${brief(core.identity, 650)}`,
    `Biographie à cette époque : ${brief(core.biography, 850)}`,
    `Personnalité : ${brief(core.personality, 4500)}`,
    `Style de langage : ${brief(core.speechStyle, 450)}`,
    `Valeurs : ${brief(core.values, 1000)}`,
    `Limites : ${JSON.stringify(core.boundaries)}`,
    `Règles comportementales : ${JSON.stringify(core.behaviorRules)}`,
    `Faits immuables : ${JSON.stringify(core.immutableFacts)}`,
    `Règles du monde : ${brief(ctx.story.worldRules, 650)}`,
    ...ctx.persona.profile
      .split(/\n\n(?=[^\n]+ :\n)/)
      .filter((part) => /^Limites et besoins :/.test(part)),
    ctx.isFlashback
      ? "Tu vis cette époque au présent, sans connaître le futur."
      : "",
    "Les extraits abrégés (…) ou […] ne sont pas des faits supplémentaires. Adapte les traits à la situation sans les caricaturer. N'invente aucun souvenir, fait passé ou familiarité ; distingue intention, action en cours et événement réalisé. Respecte les limites, le consentement et l’autonomie de chacun. Pour toute intimité, les personnages concernés doivent être clairement adultes. Une relation passée ne présume pas un accord présent.",
  ]
    .filter(Boolean)
    .join("\n");
}

export function mainPhoneProfile(ctx: ConversationContext) {
  return sharedCharacterPrefix(ctx);
}

export function mainPhoneContinuity(ctx: ConversationContext) {
  const history = projectHistory(
    ctx.recentMessages,
    ctx.character.name,
    ctx.persona.name,
    ctx.spatialSeed,
  );
  const observed = ctx.recentMessages
    .filter((m) => m.sender_type === "persona" || m.sender_type === "character")
    .filter(
      (m) => m.sender_type !== "character" || !isOutOfRoleReply(m.content),
    )
    .map((m) => ({
      sender: m.sender_type,
      text: sharedSceneText(history.visible.get(m.sequence_number) ?? ""),
    }))
    .filter((m) => m.text)
    .slice(-3)
    .map(
      (m) =>
        `${m.sender === "persona" ? "Persona" : "Toi"} : ${brief(m.text, 180)}`,
    )
    .join("\n");
  return [
    `Personnalité évolutive à cette époque : ${brief(ctx.temporalPersonality?.evolving ?? [], 1800)}`,
    `Relation : ${brief(ctx.relationship.label, 750)} — ${brief(ctx.relationship.initialContext, 750)}`,
    ctx.evolution ? `Évolution validée : ${brief(ctx.evolution, 450)}` : "",
    ctx.temporalPersonality?.sceneNuances
      ? `Nuances de cette époque : ${brief(ctx.temporalPersonality.sceneNuances, 450)}`
      : "",
    history.state === "apart"
      ? "Présence : vous êtes séparés ; tu ne vois pas le persona."
      : history.state === "together"
        ? "Dernière présence établie : ensemble."
        : "Présence actuelle non confirmée.",
    observed
      ? `Derniers échanges narratifs connus (passés, pas des SMS ni une preuve de présence actuelle) :\n${observed}`
      : "",
    ...ctx.autonomy.threads
      .slice(0, 2)
      .map(
        (t) =>
          `Engagement ouvert : ${brief(t.title, 100)}${t.due ? ` ; échéance ${t.due}` : ""}. Pas encore réalisé.`,
      ),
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
      content: `${profile}\n\n${instructions}\n${
        history.length
          ? `Repères temporels des derniers SMS : ${history
              .slice(-3)
              .map((e) => e.narrativeTime || "heure non établie")
              .join(
                " ; ",
              )}. Une promesse de rejoindre quelqu'un n'est pas une arrivée. À heure inchangée, reste en préparation ou en trajet ; ne déclare pas une arrivée non établie.`
          : ""
      }\n${formatMemorySection(memories.slice(0, memoryCount))}`,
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
