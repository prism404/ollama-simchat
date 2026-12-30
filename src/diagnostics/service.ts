import { cpus, freemem, platform, totalmem } from "node:os";
import {
  getOllamaSettings,
  getOllamaVersion,
  listRunningModels,
} from "../ollama/client.ts";
import { listLocalModels } from "../ollama/local-provider.ts";
import {
  attachRunningModel,
  readDiagnostics,
  recordDiagnostic,
} from "./store.ts";
import { generationMetrics } from "./metrics.ts";
import type {
  DiagnosticsReport,
  GenerationKind,
  GenerationStatus,
  ContextBudgetStats,
} from "./types.ts";

export function beginGeneration(
  kind: GenerationKind,
  model = getOllamaSettings().model,
  contextBudget?: ContextBudgetStats,
  preparation?: {
    startedAt: number;
    retrieval?: import("./types.ts").RetrievalStats;
  },
) {
  const start = preparation?.startedAt ?? performance.now();
  const preparationMs = Math.round(performance.now() - start);
  let firstTextMs: number | null = null;
  let finalChunk: Record<string, unknown> = {};
  let finished = false;
  return {
    text() {
      firstTextMs ??= Math.round(performance.now() - start);
    },
    done(chunk: Record<string, unknown>) {
      finalChunk = chunk;
    },
    finish(status: GenerationStatus) {
      if (finished) return;
      finished = true;
      const metric = generationMetrics(
        kind,
        model,
        status,
        performance.now() - start,
        firstTextMs,
        finalChunk,
      );
      if (contextBudget) metric.contextBudget = contextBudget;
      if (preparation) {
        metric.preparationMs = preparationMs;
        if (preparation.retrieval) metric.retrieval = preparation.retrieval;
      }
      const id = recordDiagnostic(metric);
      // Take an optional snapshot after generation, never delay the response for it.
      if (id !== null)
        void listRunningModels()
          .then((models) => {
            const running = models.find((item) => item.name === metric.model);
            if (running) attachRunningModel(id, running);
          })
          .catch(() => {});
    },
  };
}

export type GenerationTracker = ReturnType<typeof beginGeneration>;

export async function getDiagnostics(): Promise<DiagnosticsReport> {
  const [models, version, local] = await Promise.all([
    listRunningModels().catch(() => null),
    getOllamaVersion(),
    listLocalModels(),
  ]);
  const processors = cpus();
  return {
    formatVersion: 1,
    collectedAt: new Date().toISOString(),
    system: {
      platform: platform(),
      cpu: processors[0]?.model ?? null,
      logicalCores: processors.length,
      ramBytes: totalmem(),
      availableRamBytes: freemem(),
    },
    settings: getOllamaSettings(),
    ollama: {
      connected: models !== null,
      version,
      runningModels: models ?? [],
    },
    local,
    ...readDiagnostics(),
  };
}
