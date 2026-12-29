import type {
  GenerationDiagnostic,
  GenerationKind,
  GenerationStatus,
  RunningModel,
} from "./types.ts";

type Fields = Record<string, unknown>;

export function numberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : null;
}

export function safeModelName(value: unknown): string {
  return typeof value === "string" &&
    /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,149}$/.test(value)
    ? value
    : "inconnu";
}

export function normalizeRunningModels(data: unknown): RunningModel[] {
  if (
    !data ||
    typeof data !== "object" ||
    !("models" in data) ||
    !Array.isArray(data.models)
  )
    throw new Error("Liste des modèles chargés indisponible.");
  return data.models.slice(0, 100).flatMap((raw: Fields | null) => {
    if (!raw || typeof raw !== "object") return [];
    const name = safeModelName(raw.name ?? raw.model);
    if (name === "inconnu") return [];
    const sizeBytes = numberOrNull(raw.size);
    const vramBytes = numberOrNull(raw.size_vram);
    const gpuPercent =
      sizeBytes && vramBytes !== null
        ? Math.min(100, Math.round((vramBytes / sizeBytes) * 100))
        : null;
    return [
      {
        name,
        sizeBytes,
        vramBytes,
        gpuPercent,
        contextLength: numberOrNull(raw.context_length),
      },
    ];
  });
}

const ms = (value: unknown) => {
  const ns = numberOrNull(value);
  return ns === null ? null : Math.round(ns / 1_000_000);
};

export function generationMetrics(
  kind: GenerationKind,
  requestedModel: string,
  status: GenerationStatus,
  wallTimeMs: number,
  firstTextMs: number | null,
  finalChunk: Fields = {},
): GenerationDiagnostic {
  const generatedTokens = numberOrNull(finalChunk.eval_count);
  const evalNs = numberOrNull(finalChunk.eval_duration);
  return {
    at: new Date().toISOString(),
    kind,
    model: safeModelName(finalChunk.model ?? requestedModel),
    status,
    firstTextMs,
    wallTimeMs: Math.round(wallTimeMs),
    ollamaTimeMs: ms(finalChunk.total_duration),
    loadMs: ms(finalChunk.load_duration),
    promptMs: ms(finalChunk.prompt_eval_duration),
    generationMs: ms(finalChunk.eval_duration),
    promptTokens: numberOrNull(finalChunk.prompt_eval_count),
    cachedPromptTokens: numberOrNull(finalChunk.prompt_eval_cached_count),
    generatedTokens,
    tokensPerSecond:
      generatedTokens !== null && evalNs !== null && evalNs > 0
        ? Math.round((generatedTokens / (evalNs / 1e9)) * 100) / 100
        : null,
    runningModel: null,
  };
}
