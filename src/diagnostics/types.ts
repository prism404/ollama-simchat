export type RunningModel = {
  name: string;
  sizeBytes: number | null;
  vramBytes: number | null;
  gpuPercent: number | null;
  contextLength: number | null;
};

export type GenerationKind =
  "chat" | "opening" | "memory" | "summary" | "initiative" | "phone";
export type ContextBudgetStats = {
  estimatedPromptTokens: number;
  permanentPromptTokens?: number;
  evolvingPromptTokens?: number;
  omittedExamples: number;
  omittedMemories: number;
  omittedRecentMessages?: number;
  contextLength?: number;
  compactProfile?: boolean;
  compactContinuity?: boolean;
};
export type RetrievalStats = {
  mode:
    "lexical" | "disabled" | "unindexed" | "cache" | "semantic" | "fallback";
  lexicalMs: number;
  semanticMs: number;
  totalMs: number;
  selected: number;
};
export type GenerationStatus = "completed" | "incomplete" | "failed";
export type GenerationDiagnostic = {
  at: string;
  kind: GenerationKind;
  model: string;
  status: GenerationStatus;
  firstTextMs: number | null;
  wallTimeMs: number;
  ollamaTimeMs: number | null;
  loadMs: number | null;
  promptMs: number | null;
  generationMs: number | null;
  promptTokens: number | null;
  cachedPromptTokens: number | null;
  generatedTokens: number | null;
  tokensPerSecond: number | null;
  runningModel: RunningModel | null;
  contextBudget?: ContextBudgetStats;
  retrieval?: RetrievalStats;
  preparationMs?: number;
};

export type DiagnosticsReport = {
  formatVersion: 1;
  collectedAt: string;
  system: {
    platform: string;
    cpu: string | null;
    logicalCores: number;
    ramBytes: number;
    availableRamBytes: number;
  };
  settings: {
    model: string;
    contextLength: number;
    maxContextLength?: number;
    maxResponseTokens: number;
    singleModel?: boolean;
    keepAlive: string;
  };
  ollama: {
    connected: boolean;
    version: string | null;
    runningModels: RunningModel[];
  };
  local?: { connected: boolean; models: string[]; enabled: boolean };
  historyAvailable: boolean;
  history: GenerationDiagnostic[];
};
