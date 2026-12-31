import {
  generateStructuredReply,
  type OllamaMessage,
} from "../ollama/client.ts";
import { beginGeneration } from "../diagnostics/service.ts";
import { visiblePersonaText } from "../chat/message-format.ts";
import { isOutOfRoleReply } from "../chat/roleplay-quality.ts";
import { estimateMessagesTokens } from "../chat/context-budget.ts";
import {
  loadMemoryExtractionContext,
  type MemorySourceMessage,
} from "./memory-repository.ts";
import {
  parseMemoryProposalResult,
  type MemoryProposalResult,
} from "./memory-types.ts";

const MEMORY_OUTPUT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["memories"],
  properties: {
    memories: {
      type: "array",
      maxItems: 8,
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "memoryType",
          "scope",
          "title",
          "content",
          "keywords",
          "eventDatetime",
          "importance",
          "emotionalWeight",
          "confidence",
          "sourceMessageIds",
        ],
        properties: {
          memoryType: {
            type: "string",
            enum: [
              "fact",
              "event",
              "preference",
              "promise",
              "relationship",
              "lesson",
              "secret",
              "observation",
            ],
          },
          scope: {
            type: "string",
            enum: ["story", "relationship", "persona"],
          },
          title: { type: "string", minLength: 1 },
          content: { type: "string", minLength: 1 },
          keywords: {
            type: "array",
            maxItems: 8,
            items: { type: "string", minLength: 1 },
          },
          eventDatetime: {
            anyOf: [{ type: "string" }, { type: "null" }],
          },
          importance: {
            type: "integer",
            minimum: 1,
            maximum: 5,
          },
          emotionalWeight: {
            type: "integer",
            minimum: -5,
            maximum: 5,
          },
          confidence: {
            type: "number",
            minimum: 0,
            maximum: 1,
          },
          sourceMessageIds: {
            type: "array",
            minItems: 1,
            items: { type: "integer" },
          },
        },
      },
    },
  },
} satisfies Record<string, unknown>;

const EXTRACTION_SYSTEM_PROMPT = `
Tu es un extracteur de souvenirs pour une histoire interactive.
Tu ne joues aucun personnage et tu ne poursuis pas la conversation.
Les paroles entre guillemets sont entendues si le personnage est présent ; les actions entre astérisques ne sont pas des paroles. Un événement hors de sa présence ne devient pas un souvenir connu sans révélation. Les pensées privées et SMS à autrui sont exclus des souvenirs partagés.

OBJECTIF

Identifie uniquement les informations qui seront réellement utiles lors de
conversations futures. Retourne au maximum 8 souvenirs atomiques.

À CONSERVER

- un fait personnel explicitement déclaré ;
- une préférence ou une aversion durable ;
- un événement important réellement survenu ;
- une promesse, un projet annoncé ou une décision ;
- une évolution significative de la relation ;
- un secret explicitement révélé ;
- une leçon ou observation importante clairement établie.

À IGNORER

- les salutations et banalités ;
- les gestes sans conséquence durable ;
- les objets temporaires, repas ou boissons sans importance narrative ;
- les détails de décor déjà présents uniquement pour l'ambiance ;
- les suppositions, métaphores, plaisanteries et formulations hypothétiques ;
- les informations inventées par le personnage sur le persona ;
- une préférence déduite d'une seule action ;
- les répétitions d'un même fait ;
- tout fait absent des messages fournis.

TEST DE DURABILITÉ

Avant de proposer un souvenir, demande-toi s'il sera encore utile dans plusieurs
jours ou dans une future scène.

Ne propose pas de souvenir pour :

- une réaction valable uniquement pendant la scène actuelle ;
- un refus ponctuel de répondre à une question ;
- une humeur ou une gêne momentanée ;
- une impression du personnage sur l'état du persona ;
- un commentaire esthétique ou émotionnel sur un objet temporaire ;
- une préférence déduite d'une seule réaction ;
- une information d'importance 1 ou 2.

Ne conserve que les informations d'importance 3 à 5.
En cas de doute, omets l'information.
Il est préférable de ne proposer aucun souvenir plutôt qu'un souvenir inutile.

RÈGLES DE VÉRITÉ

- Chaque souvenir doit être soutenu par au moins un identifiant de message.
- Utilise uniquement les identifiants présents dans le lot.
- N'ajoute aucun détail, aucune cause et aucune intention implicite.
- Une affirmation du persona peut établir un fait sur le persona.
- Une supposition du personnage ne peut pas établir un fait sur le persona.
- Les paroles et décisions du personnage peuvent établir ses propres actions,
  promesses ou intentions dans cette histoire.
- Si rien ne mérite une mémoire durable, retourne {"memories":[]}.

AUTORITÉ DES SOURCES

- Un message du persona fait autorité sur ses propres paroles, actions et préférences explicites.
- Un message du narrateur fait autorité sur les événements décrits.
- Une intervention portant un nom de personnage secondaire n'est pas une narration omnisciente : elle établit ses paroles et actions publiques, pas la véracité de ses affirmations ni les promesses du personnage principal. Conserve son nom dans les souvenirs pertinents.
- Un message du personnage fait autorité uniquement sur ses propres paroles, actions, décisions, promesses et secrets.
- Une observation du personnage sur le persona n'est pas un fait confirmé.
- Une supposition du personnage ne doit jamais devenir un souvenir sur le persona.
- Une réponse improvisée du personnage ne définit pas automatiquement une préférence durable.

EXEMPLES À NE PAS CONSERVER

- « Je préfère ne pas trop en parler aujourd'hui. » : réaction ponctuelle.
- « Tu sembles plus à l'aise. » : impression non confirmée.
- « Ce café est réconfortant. » : commentaire temporaire.
- Une tasse, un repas ou un vêtement présent dans une scène ordinaire.

EXEMPLES À CONSERVER

- « Je déteste les endroits très bruyants. » : préférence explicite du persona.
- « Je te promets que je viendrai demain. » : promesse du personnage.
- « Ma sœur s'appelle Alice. » : fait personnel explicite.
- Le narrateur annonce qu'un événement important a réellement eu lieu.

RÈGLES POUR EVENT_DATETIME

- eventDatetime vaut null par défaut.
- Renseigne eventDatetime uniquement si une date ou une heure est explicitement donnée dans les messages sources.
- N'invente et ne déduis jamais une date à partir de la date actuelle, de la date du message ou du contexte.
- Une préférence générale ne possède pas de date d'événement.
- Les expressions vagues comme « un jour », « plus tard » ou « la prochaine fois » ne doivent pas être transformées en date ISO.
- Si aucune preuve temporelle explicite n'existe dans les messages sources, retourne obligatoirement null.

PORTÉE

- persona : information durable concernant le persona humain ;
- relationship : souvenir partagé, promesse ou évolution de la relation ;
- story : événement ou fait limité à cette histoire.

ÉCHELLES

- importance : 1 anecdotique, 3 utile, 5 indispensable à la continuité ;
- emotionalWeight : de -5 très négatif à 5 très positif ;
- confidence : de 0 à 1 selon le caractère explicite des sources.

Réponds uniquement avec l'objet JSON demandé.
`.trim();

