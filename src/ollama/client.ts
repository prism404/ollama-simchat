import {
  normalizeRunningModels,
  safeModelName,
} from "../diagnostics/metrics.ts";
import type { RunningModel } from "../diagnostics/types.ts";
import { managedChat, singleModelEnabled } from "./model-manager.ts";
import { isLocalModel, listLocalModels, localChat } from "./local-provider.ts";
import {
  CHAT_CONTEXT_LENGTH,
  CHAT_RESPONSE_TOKENS,
  MAX_CHAT_CONTEXT_LENGTH,
  contextLengthFor,
  assertContextFits,
} from "../chat/context-budget.ts";

const OLLAMA_BASE_URL = process.env.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434";

const OLLAMA_MODEL =
  process.env.SIMCHAT_MODEL ?? process.env.OLLAMA_MODEL ?? "mistral-nemo:12b";
const routeChat = (model: string, init: RequestInit) =>
  isLocalModel(model) ? localChat(model, init) : managedChat(model, init);

const KEEP_ALIVE = process.env.OLLAMA_KEEP_ALIVE ?? "30m";

const GENERATION_OPTIONS = {
  temperature: 0.65,
  top_p: 0.85,
  top_k: 40,
  min_p: 0.05,
  repeat_penalty: 1.12,
  num_predict: CHAT_RESPONSE_TOKENS,
  num_ctx: CHAT_CONTEXT_LENGTH,
};

export function getOllamaSettings() {
  return {
    model: safeModelName(OLLAMA_MODEL),
    contextLength: GENERATION_OPTIONS.num_ctx,
    maxContextLength: MAX_CHAT_CONTEXT_LENGTH,
    maxResponseTokens: GENERATION_OPTIONS.num_predict,
    singleModel: singleModelEnabled,
    keepAlive: /^-?\d+(?:\.\d+)?(?:ms|s|m|h)?$/.test(KEEP_ALIVE)
      ? KEEP_ALIVE
      : "inconnu",
  };
}

export async function listRunningModels(): Promise<RunningModel[]> {
  const response = await fetch(`${OLLAMA_BASE_URL}/api/ps`, {
    signal: AbortSignal.timeout(3_000),
  });
  if (!response.ok) throw new Error("Ollama indisponible.");
  return normalizeRunningModels(await response.json());
}

