import { openDatabase } from "../db/connection.ts";
import { proposeMemories } from "./memory-extractor.ts";
import {
  memoryAnalysisStatus,
  saveMemoryProposals,
} from "./memory-repository.ts";
import { getSummaryState, proposeSummary } from "./summary-workflow.ts";
import { MemoryWorkflowError } from "./memory-types.ts";
import { loadConversationContext } from "../db/chat-repository.ts";
import { embeddingStatus, indexMemories } from "./embeddings.ts";
import { getConflicts, analyzeConflicts } from "./conflicts.ts";
import {
  nextSecondaryLearning,
  proposeSecondaryLearning,
} from "./secondary-learning.ts";

const analyzing = new Set<number>();
export async function analyzeNewMemories(
  id: number,
  signal?: AbortSignal,
  model?: string,
) {
  if (analyzing.has(id))
    throw new MemoryWorkflowError(409, "Une analyse est déjà en cours.");
  analyzing.add(id);
  try {
    const result = await proposeMemories(id, 20, true, signal, model);
    signal?.throwIfAborted();
    return {
      result,
      saved: saveMemoryProposals(result.context, result.proposals),
      ...memoryAnalysisStatus(id),
    };
  } finally {
    analyzing.delete(id);
  }
}

// One bounded maintenance operation per idle period. Never automatically
// approve memory or a summary. Failed/aborted runs leave their sources pending.
export function createMaintenance(idleMs = 120_000, intervalMs = 15_000) {
  let lastActivity = Date.now();
  let lastForeground = lastActivity;
  let current: AbortController | undefined;
  let stopped = false;
  let cursor = 0;
  let foreground = 0;
  const lastSummary = new Map<number, number>();
  const recentModels = new Map<number, string>();
  let latestDialogueModel: string | undefined;
  const retryAt = new Map<number, number>();
  let embeddingRetryAt = 0;
  const timer = setInterval(() => void tick(), intervalMs);
  timer.unref();
  async function tick() {
    if (stopped || foreground || current || Date.now() - lastActivity < idleMs)
      return;
    const controller = new AbortController();
    current = controller;
    try {
      const db = openDatabase();
      let ids: number[];
      try {
        ids = db
          .prepare(
            `SELECT c.id FROM conversations c JOIN stories s ON s.id=c.story_id
          WHERE c.status='active' AND s.status='active' ORDER BY c.id`,
          )
          .all()
          .map((row) => Number(row.id));
      } finally {
        db.close();
      }
      if (!ids.length) return;
      for (let i = 0; i < ids.length; i++) {
        const index = (cursor + i) % ids.length;
        const id = ids[index];
        controller.signal.throwIfAborted();
        if (Date.now() < (retryAt.get(id) ?? 0)) continue;
        try {
          // Untouched stories should not force the default model to replace
          // the model currently used for dialogue during an idle analysis.
          const model = recentModels.get(id) ?? latestDialogueModel;
          const status = memoryAnalysisStatus(id);
          // Extraction covers all sources before attempting compression. The
          // summary never substitutes for the independent reviewable memories.
          if (
            status.remaining >= 8 ||
            (status.remaining > 0 && Date.now() - lastForeground >= 10 * 60_000)
          ) {
            cursor = (index + 1) % ids.length;
            await analyzeNewMemories(id, controller.signal, model);
            break;
          }
          const summary = getSummaryState(id);
          const actor = nextSecondaryLearning(
            id,
            Date.now() - lastForeground >= 10 * 60_000 ? 1 : 8,
          );
          if (actor !== undefined) {
            cursor = (index + 1) % ids.length;
            const context = loadConversationContext(id, 0);
            await proposeSecondaryLearning(
              id,
              actor,
              { main: context.character.name, persona: context.persona.name },
              model,
              controller.signal,
            );
            break;
          }
          const db = openDatabase();
          let lastReview: number;
          try {
            lastReview =
              Number(
                db
                  .prepare(
                    `SELECT COALESCE(MAX(strftime('%s',created_at)),0) AS n FROM summary_versions WHERE summary_type='rolling' AND json_valid(structured_state_json) AND json_extract(structured_state_json,'$.conversationId')=?`,
                  )
                  .get(id)?.n ?? 0,
              ) * 1000;
          } finally {
            db.close();
          }
          if (
            !summary.pending &&
            summary.remainingMessages >= 12 &&
            Date.now() - Math.max(lastReview, lastSummary.get(id) ?? 0) >=
              7 * 86400_000
          ) {
            cursor = (index + 1) % ids.length;
            await proposeSummary(id, model, undefined, controller.signal);
            lastSummary.set(id, Date.now());
            break;
          }
          if (
            process.env.SIMCHAT_EMBEDDINGS !== "0" &&
            Date.now() >= embeddingRetryAt
          ) {
            const context = loadConversationContext(id, 0);
            const embeddings = embeddingStatus(context);
            if (embeddings.indexed < embeddings.total) {
              cursor = (index + 1) % ids.length;
              try {
                await indexMemories(context, undefined, controller.signal);
              } catch (error) {
                if (!controller.signal.aborted)
                  embeddingRetryAt = Date.now() + 15 * 60_000;
                throw error;
              }
              break;
            }
          }
          if (Date.now() - lastForeground >= 10 * 60_000) {
            const db = openDatabase();
            let actors: number[];
            try {
              actors = (
                db
                  .prepare(
                    "SELECT id FROM conversation_secondary_cast WHERE conversation_id=? AND archived=0 ORDER BY id",
                  )
                  .all(id) as { id: number }[]
              ).map((a) => a.id);
            } finally {
              db.close();
            }
            const scope = [0, ...actors].find(
              (a) => getConflicts(id, a).hasMore,
            );
            if (scope !== undefined) {
              cursor = (index + 1) % ids.length;
              await analyzeConflicts(id, scope, model, controller.signal);
              break;
            }
          }
        } catch (error) {
          if (controller.signal.aborted) throw error;
          retryAt.set(id, Date.now() + 5 * 60_000);
          cursor = (index + 1) % ids.length;
          console.warn(
            "Maintenance mémoire : une histoire sera réessayée ultérieurement.",
          );
          break;
        }
      }
    } catch (error) {
      if (!controller.signal.aborted)
        console.warn(
          "Maintenance mémoire :",
          error instanceof Error ? error.message : "échec",
        );
    } finally {
      current = undefined;
      lastActivity = Date.now();
    }
  }
  return {
    rememberModel(id: number, model?: string) {
      latestDialogueModel = model;
      if (model) recentModels.set(id, model);
      else recentModels.delete(id);
    },
    beginRequest() {
      foreground++;
      lastActivity = Date.now();
      lastForeground = lastActivity;
      current?.abort(new Error("Priorité à la conversation."));
      let ended = false;
      return () => {
        if (!ended) {
          ended = true;
          foreground--;
          lastActivity = Date.now();
          lastForeground = lastActivity;
        }
      };
    },
    stop() {
      stopped = true;
      clearInterval(timer);
      current?.abort();
    },
  };
}