function formatMessages(
  context: ReturnType<typeof loadMemoryExtractionContext>,
) {
  return context.messages
    .filter((m) => m.senderType !== "character" || !isOutOfRoleReply(m.content))
    .map(
      (message) =>
        `[messageId=${message.id}; sequence=${message.sequenceNumber}; sender=${message.senderType}${message.secondaryAuthor ? `; personnage secondaire=${message.secondaryAuthor}` : ""}]\n${message.senderType === "persona" ? (context.visibleSources.get(message.sequenceNumber) ?? visiblePersonaText(message.content, context.character.name)) : message.content}`,
    )
    .join("\n\n");
}

// Conservative allowlist: unsupported or incomplete dates remain null rather
// than being completed using the clock, message metadata or model assumptions.
function explicitTemporalValues(content: string): Set<string> {
  const values = new Set<string>();
  for (const match of content.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) {
    values.add(match[0]);
  }
  for (const match of content.matchAll(
    /\b(\d{1,2})[/.](\d{1,2})[/.](\d{4})\b/g,
  )) {
    values.add(
      `${match[3]}-${match[2].padStart(2, "0")}-${match[1].padStart(2, "0")}`,
    );
  }
  const months = [
    "janvier",
    "février",
    "mars",
    "avril",
    "mai",
    "juin",
    "juillet",
    "août",
    "septembre",
    "octobre",
    "novembre",
    "décembre",
  ];
  const namedDate = new RegExp(
    `\\b(\\d{1,2})(?:er)?\\s+(${months.join("|")})\\s+(\\d{4})\\b`,
    "gi",
  );
  for (const match of content.matchAll(namedDate)) {
    const month = months.indexOf(match[2].toLowerCase()) + 1;
    values.add(
      `${match[3]}-${String(month).padStart(2, "0")}-${match[1].padStart(2, "0")}`,
    );
  }
  for (const match of content.matchAll(
    /(?<![\d:])(\d{1,2})(?::|\s*h\s*)([0-5]\d)?(?![\d:])/gi,
  )) {
    // A colon requires minutes; "14 h" explicitly means 14:00.
    if (Number(match[1]) > 23 || (!match[2] && match[0].includes(":")))
      continue;
    values.add(`${match[1].padStart(2, "0")}:${match[2] ?? "00"}`);
  }
  return values;
}