export async function getOllamaVersion(): Promise<string | null> {
  try {
    const response = await fetch(`${OLLAMA_BASE_URL}/api/version`, {
      signal: AbortSignal.timeout(3_000),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { version?: unknown };
    return typeof data.version === "string" &&
      /^[0-9A-Za-z.+-]{1,60}$/.test(data.version)
      ? data.version
      : null;
  } catch {
    return null;
  }
}

type OllamaTagsResponse = {
  models?: Array<{
    name: string;
  }>;
};

type OllamaChatResponse = {
  model?: string;
  message?: {
    role?: string;
    content?: string;
  };
  done?: boolean;
  done_reason?: string;
  total_duration?: number;
  load_duration?: number;
  prompt_eval_count?: number;
  prompt_eval_cached_count?: number;
  prompt_eval_duration?: number;
  eval_count?: number;
  eval_duration?: number;
};

export async function checkOllama() {
  try {
    const response = await fetch(`${OLLAMA_BASE_URL}/api/tags`, {
      signal: AbortSignal.timeout(5_000),
    });

    if (!response.ok) {
      throw new Error(`Ollama a répondu avec le statut ${response.status}`);
    }

    const data = (await response.json()) as OllamaTagsResponse;

    return {
      model: OLLAMA_MODEL,
      connected: true,
      models: data.models?.map((model) => model.name) ?? [],
    };
  } catch (error) {
    return {
      model: OLLAMA_MODEL,
      connected: false,
      models: [],
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
export async function checkModelProviders() {
  const [ollama, local] = await Promise.all([checkOllama(), listLocalModels()]);
  return {
    ollama,
    local,
    model: OLLAMA_MODEL,
    connected: ollama.connected || local.connected,
  };
}

export async function generateReply({
  message,
  systemPrompt,
}: {
  message: string;
  systemPrompt: string;
}) {
  const response = await routeChat(OLLAMA_MODEL, {
    method: "POST",

    headers: {
      "Content-Type": "application/json",
    },

    signal: AbortSignal.timeout(180_000),

    body: JSON.stringify({
      model: OLLAMA_MODEL,
      think: false,
      stream: false,
      keep_alive: KEEP_ALIVE,

      messages: [
        {
          role: "system",
          content: systemPrompt,
        },
        {
          role: "user",
          content: message,
        },
      ],

      options: GENERATION_OPTIONS,
    }),
  });

  const responseText = await response.text();

  if (!response.ok) {
    throw new Error(`Erreur Ollama ${response.status}: ${responseText}`);
  }

  const data = JSON.parse(responseText) as OllamaChatResponse;

  return {
    model: data.model ?? OLLAMA_MODEL,
    content: data.message?.content ?? "",
    done: data.done ?? false,

    totalDurationMs:
      typeof data.total_duration === "number"
        ? Math.round(data.total_duration / 1_000_000)
        : null,
  };
}

export async function generateReplyStream({
  message,
  systemPrompt,
}: {
  message: string;
  systemPrompt: string;
}) {
  const response = await routeChat(OLLAMA_MODEL, {
    method: "POST",

    headers: {
      "Content-Type": "application/json",
    },

    signal: AbortSignal.timeout(180_000),

    body: JSON.stringify({
      model: OLLAMA_MODEL,
      think: false,
      stream: true,
      keep_alive: KEEP_ALIVE,

      messages: [
        {
          role: "system",
          content: systemPrompt,
        },
        {
          role: "user",
          content: message,
        },
      ],

      options: GENERATION_OPTIONS,
    }),
  });

  if (!response.ok) {
    const responseText = await response.text();

    throw new Error(`Erreur Ollama ${response.status}: ${responseText}`);
  }

  if (!response.body) {
    throw new Error("Ollama a répondu sans flux de données.");
  }

  return response.body;
}

export type OllamaMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export async function generateMessagesStream(
  messages: OllamaMessage[],
  model = OLLAMA_MODEL,
) {
  assertContextFits(messages);
  const response = await routeChat(model, {
    method: "POST",

    headers: {
      "Content-Type": "application/json",
    },

    signal: AbortSignal.timeout(180_000),

    body: JSON.stringify({
      model,
      think: false,
      stream: true,
      keep_alive: KEEP_ALIVE,
      messages,

      options: { ...GENERATION_OPTIONS, num_ctx: contextLengthFor(messages) },
    }),
  });

  if (!response.ok) {
    const responseText = await response.text();

    throw new Error(`Erreur Ollama ${response.status}: ${responseText}`);
  }

  if (!response.body) {
    throw new Error("Ollama a répondu sans flux de données.");
  }

  return response.body;
}

export async function generateStructuredReply({
  messages,
  jsonSchema,
  model = OLLAMA_MODEL,
  signal,
}: {
  messages: OllamaMessage[];
  jsonSchema: Record<string, unknown>;
  model?: string;
  signal?: AbortSignal;
}) {
  const response = await routeChat(model, {
    method: "POST",

    headers: {
      "Content-Type": "application/json",
    },

    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(300_000)])
      : AbortSignal.timeout(300_000),

    body: JSON.stringify({
      model,
      think: false,
      stream: false,
      keep_alive: KEEP_ALIVE,
      messages,
      format: jsonSchema,

      options: {
        ...GENERATION_OPTIONS,
        temperature: 0.1,
        top_p: 0.7,
        num_predict: 1_000,
      },
    }),
  });

  const responseText = await response.text();

  if (!response.ok) {
    throw new Error(`Erreur Ollama ${response.status}: ${responseText}`);
  }

  const data = JSON.parse(responseText) as OllamaChatResponse;
  const content = data.message?.content?.trim() ?? "";

  if (!content) {
    throw new Error("Ollama a répondu sans contenu JSON.");
  }

  return {
    model: data.model ?? model,
    content,
    done: data.done === true && data.done_reason !== "length",
    metrics: {
      model: data.model,
      total_duration: data.total_duration,
      load_duration: data.load_duration,
      prompt_eval_count: data.prompt_eval_count,
      prompt_eval_cached_count: data.prompt_eval_cached_count,
      prompt_eval_duration: data.prompt_eval_duration,
      eval_count: data.eval_count,
      eval_duration: data.eval_duration,
    },
    totalDurationMs:
      typeof data.total_duration === "number"
        ? Math.round(data.total_duration / 1_000_000)
        : null,
  };
}
