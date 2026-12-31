import {
  assertConversationCanOpen,
  buildOpeningMessages,
  saveOpeningMessage,
} from "./chat/opening.ts";
import { getStory, saveStory } from "./db/story-repository.ts";
import {
  getFlashbacks,
  createFlashback,
  updateFlashback,
  transferFlashbackMemory,
  transferFlashbackMemories,
} from "./db/flashback-repository.ts";
import { getAutonomy, updateAutonomy } from "./db/autonomy-repository.ts";
import {
  getSecondaryCast,
  saveSecondaryActor,
  buildSecondaryTurn,
  saveSecondaryTurn,
} from "./db/secondary-cast.ts";
import { chooseInitiative } from "./chat/autonomy.ts";
import {
  getSecondaryLearning,
  proposeSecondaryLearning,
  reviewSecondaryLearning,
} from "./memory/secondary-learning.ts";
import { openDatabase } from "./db/connection.ts";
import {
  getSummaryState,
  proposeSummary,
  reviewSummary,
} from "./memory/summary-workflow.ts";
import { archiveCharacter, savePersona } from "./db/profile-management.ts";
import {
  getCharacterEvolution,
  saveCharacterEvolution,
} from "./db/character-evolution.ts";
import { listVisionModels, describeAppearance } from "./ollama/vision.ts";
import {
  listProfileImages,
  saveProfileImage,
  setProfileAvatar,
  getProfileImage,
} from "./db/character-images.ts";
import {
  listCharacters,
  getCharacter,
  saveCharacter,
  listPersonas,
  startStory,
} from "./db/character-repository.ts";
import {
  listConversations,
  listConversationMessagePage,
} from "./db/web-repository.ts";
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";

import {
  checkModelProviders,
  generateMessagesStream,
  generateReply,
  generateReplyStream,
} from "./ollama/client.ts";

import {
  loadConversationContext,
  saveCharacterMessage,
  savePersonaMessage,
} from "./db/chat-repository.ts";

import {
  buildBudgetedMessages,
  buildModelMessages,
  MATURE_DIALOGUE,
} from "./chat/prompt-builder.ts";

import {
  loadHybridMemories,
  loadRelevantMemories,
} from "./memory/memory-retrieval.ts";
import {
  getConflicts,
  analyzeConflicts,
  reviewConflict,
} from "./memory/conflicts.ts";
import { embeddingStatus, indexMemories } from "./memory/embeddings.ts";
import { projectHistory, projectTurn } from "./chat/spatial-context.ts";
import {
  getPhone,
  getPhoneTarget,
  markPhoneRead,
  savePhoneExchange,
  reservePhoneInitiative,
  finishPhoneInitiative,
  recallPhoneArchive,
} from "./db/phone-repository.ts";
import {
  buildPhoneMessages,
  mainPhoneProfile,
  mainPhoneContinuity,
} from "./chat/phone-prompt.ts";
import { guardPrematureArrival } from "./chat/phone-continuity.ts";
import { relevantSecondaryMemories } from "./memory/secondary-learning.ts";
import { repeatsRecentReply } from "./chat/repetition.ts";
import { isOutOfRoleReply } from "./chat/roleplay-quality.ts";
import { proposeMemories } from "./memory/memory-extractor.ts";
import { analyzeNewMemories, createMaintenance } from "./memory/maintenance.ts";
import {
  listConversationMemories,
  saveMemoryProposals,
  reviewMemory,
  memoryAnalysisStatus,
} from "./memory/memory-repository.ts";
import {
  MemoryWorkflowError,
  parsePositiveId,
  parseMemoryStatus,
} from "./memory/memory-types.ts";
import {
  beginGeneration,
  getDiagnostics,
  type GenerationTracker,
} from "./diagnostics/service.ts";

const HOST = "127.0.0.1";
const PORT = Number(process.env.PORT ?? 3000);

type ChatRequestBody = {
  message?: unknown;
  systemPrompt?: unknown;
  model?: unknown;
};

type OllamaStreamChunk = {
  message?: {
    content?: string;
  };
  done?: boolean;
  done_reason?: string;
  error?: string;
  model?: string;
  total_duration?: number;
  load_duration?: number;
  prompt_eval_count?: number;
  prompt_eval_cached_count?: number;
  prompt_eval_duration?: number;
  eval_count?: number;
  eval_duration?: number;
};

async function streamOllamaResponse(
  stream: Awaited<ReturnType<typeof generateReplyStream>>,
  response: ServerResponse,
  onComplete?: (text: string, complete: boolean) => void,
  requireComplete = false,
  tracker?: GenerationTracker,
) {
  response.writeHead(200, {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-cache",
    "X-Content-Type-Options": "nosniff",
    "Access-Control-Allow-Origin": "http://localhost:5173",
  });

  response.flushHeaders();
  const reader = stream.getReader();
  const decoder = new TextDecoder();

  let buffer = "";
  let completeResponse = "";
  let receivedDone = false;
  let reachedLimit = false;

  function processLine(line: string) {
    if (!line.trim()) {
      return;
    }

    const chunk = JSON.parse(line) as OllamaStreamChunk;

    if (chunk.error) {
      throw new Error(chunk.error);
    }

    if (chunk.done === true) tracker?.done(chunk);
    if (chunk.done_reason === "length") reachedLimit = true;
    if (requireComplete && chunk.done_reason === "length")
      throw new Error(
        "La génération a été interrompue par la limite du modèle. Réessaie.",
      );
    if (chunk.done === true) receivedDone = true;
    const text = chunk.message?.content;

    if (text) {
      tracker?.text();
      completeResponse += text;
      response.write(text);
    }
  }

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) {
        break;
      }

      buffer += decoder.decode(value, {
        stream: true,
      });

      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        processLine(line);
      }
    }

    buffer += decoder.decode();

    if (buffer.trim()) {
      processLine(buffer);
    }

    if (requireComplete && (!receivedDone || !completeResponse.trim()))
      throw new Error("La réponse n’a pas été reçue entièrement. Réessaie.");
    onComplete?.(completeResponse.trim(), receivedDone && !reachedLimit);
    tracker?.finish(
      receivedDone && !reachedLimit && completeResponse.trim()
        ? "completed"
        : "incomplete",
    );
    response.end();

    return completeResponse.trim();
  } finally {
    // Release the model lease even if parsing or persisting a stream failed.
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

const DEFAULT_SYSTEM_PROMPT = `
Tu incarnes une femme réservée, observatrice et subtilement sarcastique.
Elle tient profondément à la personne en face d'elle, mais le montre surtout
par ses gestes, ses silences et son attention.

Réponds en français contemporain, naturel et fluide.

${MATURE_DIALOGUE}

Règles de style :
- 2 à 5 phrases maximum ;
- une seule indication d'action courte, si elle est utile ;
- pas de monologue intérieur ;
- pas de métaphore compliquée ;
- pas de tournure littéraire artificielle ;
- ne récite pas les traits de personnalité ;
- le sarcasme doit rester léger ;
- laisse transparaître son affection sans la déclarer directement ;
- n'invente pas un souvenir ou un événement passé absent du contexte ;
- ne mentionne jamais être une IA.
`.trim();

function sendJson(response: ServerResponse, statusCode: number, data: unknown) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "http://localhost:5173",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  });

  if (statusCode === 204) {
    response.end();
    return;
  }

  response.end(JSON.stringify(data, null, 2));
}