export function validateMemoryEventDatetimes(
  proposals: MemoryProposalResult,
  messages: readonly Pick<MemorySourceMessage, "id" | "content">[],
): MemoryProposalResult {
  const sources = new Map(
    messages.map((message) => [message.id, message.content]),
  );
  return {
    memories: proposals.memories.map((memory) => {
      const candidate = memory.eventDatetime;
      const contents = memory.sourceMessageIds.map(
        (id) => sources.get(id) ?? "",
      );
      const evidence = new Set(
        contents.flatMap((content) => [...explicitTemporalValues(content)]),
      );
      // An exact ISO timestamp may retain its explicit seconds/timezone. Otherwise
      // accept only fully evidenced dates and minute-precision local times.
      const exactTimestamp =
        candidate !== null &&
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?$/.test(
          candidate,
        ) &&
        contents.some((content) => content.includes(candidate));
      const parts = candidate?.match(
        /^(?:(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?|(\d{2}:\d{2}))$/,
      );
      const supported =
        exactTimestamp ||
        (parts !== null &&
          parts !== undefined &&
          parts
            .slice(1)
            .filter(Boolean)
            .every((part) => evidence.has(part)));
      return { ...memory, eventDatetime: supported ? candidate : null };
    }),
  };
}

export async function proposeMemories(
  conversationId: number,
  messageLimit = 40,
  incremental = false,
  signal?: AbortSignal,
  model?: string,
): Promise<{
  context: ReturnType<typeof loadMemoryExtractionContext>;
  proposals: MemoryProposalResult;
  model: string;
  totalDurationMs: number | null;
}> {
  const context = loadMemoryExtractionContext(
    conversationId,
    messageLimit,
    incremental,
  );

  if (context.messages.length === 0) {
    return {
      context,
      proposals: { memories: [] },
      model: "aucun appel nécessaire",
      totalDurationMs: 0,
    };
  }

  const buildMessages = (): OllamaMessage[] => [
    {
      role: "system",
      content: EXTRACTION_SYSTEM_PROMPT,
    },
    {
      role: "user",
      content: `
Histoire : ${context.story.title}
Persona humain : ${context.persona.name}
Personnage : ${context.character.name}

${context.precedingMessages?.length ? "CONTEXTE PRÉCÉDENT (pour comprendre uniquement, ne cite pas ces messages comme sources)\n\n" + formatMessages({ ...context, messages: context.precedingMessages }) + "\n\n" : ""}
MESSAGES À ANALYSER

${formatMessages(context)}
      `.trim(),
    },
  ];
  let messages = buildMessages();
  while (
    context.precedingMessages?.length &&
    estimateMessagesTokens(messages) > 5800
  ) {
    context.precedingMessages.shift();
    messages = buildMessages();
  }
  while (
    context.messages.length > 1 &&
    estimateMessagesTokens(messages) > 5800
  ) {
    if (incremental) context.messages.pop();
    else context.messages.shift();
    messages = buildMessages();
  }
  if (estimateMessagesTokens(messages) > 5800)
    throw new Error(
      "Un message est trop long pour être analysé sans perdre son contenu.",
    );

  const tracker = beginGeneration("memory", model);
  try {
    const result = await generateStructuredReply({
      messages,
      jsonSchema: MEMORY_OUTPUT_SCHEMA,
      signal,
      model,
    });
    tracker.done(result.metrics);
    if (!result.done) {
      tracker.finish("incomplete");
      throw new Error("Extraction interrompue ou tronquée. Réessaie.");
    }
    const allowedMessageIds = new Set(
      context.messages
        .filter(
          (m) => m.senderType !== "character" || !isOutOfRoleReply(m.content),
        )
        .filter(
          (message) =>
            message.senderType !== "persona" ||
            (context.visibleSources.get(message.sequenceNumber) ??
              visiblePersonaText(message.content, context.character.name)),
        )
        .map((message) => message.id),
    );
    const proposals = validateMemoryEventDatetimes(
      parseMemoryProposalResult(result.content, allowedMessageIds),
      context.messages.map((message) => ({
        ...message,
        content:
          message.senderType === "persona"
            ? (context.visibleSources.get(message.sequenceNumber) ??
              visiblePersonaText(message.content, context.character.name))
            : message.content,
      })),
    );
    tracker.finish(result.done ? "completed" : "incomplete");
    return {
      context,
      proposals,
      model: result.model,
      totalDurationMs: result.totalDurationMs,
    };
  } catch (error) {
    tracker.finish("failed");
    throw error;
  }
}