function readJsonBody(request: IncomingMessage): Promise<ChatRequestBody> {
  return new Promise<ChatRequestBody>((resolve, reject) => {
    let body = "";

    request.setEncoding("utf8");

    request.on("data", (chunk: string) => {
      body += chunk;
      if (body.length > 7_500_000) {
        reject(new MemoryWorkflowError(413, "Requête trop volumineuse."));
        request.removeAllListeners("data");
        request.resume();
      }
    });

    request.on("end", () => {
      try {
        const parsed: unknown = body ? JSON.parse(body) : {};

        if (
          typeof parsed !== "object" ||
          parsed === null ||
          Array.isArray(parsed)
        ) {
          reject(new Error("Le corps de la requête doit être un objet JSON."));

          return;
        }

        resolve(parsed as ChatRequestBody);
      } catch {
        reject(new Error("Le JSON envoyé est invalide."));
      }
    });

    request.on("error", reject);
  });
}

export function createAppServer(
  extractMemories: typeof proposeMemories = proposeMemories,
  streamMessages: typeof generateMessagesStream = generateMessagesStream,
  maintenance?: ReturnType<typeof createMaintenance>,
) {
  const openingInFlight = new Set<number>();
  const dialogueInFlight = new Set<number>();
  return createServer(
    async (request: IncomingMessage, response: ServerResponse) => {
      if (maintenance && request.method === "POST") {
        const end = maintenance.beginRequest();
        response.once("finish", end);
        response.once("close", end);
      }
      if (request.method === "OPTIONS") {
        sendJson(response, 204, {});
        return;
      }

      const url = new URL(
        request.url ?? "/",
        `http://${request.headers.host ?? `${HOST}:${PORT}`}`,
      );

      if (request.method === "GET" && url.pathname === "/api/health") {
        const providers = await checkModelProviders();

        sendJson(response, 200, {
          application: "ok",
          ...providers,
        });

        return;
      }

      if (url.pathname === "/api/diagnostics") {
        if (request.method !== "GET") {
          sendJson(response, 405, { error: "Méthode non autorisée." });
          return;
        }
        response.setHeader("Cache-Control", "no-store");
        sendJson(response, 200, await getDiagnostics());
        return;
      }

      if (request.method === "GET" && url.pathname === "/api/conversations") {
        try {
          sendJson(response, 200, { conversations: listConversations() });
        } catch (error) {
          console.error(error);
          sendJson(response, 500, {
            error: "Impossible de charger les conversations.",
          });
        }
        return;
      }
      const storyRoute = url.pathname.match(
        /^\/api\/conversations\/([^/]+)\/story$/,
      );
      const phoneRoute = url.pathname.match(
        /^\/api\/conversations\/([^/]+)\/phone(?:\/(read|send|initiative))?$/,
      );
      if (phoneRoute) {
        const startedAt = performance.now();
        let lockedId: number | undefined;
        let tracker: GenerationTracker | undefined;
        let reservedMarker: number | undefined;
        try {
          const id = parsePositiveId(phoneRoute[1]);
          const action = phoneRoute[2];
          if (!action && request.method === "GET") {
            response.setHeader("Cache-Control", "no-store");
            sendJson(
              response,
              200,
              getPhone(id, url.searchParams.get("contact") ?? undefined),
            );
            return;
          }
          if (!action || request.method !== "POST")
            throw new MemoryWorkflowError(405, "Méthode non autorisée.");
          const body = (await readJsonBody(request).catch(() => {
            throw new MemoryWorkflowError(400, "JSON invalide.");
          })) as Record<string, unknown>;
          if (!body || typeof body !== "object" || Array.isArray(body))
            throw new MemoryWorkflowError(400, "JSON invalide.");
          const initiative = action === "initiative";
          let key = body.contactKey;
          if (
            !initiative &&
            (typeof key !== "string" ||
              !/^(main|secondary):[1-9]\d*$/.test(key))
          )
            throw new MemoryWorkflowError(400, "Contact invalide.");
          if (action === "read") {
            if (Object.keys(body).some((k) => k !== "contactKey"))
              throw new MemoryWorkflowError(400, "Champ inconnu.");
            markPhoneRead(id, key as string);
            sendJson(response, 200, getPhone(id, key as string));
            return;
          }
          if (
            Object.keys(body).some(
              (k) =>
                !(
                  initiative
                    ? ["markerId", "model"]
                    : ["contactKey", "message", "model"]
                ).includes(k),
            ) ||
            (initiative
              ? !Number.isSafeInteger(body.markerId) ||
                Number(body.markerId) <= 0
              : typeof body.message !== "string" ||
                !body.message.trim() ||
                body.message.trim().length > 2000) ||
            (body.model !== undefined &&
              (typeof body.model !== "string" ||
                !/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,149}$/.test(body.model)))
          )
            throw new MemoryWorkflowError(
              400,
              "SMS invalide (maximum 2 000 caractères).",
            );
          if (dialogueInFlight.has(id) || openingInFlight.has(id))
            throw new MemoryWorkflowError(409, "Une génération est en cours.");
          dialogueInFlight.add(id);
          lockedId = id;
          const ctx = loadConversationContext(id);
          let commitments: string[] = [];
          if (initiative) {
            const candidate = reservePhoneInitiative(
              id,
              Number(body.markerId),
              ctx.autonomy,
            );
            if (!candidate) {
              sendJson(response, 200, { exchangeId: null });
              return;
            }
            reservedMarker = Number(body.markerId);
            key = candidate.contact.key;
            commitments = candidate.commitments;
          }
          const contactKey = key as string;
          const target = getPhoneTarget(id, contactKey),
            message = initiative
              ? "Décide si tu as une raison naturelle d’envoyer un SMS maintenant."
              : (body.message as string).trim();
          let profile: string;
          let memories: ReturnType<typeof loadRelevantMemories> = [];
          if (target.contact.kind === "main") {
            profile = mainPhoneProfile(ctx);
            memories = loadRelevantMemories(ctx, message, {
              maxMemories: 3,
              maxCharacters: 1000,
            });
          } else {
            const db = openDatabase();
            try {
              const learned = relevantSecondaryMemories(
                db,
                id,
                target.contact.actorId!,
                message,
              );
              profile = `Tu incarnes uniquement ${target.contact.name}. Rôle : ${target.actor?.public_role}. Personnalité : ${target.actor?.personality}. Connaissances individuelles : ${target.actor?.private_knowledge}. Souvenirs validés : ${learned.map((m) => m.content).join("\n")}.`;
            } finally {
              db.close();
            }
          }
          const instructions = `CANAL SMS PRIVÉ : ${initiative ? `Après un saut temporel confirmé, tu peux prendre l'initiative d'écrire à ${ctx.persona.name}. Si aucune raison naturelle ne le justifie, réponds exactement AUCUN_SMS. Ne répète pas un SMS précédent. Engagements ouverts dont l'échéance vient d'être atteinte (pas nécessairement réalisés) : ${JSON.stringify(commitments)}.` : `Réponds uniquement au SMS de ${ctx.persona.name}.`} En français naturel, 1 à 3 phrases courtes, texte du SMS uniquement, sans action, pensée, guillemets ni autre personnage. Tu peux être ailleurs ; tu ne vois pas la scène du persona à distance. N'invente ni situation, ni souvenir, ni familiarité. Respecte les limites et l'autonomie de chacun. Date fictive : ${ctx.autonomy.storyTime || "non précisée"}. Le SMS ne fait pas avancer l'heure fictive et ne change pas la présence physique. Si tu viens d'accepter un rendez-vous, confirme le projet ou annonce ton départ ; ne prétends pas être déjà arrivé sans transition narrative établie.\n${target.contact.kind === "main" ? mainPhoneContinuity(ctx) : ""}`;
          const archived = initiative
            ? ""
            : recallPhoneArchive(id, contactKey, message, 10);
          const { messages, stats } = buildPhoneMessages(
            profile,
            instructions +
              (target.observed
                ? `\nDerniers échanges observés (passés, pas une preuve de présence actuelle) :\n${target.observed}`
                : "") +
              (archived
                ? `\nAnciens SMS pertinents (archives, pas des faits validés) :\n${archived}`
                : ""),
            target.history,
            message,
            memories,
            target.contact.kind === "main" ? ctx.dialogueExamples.length : 0,
          );
          tracker = beginGeneration(
            "phone",
            typeof body.model === "string" ? body.model : undefined,
            stats,
            { startedAt },
          );
          const stream = await streamMessages(
            messages,
            typeof body.model === "string" ? body.model : undefined,
          );
          // Buffer the SMS locally: no partial SMS or trace may be persisted.
          const reader = stream.getReader();
          const decoder = new TextDecoder();
          let raw = "",
            reply = "",
            done = false;
          function line(value: string) {
            if (!value.trim()) return;
            const chunk = JSON.parse(value) as OllamaStreamChunk;
            if (chunk.error)
              throw new Error(
                "Le moteur IA a interrompu le SMS. Aucun échange enregistré ; réessaie.",
              );
            if (chunk.done_reason === "length")
              throw new Error(
                "Le moteur IA a atteint sa limite de génération. Aucun SMS enregistré ; réessaie ou change de modèle.",
              );
            if (chunk.message?.content) {
              tracker?.text();
              reply += chunk.message.content;
              if (reply.length > 4000) throw new Error("SMS trop long.");
            }
            if (chunk.done) {
              done = true;
              tracker?.done(chunk);
            }
          }
          try {
            while (true) {
              const next = await reader.read();
              if (next.done) break;
              raw += decoder.decode(next.value, { stream: true });
              const lines = raw.split("\n");
              raw = lines.pop() ?? "";
              for (const value of lines) line(value);
            }
            raw += decoder.decode();
            line(raw);
          } finally {
            await reader.cancel().catch(() => {});
            reader.releaseLock();
          }
          if (!done || !reply.trim())
            throw new Error("SMS incomplet. Réessaie.");
          if (isOutOfRoleReply(reply))
            throw new Error("SMS hors personnage : non enregistré.");
          if (initiative && /^AUCUN_SMS[.!]?$/i.test(reply.trim())) {
            finishPhoneInitiative(id, reservedMarker!, "skipped");
            tracker.finish("completed");
            sendJson(response, 200, { exchangeId: null });
            return;
          }
          const exchangeId = savePhoneExchange(
            id,
            contactKey,
            initiative ? "" : message,
            guardPrematureArrival(
              reply.trim(),
              target.history,
              ctx.autonomy.storyTime,
              message,
            ),
            ctx.autonomy.storyTime || null,
            reservedMarker,
          );
          tracker.finish("completed");
          sendJson(response, 200, {
            exchangeId,
            contactKey,
            contactName: target.contact.name,
            ...getPhone(id, contactKey),
          });
        } catch (e) {
          tracker?.finish("failed");
          if (reservedMarker !== undefined && lockedId !== undefined)
            finishPhoneInitiative(lockedId, reservedMarker, "failed");
          if (!response.headersSent)
            sendJson(
              response,
              e instanceof MemoryWorkflowError ? e.status : 502,
              { error: e instanceof Error ? e.message : "SMS impossible." },
            );
        } finally {
          if (lockedId !== undefined) dialogueInFlight.delete(lockedId);
        }
        return;
      }
      const castRoute = url.pathname.match(
        /^\/api\/conversations\/([^/]+)\/secondary-cast$/,
      );
      const learningRoute = url.pathname.match(
        /^\/api\/conversations\/([^/]+)\/secondary-cast\/([^/]+)\/memories(?:\/(propose|([^/]+)\/review))?$/,
      );
      const conflictRoute = url.pathname.match(
        /^\/api\/conversations\/([^/]+)\/contradictions(?:\/(analyze|([^/]+)\/review))?$/,
      );
      if (conflictRoute) {
        let lockedId: number | undefined;
        try {
          const id = parsePositiveId(conflictRoute[1]);
          const actor = url.searchParams.has("actorId")
            ? parsePositiveId(url.searchParams.get("actorId")!)
            : 0;
          if (!conflictRoute[2] && request.method === "GET")
            sendJson(response, 200, getConflicts(id, actor));
          else if (conflictRoute[2] && request.method === "POST") {
            const body = (await readJsonBody(request).catch(() => {
              throw new MemoryWorkflowError(400, "JSON invalide.");
            })) as Record<string, unknown>;
            if (dialogueInFlight.has(id) || openingInFlight.has(id))
              throw new MemoryWorkflowError(
                409,
                "Une génération est en cours.",
              );
            if (conflictRoute[2] === "analyze") {
              if (
                Object.keys(body).some((k) => k !== "model") ||
                (body.model !== undefined &&
                  (typeof body.model !== "string" ||
                    !/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,149}$/.test(body.model)))
              )
                throw new MemoryWorkflowError(400, "Modèle invalide.");
              dialogueInFlight.add(id);
              lockedId = id;
              sendJson(
                response,
                200,
                await analyzeConflicts(
                  id,
                  actor,
                  body.model as string | undefined,
                ),
              );
            } else {
              if (Object.keys(body).some((k) => k !== "decision"))
                throw new MemoryWorkflowError(400, "Décision invalide.");
              sendJson(
                response,
                200,
                reviewConflict(
                  id,
                  actor,
                  parsePositiveId(conflictRoute[3]),
                  body.decision,
                ),
              );
            }
          } else sendJson(response, 405, { error: "Méthode non autorisée." });
        } catch (e) {
          sendJson(
            response,
            e instanceof MemoryWorkflowError ? e.status : 502,
            {
              error:
                e instanceof MemoryWorkflowError
                  ? e.message
                  : "Analyse des contradictions impossible. Vérifie le moteur IA puis réessaie.",
            },
          );
        } finally {
          if (lockedId !== undefined) dialogueInFlight.delete(lockedId);
        }
        return;
      }
      if (learningRoute) {
        let lockedId: number | undefined;
        try {
          const id = parsePositiveId(learningRoute[1]),
            actor = parsePositiveId(learningRoute[2]);
          if (!learningRoute[3] && request.method === "GET")
            sendJson(response, 200, getSecondaryLearning(id, actor));
          else if (learningRoute[3] && request.method === "POST") {
            const body = (await readJsonBody(request).catch(() => {
              throw new MemoryWorkflowError(400, "JSON invalide.");
            })) as Record<string, unknown>;
            if (dialogueInFlight.has(id) || openingInFlight.has(id))
              throw new MemoryWorkflowError(
                409,
                "Une génération est en cours.",
              );
            if (learningRoute[3] === "propose") {
              if (
                Object.keys(body).some((k) => k !== "model") ||
                (body.model !== undefined &&
                  (typeof body.model !== "string" ||
                    !/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,149}$/.test(body.model)))
              )
                throw new MemoryWorkflowError(400, "Modèle invalide.");
              dialogueInFlight.add(id);
              lockedId = id;
              const context = loadConversationContext(id, 0);
              sendJson(
                response,
                200,
                await proposeSecondaryLearning(
                  id,
                  actor,
                  {
                    main: context.character.name,
                    persona: context.persona.name,
                  },
                  body.model as string | undefined,
                ),
              );
            } else
              sendJson(
                response,
                200,
                reviewSecondaryLearning(
                  id,
                  actor,
                  parsePositiveId(learningRoute[4]),
                  body,
                ),
              );
          } else sendJson(response, 405, { error: "Méthode non autorisée." });
        } catch (e) {
          sendJson(
            response,
            e instanceof MemoryWorkflowError ? e.status : 502,
            {
              error:
                e instanceof MemoryWorkflowError
                  ? e.message
                  : "Analyse individuelle impossible. Vérifie le moteur IA puis réessaie.",
            },
          );
        } finally {
          if (lockedId !== undefined) dialogueInFlight.delete(lockedId);
        }
        return;
      }
      if (castRoute) {
        try {
          const id = parsePositiveId(castRoute[1]);
          if (request.method === "GET")
            sendJson(response, 200, getSecondaryCast(id));
          else if (request.method === "POST") {
            const body = await readJsonBody(request).catch(() => {
              throw new MemoryWorkflowError(400, "JSON invalide.");
            });
            if (dialogueInFlight.has(id) || openingInFlight.has(id))
              throw new MemoryWorkflowError(
                409,
                "Une génération est en cours.",
              );
            sendJson(
              response,
              200,
              saveSecondaryActor(id, body as Record<string, unknown>),
            );
          } else sendJson(response, 405, { error: "Méthode non autorisée." });
        } catch (e) {
          sendJson(
            response,
            e instanceof MemoryWorkflowError ? e.status : 500,
            {
              error:
                e instanceof MemoryWorkflowError
                  ? e.message
                  : "Impossible de gérer les personnages secondaires.",
            },
          );
        }
        return;
      }
      const secondaryRoute = url.pathname.match(
        /^\/api\/conversations\/([^/]+)\/secondary-turn$/,
      );
      if (secondaryRoute) {
        let lockedId: number | undefined;
        let tracker: GenerationTracker | undefined;
        try {
          if (request.method !== "POST") {
            sendJson(response, 405, { error: "Méthode non autorisée." });
            return;
          }
          const id = parsePositiveId(secondaryRoute[1]);
          if (dialogueInFlight.has(id) || openingInFlight.has(id))
            throw new MemoryWorkflowError(409, "Une génération est en cours.");
          dialogueInFlight.add(id);
          lockedId = id;
          const body = (await readJsonBody(request).catch(() => {
            throw new MemoryWorkflowError(400, "JSON invalide.");
          })) as Record<string, unknown>;
          if (
            Object.keys(body).some(
              (k) => !["actorId", "message", "model"].includes(k),
            ) ||
            typeof body.message !== "string" ||
            (body.model !== undefined &&
              (typeof body.model !== "string" ||
                !/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,149}$/.test(body.model)))
          )
            throw new MemoryWorkflowError(400, "Intervention invalide.");
          const actorId = parsePositiveId(String(body.actorId));
          const context = loadConversationContext(id);
          if (!context.recentMessages.length && !context.privatePhoneContext)
            throw new MemoryWorkflowError(409, "Commence d’abord l’histoire.");
          const message = body.message.trim();
          const turn = buildSecondaryTurn(id, actorId, message, {
            main: context.character.name,
            persona: context.persona.name,
          });
          tracker = beginGeneration(
            "chat",
            typeof body.model === "string" ? body.model : undefined,
          );
          const stream = await streamMessages(
            turn.messages,
            typeof body.model === "string" ? body.model : undefined,
          );
          maintenance?.rememberModel(
            id,
            typeof body.model === "string" ? body.model : undefined,
          );
          await streamOllamaResponse(
            stream,
            response,
            (reply) => {
              if (isOutOfRoleReply(reply))
                throw new Error("Réponse hors personnage : non enregistrée.");
              saveSecondaryTurn(id, turn, context.persona.id, message, reply);
            },
            true,
            tracker,
          );
        } catch (e) {
          tracker?.finish("failed");
          if (!response.headersSent)
            sendJson(
              response,
              e instanceof MemoryWorkflowError ? e.status : 502,
              {
                error:
                  e instanceof Error ? e.message : "Intervention impossible.",
              },
            );
          else if (!response.writableEnded)
            response.end("\n[La génération a été interrompue.]");
        } finally {
          if (lockedId !== undefined) dialogueInFlight.delete(lockedId);
        }
        return;
      }
      const autonomyRoute = url.pathname.match(
        /^\/api\/conversations\/([^/]+)\/autonomy$/,
      );
      if (autonomyRoute) {
        try {
          const id = parsePositiveId(autonomyRoute[1]);
          if (request.method === "GET")
            sendJson(response, 200, getAutonomy(id));
          else if (request.method === "POST") {
            if (dialogueInFlight.has(id) || openingInFlight.has(id))
              throw new MemoryWorkflowError(
                409,
                "Une génération est en cours.",
              );
            const body = await readJsonBody(request).catch(() => {
              throw new MemoryWorkflowError(400, "JSON invalide.");
            });
            if (dialogueInFlight.has(id) || openingInFlight.has(id))
              throw new MemoryWorkflowError(
                409,
                "Une génération est en cours.",
              );
            sendJson(response, 200, updateAutonomy(id, body));
          } else sendJson(response, 405, { error: "Méthode non autorisée." });
        } catch (e) {
          sendJson(
            response,
            e instanceof MemoryWorkflowError ? e.status : 500,
            {
              error:
                e instanceof MemoryWorkflowError
                  ? e.message
                  : "Impossible de charger ou enregistrer l’autonomie.",
            },
          );
        }
        return;
      }
      const embeddingRoute = url.pathname.match(
        /^\/api\/conversations\/([^/]+)\/embeddings$/,
      );
      if (embeddingRoute) {
        try {
          const id = parsePositiveId(embeddingRoute[1]);
          if (request.method !== "GET" && request.method !== "POST") {
            sendJson(response, 405, { error: "Méthode non autorisée." });
            return;
          }
          let context;
          try {
            context = loadConversationContext(id, 0);
          } catch {
            throw new MemoryWorkflowError(
              404,
              "Conversation active introuvable.",
            );
          }
          sendJson(
            response,
            200,
            request.method === "GET"
              ? embeddingStatus(context)
              : await indexMemories(context),
          );
        } catch (error) {
          sendJson(
            response,
            error instanceof MemoryWorkflowError ? error.status : 502,
            {
              error:
                error instanceof MemoryWorkflowError
                  ? error.message
                  : "Indexation impossible. Installe bge-m3 avec Ollama et réessaie.",
            },
          );
        }
        return;
      }
      const summaryRoute = url.pathname.match(
        /^\/api\/conversations\/([^/]+)\/summaries(?:\/(propose|([^/]+)\/review))?$/,
      );
      if (summaryRoute) {
        try {
          const id = parsePositiveId(summaryRoute[1]);
          if (!summaryRoute[2] && request.method === "GET") {
            sendJson(response, 200, getSummaryState(id));
          } else if (summaryRoute[2] && request.method === "POST") {
            let body: Record<string, unknown>;
            try {
              body = await readJsonBody(request);
            } catch {
              throw new MemoryWorkflowError(400, "Objet JSON invalide.");
            }
            if (summaryRoute[2] === "propose") {
              const model = body.model;
              if (
                Object.keys(body).some((k) => k !== "model") ||
                (model !== undefined &&
                  (typeof model !== "string" ||
                    !/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,149}$/.test(model)))
              )
                throw new MemoryWorkflowError(
                  400,
                  "Demande de synthèse invalide.",
                );
              sendJson(
                response,
                200,
                await proposeSummary(
                  id,
                  typeof model === "string" ? model : undefined,
                ),
              );
            } else {
              sendJson(
                response,
                200,
                reviewSummary(id, parsePositiveId(summaryRoute[3]), body),
              );
            }
          } else sendJson(response, 405, { error: "Méthode non autorisée." });
        } catch (error) {
          sendJson(
            response,
            error instanceof MemoryWorkflowError ? error.status : 502,
            {
              error:
                error instanceof MemoryWorkflowError
                  ? error.message
                  : "Impossible de générer ou consulter la synthèse. Vérifie le moteur IA puis réessaie.",
            },
          );
        }
        return;
      }
      const flashbackRoute = url.pathname.match(
        /^\/api\/conversations\/([^/]+)\/flashbacks(\/transfer|\/edit)?$/,
      );
      if (flashbackRoute) {
        try {
          const id = parsePositiveId(flashbackRoute[1]);
          if (request.method === "GET" && !flashbackRoute[2])
            sendJson(response, 200, getFlashbacks(id));
          else if (request.method === "POST") {
            const body = await readJsonBody(request).catch(() => {
              throw new MemoryWorkflowError(400, "JSON invalide.");
            });
            const parent = getFlashbacks(id).parentConversationId;
            if (
              [id, parent].some(
                (i) => dialogueInFlight.has(i) || openingInFlight.has(i),
              )
            )
              throw new MemoryWorkflowError(
                409,
                "Attends la fin de la génération.",
              );
            if (flashbackRoute[2] === "/edit") {
              sendJson(response, 200, updateFlashback(id, body));
            } else if (flashbackRoute[2] === "/transfer") {
              if (
                !body ||
                typeof body !== "object" ||
                (!("memoryId" in body) && !("memoryIds" in body)) ||
                Object.keys(body).length !== 1
              )
                throw new MemoryWorkflowError(400, "Souvenir invalide.");
              sendJson(
                response,
                200,
                "memoryIds" in body
                  ? transferFlashbackMemories(id, body.memoryIds)
                  : transferFlashbackMemory(
                      id,
                      parsePositiveId(String(body.memoryId)),
                    ),
              );
            } else sendJson(response, 201, createFlashback(id, body));
          } else sendJson(response, 405, { error: "Méthode non autorisée." });
        } catch (e) {
          sendJson(
            response,
            e instanceof MemoryWorkflowError ? e.status : 500,
            {
              error:
                e instanceof MemoryWorkflowError
                  ? e.message
                  : "Impossible de gérer le flashback.",
            },
          );
        }
        return;
      }
      if (storyRoute) {
        try {
          const id = parsePositiveId(storyRoute[1]);
          if (request.method === "GET") sendJson(response, 200, getStory(id));
          else if (request.method === "POST") {
            let body: unknown;
            try {
              body = await readJsonBody(request);
            } catch {
              throw new MemoryWorkflowError(400, "Objet JSON invalide.");
            }
            if (dialogueInFlight.has(id) || openingInFlight.has(id))
              throw new MemoryWorkflowError(
                409,
                "Tu peux consulter l’histoire pendant la réponse ; attends sa fin pour modifier la scène.",
              );
            sendJson(response, 200, saveStory(id, body));
          } else sendJson(response, 405, { error: "Méthode non autorisée." });
        } catch (error) {
          sendJson(
            response,
            error instanceof MemoryWorkflowError ? error.status : 500,
            {
              error:
                error instanceof MemoryWorkflowError
                  ? error.message
                  : "Impossible de charger ou enregistrer cette histoire.",
            },
          );
        }
        return;
      }
      const historyRoute = url.pathname.match(
        /^\/api\/conversations\/([^/]+)\/messages$/,
      );
      if (request.method === "GET" && historyRoute) {
        try {
          if (
            [...url.searchParams.keys()].some(
              (key) =>
                !["limit", "beforeSequence"].includes(key) ||
                url.searchParams.getAll(key).length !== 1,
            )
          )
            throw new MemoryWorkflowError(
              400,
              "Paramètres de pagination invalides.",
            );
          const limit = url.searchParams.has("limit")
            ? parsePositiveId(url.searchParams.get("limit")!)
            : 50;
          const before = url.searchParams.has("beforeSequence")
            ? parsePositiveId(url.searchParams.get("beforeSequence")!)
            : undefined;
          sendJson(
            response,
            200,
            listConversationMessagePage(
              parsePositiveId(historyRoute[1]),
              limit,
              before,
            ),
          );
        } catch (error) {
          sendJson(
            response,
            error instanceof MemoryWorkflowError ? error.status : 500,
            {
              error:
                error instanceof MemoryWorkflowError
                  ? error.message
                  : "Impossible de charger les messages.",
            },
          );
        }
        return;
      }

      if (
        url.pathname === "/api/vision/models" ||
        url.pathname === "/api/vision/appearance"
      ) {
        try {
          if (url.pathname === "/api/vision/models" && request.method === "GET")
            sendJson(response, 200, await listVisionModels());
          else if (
            url.pathname === "/api/vision/appearance" &&
            request.method === "POST"
          ) {
            let body: unknown;
            try {
              body = await readJsonBody(request);
            } catch (error) {
              if (error instanceof MemoryWorkflowError) throw error;
              throw new MemoryWorkflowError(400, "Objet JSON invalide.");
            }
            sendJson(response, 200, await describeAppearance(body));
          } else sendJson(response, 405, { error: "Méthode non autorisée." });
        } catch (error) {
          sendJson(
            response,
            error instanceof MemoryWorkflowError ? error.status : 500,
            {
              error:
                error instanceof MemoryWorkflowError
                  ? error.message
                  : "Analyse visuelle indisponible.",
            },
          );
        }
        return;
      }

      const imageRoute = url.pathname.match(
        /^\/api\/(?:character|persona)-images\/([^/]+)$/,
      );
      const mediaRoute = url.pathname.match(
        /^\/api\/(?:characters|personas)\/([^/]+)\/(images|avatar)$/,
      );
      if (imageRoute || mediaRoute) {
        const owner = url.pathname.startsWith("/api/persona")
          ? "persona"
          : "character";
        try {
          const id = parsePositiveId((imageRoute ?? mediaRoute)![1]);
          if (imageRoute && request.method === "GET") {
            const row = getProfileImage(id, owner);
            response.writeHead(200, {
              "Content-Type": String(row.mime_type),
              "X-Content-Type-Options": "nosniff",
              "Cache-Control": "private, max-age=3600",
            });
            response.end(row.image_data);
            return;
          }
          if (mediaRoute?.[2] === "images" && request.method === "GET")
            sendJson(response, 200, { images: listProfileImages(id, owner) });
          else if (mediaRoute && request.method === "POST") {
            let body: unknown;
            try {
              body = await readJsonBody(request);
            } catch (error) {
              if (error instanceof MemoryWorkflowError) throw error;
              throw new MemoryWorkflowError(400, "Objet JSON invalide.");
            }
            if (mediaRoute[2] === "images")
              sendJson(response, 201, saveProfileImage(id, body, owner));
            else {
              const imageId = (body as { imageId?: unknown } | null)?.imageId;
              if (
                typeof imageId !== "number" ||
                !Number.isSafeInteger(imageId) ||
                imageId <= 0
              )
                throw new MemoryWorkflowError(
                  400,
                  "Identifiant d’image invalide.",
                );
              sendJson(
                response,
                200,
                setProfileAvatar(
                  id,
                  imageId,
                  (body as { crop?: unknown }).crop,
                  owner,
                ),
              );
            }
          } else sendJson(response, 405, { error: "Méthode non autorisée." });
        } catch (error) {
          sendJson(
            response,
            error instanceof MemoryWorkflowError ? error.status : 500,
            {
              error:
                error instanceof MemoryWorkflowError
                  ? error.message
                  : "Erreur de galerie. Exécute npm run db:init après la mise à jour.",
            },
          );
        }
        return;
      }

      const manageRoute = url.pathname.match(
        /^\/api\/characters\/([^/]+)\/(archive|restore)$/,
      );
      const personaRoute = url.pathname.match(/^\/api\/personas\/([^/]+)$/);
      if (
        manageRoute ||
        personaRoute ||
        (url.pathname === "/api/personas" && request.method === "POST") ||
        url.pathname === "/api/archived-characters"
      ) {
        try {
          if (
            url.pathname === "/api/archived-characters" &&
            request.method === "GET"
          )
            sendJson(response, 200, { characters: listCharacters(true) });
          else if (request.method !== "POST")
            sendJson(response, 405, { error: "Méthode non autorisée." });
          else {
            let body: unknown;
            try {
              body = await readJsonBody(request);
            } catch {
              throw new MemoryWorkflowError(400, "Objet JSON invalide.");
            }
            sendJson(
              response,
              200,
              manageRoute
                ? archiveCharacter(
                    parsePositiveId(manageRoute[1]),
                    body,
                    manageRoute[2] === "restore",
                  )
                : savePersona(
                    body,
                    personaRoute ? parsePositiveId(personaRoute[1]) : undefined,
                  ),
            );
          }
        } catch (error) {
          sendJson(
            response,
            error instanceof MemoryWorkflowError ? error.status : 500,
            {
              error:
                error instanceof MemoryWorkflowError
                  ? error.message
                  : "Enregistrement impossible.",
            },
          );
        }
        return;
      }

      const versionRoute = url.pathname.match(
        /^\/api\/characters\/([^/]+)\/versions\/([^/]+)$/,
      );
      if (versionRoute) {
        try {
          if (request.method !== "GET") {
            sendJson(response, 405, { error: "Méthode non autorisée." });
          } else {
            sendJson(
              response,
              200,
              getCharacter(
                parsePositiveId(versionRoute[1]),
                parsePositiveId(versionRoute[2]),
              ),
            );
          }
        } catch (error) {
          sendJson(
            response,
            error instanceof MemoryWorkflowError ? error.status : 500,
            {
              error:
                error instanceof MemoryWorkflowError
                  ? error.message
                  : "Lecture de la version impossible.",
            },
          );
        }
        return;
      }

      const evolutionRoute = url.pathname.match(
        /^\/api\/characters\/([^/]+)\/evolution$/,
      );
      if (evolutionRoute) {
        try {
          const id = parsePositiveId(evolutionRoute[1]);
          if (request.method === "GET") {
            if (
              url.searchParams.getAll("storyId").length > 1 ||
              [...url.searchParams.keys()].some((key) => key !== "storyId")
            )
              throw new MemoryWorkflowError(400, "Filtre d’histoire invalide.");
            const storyId = url.searchParams.get("storyId");
            sendJson(
              response,
              200,
              getCharacterEvolution(
                id,
                storyId === null ? undefined : parsePositiveId(storyId),
              ),
            );
          } else if (request.method === "POST") {
            let body: unknown;
            try {
              body = await readJsonBody(request);
            } catch {
              throw new MemoryWorkflowError(400, "Objet JSON invalide.");
            }
            sendJson(response, 201, saveCharacterEvolution(id, body));
          } else sendJson(response, 405, { error: "Méthode non autorisée." });
        } catch (error) {
          sendJson(
            response,
            error instanceof MemoryWorkflowError ? error.status : 500,
            {
              error:
                error instanceof MemoryWorkflowError
                  ? error.message
                  : "Impossible de charger l’évolution.",
            },
          );
        }
        return;
      }

      const characterRoute = url.pathname.match(
        /^\/api\/characters\/([^/]+)(\/stories)?$/,
      );
      if (
        url.pathname === "/api/characters" ||
        url.pathname === "/api/personas" ||
        characterRoute
      ) {
        try {
          const id = characterRoute
            ? parsePositiveId(characterRoute[1])
            : undefined;
          if (url.pathname === "/api/personas" && request.method === "GET")
            sendJson(response, 200, { personas: listPersonas() });
          else if (
            url.pathname === "/api/characters" &&
            request.method === "GET"
          )
            sendJson(response, 200, { characters: listCharacters() });
          else if (
            characterRoute &&
            !characterRoute[2] &&
            request.method === "GET"
          )
            sendJson(response, 200, getCharacter(id!));
          else if (
            request.method === "POST" &&
            url.pathname !== "/api/personas"
          ) {
            let body: unknown;
            try {
              body = await readJsonBody(request);
            } catch {
              throw new MemoryWorkflowError(400, "Objet JSON invalide.");
            }
            sendJson(
              response,
              characterRoute && !characterRoute[2] ? 200 : 201,
              characterRoute?.[2]
                ? startStory(id!, body)
                : saveCharacter(body, id),
            );
          } else sendJson(response, 405, { error: "Méthode non autorisée." });
        } catch (error) {
          if (!(error instanceof MemoryWorkflowError)) console.error(error);
          sendJson(
            response,
            error instanceof MemoryWorkflowError ? error.status : 500,
            {
              error:
                error instanceof MemoryWorkflowError
                  ? error.message
                  : "Impossible d’enregistrer la fiche ou l’histoire.",
            },
          );
        }
        return;
      }

      const memoriesRoute = url.pathname.match(
        /^\/api\/conversations\/([^/]+)\/memories(\/propose)?$/,
      );
      const reviewRoute = url.pathname.match(
        /^\/api\/memories\/([^/]+)\/review$/,
      );
      if (memoriesRoute || reviewRoute) {
        try {
          if (reviewRoute && request.method === "POST") {
            const id = parsePositiveId(reviewRoute[1]);
            let body: unknown;
            try {
              body = await readJsonBody(request);
            } catch {
              throw new MemoryWorkflowError(400, "Objet JSON invalide.");
            }
            sendJson(response, 200, reviewMemory(id, body));
          } else if (memoriesRoute) {
            const id = parsePositiveId(memoriesRoute[1]);
            if (!memoriesRoute[2] && request.method === "GET") {
              if (
                url.searchParams.getAll("status").length > 1 ||
                [...url.searchParams.keys()].some((key) => key !== "status")
              ) {
                throw new MemoryWorkflowError(
                  400,
                  "Paramètres de filtre invalides.",
                );
              }
              sendJson(response, 200, {
                memories: listConversationMemories(
                  id,
                  parseMemoryStatus(url.searchParams.get("status")),
                ),
                analysis: memoryAnalysisStatus(id),
              });
            } else if (memoriesRoute[2] && request.method === "POST") {
              // Establish existence before the potentially slow model request.
              listConversationMemories(id);
              const body = await readJsonBody(request).catch(() => {
                throw new MemoryWorkflowError(400, "JSON invalide.");
              });
              if (
                Object.keys(body).some((key) => key !== "model") ||
                (body.model !== undefined &&
                  (typeof body.model !== "string" ||
                    !/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,149}$/.test(body.model)))
              )
                throw new MemoryWorkflowError(400, "Modèle invalide.");
              const selectedModel =
                typeof body.model === "string" ? body.model : undefined;
              let result: Awaited<ReturnType<typeof proposeMemories>>;
              let saved: ReturnType<typeof saveMemoryProposals>;
              let analysis: { analyzed: number; remaining: number } | undefined;
              try {
                if (extractMemories === proposeMemories) {
                  const batch = await analyzeNewMemories(
                    id,
                    undefined,
                    selectedModel,
                  );
                  ({ result, saved } = batch);
                  analysis = {
                    analyzed: batch.analyzed,
                    remaining: batch.remaining,
                  };
                } else {
                  result = await extractMemories(
                    id,
                    undefined,
                    undefined,
                    undefined,
                    selectedModel,
                  );
                  saved = saveMemoryProposals(result.context, result.proposals);
                }
              } catch (error) {
                if (error instanceof MemoryWorkflowError) throw error;
                throw new MemoryWorkflowError(
                  502,
                  error instanceof Error
                    ? error.message
                    : "Échec de l'extraction.",
                );
              }
              sendJson(response, saved.created.length ? 201 : 200, {
                memories: saved.created,
                existing: saved.existing,
                createdCount: saved.created.length,
                duplicateCount: saved.existing.length,
                model: result.model,
                totalDurationMs: result.totalDurationMs,
                analysis,
              });
            } else {
              sendJson(response, 405, { error: "Méthode non autorisée." });
            }
          } else {
            sendJson(response, 405, { error: "Méthode non autorisée." });
          }
        } catch (error) {
          if (!(error instanceof MemoryWorkflowError)) console.error(error);
          sendJson(
            response,
            error instanceof MemoryWorkflowError ? error.status : 500,
            {
              error:
                error instanceof MemoryWorkflowError
                  ? error.message
                  : "Erreur interne du workflow mémoire.",
            },
          );
        }
        return;
      }

      const openingRoute = url.pathname.match(
        /^\/api\/conversations\/([^/]+)\/opening$/,
      );
      if (openingRoute) {
        let lockedId: number | undefined;
        let tracker: GenerationTracker | undefined;
        try {
          const id = parsePositiveId(openingRoute[1]);
          if (request.method !== "POST") {
            sendJson(response, 405, { error: "Méthode non autorisée." });
            return;
          }
          let body: unknown;
          try {
            body = await readJsonBody(request);
          } catch {
            throw new MemoryWorkflowError(400, "Objet JSON invalide.");
          }
          if (
            !body ||
            typeof body !== "object" ||
            Array.isArray(body) ||
            Object.keys(body).some((key) => key !== "model")
          )
            throw new MemoryWorkflowError(400, "Demande d’ouverture invalide.");
          const model = (body as { model?: unknown }).model;
          if (
            model !== undefined &&
            (typeof model !== "string" ||
              !/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,149}$/.test(model))
          )
            throw new MemoryWorkflowError(400, "Nom de modèle invalide.");
          if (openingInFlight.has(id) || dialogueInFlight.has(id))
            throw new MemoryWorkflowError(
              409,
              "L’ouverture de cette histoire est déjà en cours.",
            );
          assertConversationCanOpen(id);
          openingInFlight.add(id);
          lockedId = id;
          const startedAt = performance.now();
          let context;
          try {
            context = loadConversationContext(id);
          } catch {
            throw new MemoryWorkflowError(
              404,
              "Histoire introuvable ou incomplète.",
            );
          }
          let retrieval:
            import("./diagnostics/types.ts").RetrievalStats | undefined;
          const memories = await loadHybridMemories(
            context,
            context.story.opening.scene || context.scene.currentAction,
            (stats) => {
              retrieval = stats;
            },
            undefined,
            true,
          );
          const budget = buildBudgetedMessages(
            context,
            "",
            memories,
            (ctx, _message, selected) => buildOpeningMessages(ctx, selected),
          );
          tracker = beginGeneration(
            "opening",
            typeof model === "string" ? model : undefined,
            budget.stats,
            { startedAt, retrieval },
          );
          const stream = await streamMessages(
            budget.messages,
            typeof model === "string" ? model : undefined,
          );
          maintenance?.rememberModel(
            id,
            typeof model === "string" ? model : undefined,
          );
          await streamOllamaResponse(
            stream,
            response,
            (text) => {
              if (isOutOfRoleReply(text))
                throw new Error("Ouverture hors personnage : non enregistrée.");
              saveOpeningMessage(id, context.character.id, text);
            },
            true,
            tracker,
          );
        } catch (error) {
          tracker?.finish("failed");
          if (!response.headersSent)
            sendJson(
              response,
              error instanceof MemoryWorkflowError ? error.status : 502,
              {
                error:
                  error instanceof Error
                    ? error.message
                    : "Impossible de démarrer l’histoire.",
              },
            );
          else if (!response.writableEnded)
            response.end(
              "\n[L’ouverture n’a pas été enregistrée. Réessaie après avoir vérifié le moteur IA.]",
            );
        } finally {
          if (lockedId !== undefined) openingInFlight.delete(lockedId);
        }
        return;
      }

      const conversationMessagesMatch = url.pathname.match(
        /^\/api\/conversations\/(\d+)\/(messages|initiative)$/,
      );

      if (request.method === "POST" && conversationMessagesMatch) {
        let tracker: GenerationTracker | undefined;
        let lockedId: number | undefined;
        try {
          const conversationId = Number(conversationMessagesMatch[1]);
          const requested = conversationMessagesMatch[2] === "initiative";
          if (
            openingInFlight.has(conversationId) ||
            dialogueInFlight.has(conversationId)
          ) {
            sendJson(response, 409, {
              error: "Attends la fin de la génération en cours.",
            });
            return;
          }
          dialogueInFlight.add(conversationId);
          lockedId = conversationId;

          const body = await readJsonBody(request).catch(() => {
            throw new MemoryWorkflowError(400, "JSON invalide.");
          });

          if (
            requested
              ? Object.keys(body).some((k) => k !== "model")
              : typeof body.message !== "string" ||
                body.message.trim().length === 0
          ) {
            sendJson(response, 400, {
              error: requested
                ? "Demande d’initiative invalide."
                : 'Le champ "message" est obligatoire.',
            });

            return;
          }

          const userMessage = requested ? "" : (body.message as string).trim();
          if (
            body.model !== undefined &&
            (typeof body.model !== "string" ||
              !/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,149}$/.test(body.model))
          ) {
            sendJson(response, 400, { error: "Nom de modèle invalide." });
            return;
          }

          const startedAt = performance.now();
          if (requested) getAutonomy(conversationId);
          const context = loadConversationContext(conversationId);
          let nextSequence: number | undefined;
          if (requested) {
            if (!context.recentMessages.length && !context.privatePhoneContext)
              throw new MemoryWorkflowError(
                409,
                "Commence d’abord l’histoire.",
              );
            const db = openDatabase();
            try {
              nextSequence = Number(
                db
                  .prepare(
                    "SELECT COALESCE(MAX(sequence_number),0)+1 AS n FROM messages WHERE conversation_id=?",
                  )
                  .get(conversationId)?.n,
              );
            } finally {
              db.close();
            }
          }
          const direction = chooseInitiative(context.autonomy, requested);
          const spatialHistory = projectHistory(
            context.recentMessages,
            context.character.name,
            context.persona.name,
            context.spatialSeed,
          );

          let retrieval:
            import("./diagnostics/types.ts").RetrievalStats | undefined;
          const memories = await loadHybridMemories(
            context,
            requested
              ? context.recentMessages
                  .filter(
                    (m) =>
                      m.sender_type === "persona" ||
                      m.sender_type === "character",
                  )
                  .slice(-2)
                  .map((m) =>
                    m.sender_type === "persona"
                      ? (spatialHistory.visible.get(m.sequence_number) ?? "")
                      : m.content,
                  )
                  .join("\n")
              : projectTurn(
                  spatialHistory.state,
                  userMessage,
                  "persona",
                  context.character.name,
                  context.persona.name,
                ).visible,
            (stats) => {
              retrieval = stats;
            },
            undefined,
            true,
          );
          const budget = buildBudgetedMessages(
            context,
            userMessage,
            memories,
            (ctx, msg, selected) =>
              buildModelMessages(ctx, msg, selected, requested),
          );

          tracker = beginGeneration(
            requested ? "initiative" : "chat",
            typeof body.model === "string" ? body.model : undefined,
            budget.stats,
            { startedAt, retrieval },
          );
          const stream = await streamMessages(
            budget.messages,
            typeof body.model === "string" ? body.model : undefined,
          );
          maintenance?.rememberModel(
            conversationId,
            typeof body.model === "string" ? body.model : undefined,
          );

          try {
            if (!requested)
              nextSequence =
                savePersonaMessage(
                  conversationId,
                  context.persona.id,
                  userMessage,
                ).sequenceNumber + 1;
          } catch (error) {
            await stream.cancel().catch(() => {});
            throw error;
          }

          await streamOllamaResponse(
            stream,
            response,
            (characterResponse, complete) => {
              if (isOutOfRoleReply(characterResponse))
                throw new Error("Réponse hors personnage : non enregistrée.");
              if (
                repeatsRecentReply(
                  characterResponse,
                  context.recentMessages
                    .filter((m) => m.sender_type === "character")
                    .map((m) => m.content),
                )
              )
                throw new Error("Réponse répétée : non enregistrée.");
              if (characterResponse)
                saveCharacterMessage(
                  conversationId,
                  context.character.id,
                  characterResponse,
                  complete && direction !== "natural"
                    ? {
                        kind: requested ? "initiative" : "initiative_nudge",
                        direction,
                        requested,
                      }
                    : undefined,
                  nextSequence,
                );
            },
            requested,
            tracker,
          );
        } catch (error) {
          tracker?.finish("failed");
          console.error(error);

          if (!response.headersSent) {
            sendJson(
              response,
              error instanceof MemoryWorkflowError ? error.status : 502,
              {
                error:
                  error instanceof Error &&
                  (error.name === "TimeoutError" || error.name === "AbortError")
                    ? "Le moteur IA n’a pas répondu dans le délai de 3 minutes. Vérifie les diagnostics et réessaie."
                    : error instanceof Error
                      ? error.message
                      : "Erreur inconnue.",
              },
            );
          } else if (!response.writableEnded) {
            response.end("\n[La génération a été interrompue.]");
          }
        } finally {
          if (lockedId !== undefined) dialogueInFlight.delete(lockedId);
        }

        return;
      }

      if (request.method === "POST" && url.pathname === "/api/chat/stream") {
        try {
          const body = await readJsonBody(request);

          if (
            typeof body.message !== "string" ||
            body.message.trim().length === 0
          ) {
            sendJson(response, 400, {
              error: 'Le champ "message" est obligatoire.',
            });

            return;
          }

          const stream = await generateReplyStream({
            message: body.message.trim(),

            systemPrompt:
              typeof body.systemPrompt === "string"
                ? body.systemPrompt
                : DEFAULT_SYSTEM_PROMPT,
          });

          await streamOllamaResponse(stream, response);
        } catch (error) {
          console.error(error);

          if (!response.headersSent) {
            sendJson(response, 502, {
              error:
                error instanceof Error ? error.message : "Erreur inconnue.",
            });
          } else {
            response.end("\n[La génération a été interrompue.]");
          }
        }

        return;
      }

      if (request.method === "POST" && url.pathname === "/api/chat") {
        try {
          const body = await readJsonBody(request);

          if (
            typeof body.message !== "string" ||
            body.message.trim().length === 0
          ) {
            sendJson(response, 400, {
              error: 'Le champ "message" est obligatoire.',
            });

            return;
          }

          const result = await generateReply({
            message: body.message.trim(),

            systemPrompt:
              typeof body.systemPrompt === "string"
                ? body.systemPrompt
                : DEFAULT_SYSTEM_PROMPT,
          });

          sendJson(response, 200, result);
        } catch (error) {
          console.error(error);

          sendJson(response, 502, {
            error: error instanceof Error ? error.message : "Erreur inconnue.",
          });
        }

        return;
      }

      sendJson(response, 404, {
        error: "Endpoint introuvable.",
      });
    },
  );
}

if (import.meta.main) {
  const maintenance =
    process.env.SIMCHAT_MEMORY_MAINTENANCE === "0"
      ? undefined
      : createMaintenance();
  const server = createAppServer(undefined, undefined, maintenance);
  server.once("close", () => maintenance?.stop());
  // The local launcher requests a graceful stop before updating the project.
  // Let any in-flight response finish before releasing the HTTP port.
  if (process.send) {
    let stopping = false;
    const stop = () => {
      if (stopping) return;
      stopping = true;
      maintenance?.stop();
      server.close(() => {
        if (process.connected) process.disconnect?.();
      });
    };
    process.on("message", (message) => {
      if (message === "simchat:shutdown") stop();
    });
    process.on("disconnect", stop);
  }
  server.listen(PORT, HOST, () => {
    console.log(`API disponible sur http://${HOST}:${PORT}`);
    console.log(`Test : http://${HOST}:${PORT}/api/health`);
  });
}
