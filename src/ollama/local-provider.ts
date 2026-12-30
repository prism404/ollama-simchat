import { managedRequest } from "./model-manager.ts";

// Provider-qualified ids avoid collisions with Ollama names and preserve the
// existing model strings in SQLite, diagnostics, and HTTP requests.
const prefix = "local/";
const modelPattern = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,149}$/;
const configuredUrl =
  process.env.SIMCHAT_LOCAL_API_URL ?? "http://127.0.0.1:1234/v1";
const enabled = configuredUrl !== "off";
function baseUrl() {
  const url = new URL(configuredUrl);
  if (
    url.protocol !== "http:" ||
    !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw new Error(
      "SIMCHAT_LOCAL_API_URL doit désigner un serveur HTTP local (loopback).",
    );
  return url.href.replace(/\/$/, "");
}
export function isLocalModel(model: string) {
  return model.startsWith(prefix);
}
export async function listLocalModels() {
  if (!enabled) return { connected: false, models: [] as string[], enabled };
  try {
    const response = await fetch(`${baseUrl()}/models`, {
      signal: AbortSignal.timeout(1500),
      redirect: "error",
    });
    if (!response.ok) throw new Error("Catalogue indisponible.");
    const result = (await response.json()) as { data?: { id?: unknown }[] };
    if (!Array.isArray(result.data)) throw new Error("Catalogue invalide.");
    const models = [
      ...new Set(
        result.data.flatMap((item) =>
          typeof item?.id === "string" &&
          modelPattern.test(item.id) &&
          modelPattern.test(prefix + item.id)
            ? [prefix + item.id]
            : [],
        ),
      ),
    ];
    return { connected: true, models, enabled };
  } catch {
    return { connected: false, models: [] as string[], enabled };
  }
}
type Message = { role: string; content: string };
type Options = { temperature?: number; top_p?: number; num_predict?: number };
type Completion = {
  choices?: {
    delta?: { content?: string | null };
    message?: { content?: string | null };
    finish_reason?: string | null;
  }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  error?: { message?: string };
};
function counts(data: Completion) {
  return {
    prompt_eval_count: data.usage?.prompt_tokens,
    eval_count: data.usage?.completion_tokens,
  };
}
function normalizeStream(source: ReadableStream<Uint8Array>, model: string) {
  const reader = source.getReader();
  const decoder = new TextDecoder(),
    encoder = new TextEncoder();
  let buffer = "",
    reason: string | null = null,
    usage: Partial<ReturnType<typeof counts>> = {};
  let completed = false;
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        while (!completed) {
          const index = buffer.indexOf("\n");
          if (index < 0) {
            const chunk = await reader.read();
            if (chunk.done) {
              buffer += decoder.decode();
              if (buffer.trim()) buffer += "\n";
              else {
                controller.close();
                reader.releaseLock();
                return;
              }
            } else buffer += decoder.decode(chunk.value, { stream: true });
            continue;
          }
          const line = buffer.slice(0, index).trim();
          buffer = buffer.slice(index + 1);
          if (!line.startsWith("data:")) continue;
          const payload = line.slice(5).trim();
          if (payload === "[DONE]") {
            completed = true;
            if (reason === "stop" || reason === "length")
              controller.enqueue(
                encoder.encode(
                  JSON.stringify({
                    model,
                    done: true,
                    done_reason: reason,
                    ...usage,
                  }) + "\n",
                ),
              );
            await reader.cancel().catch(() => {});
            reader.releaseLock();
            controller.close();
            return;
          }
          const item = JSON.parse(payload) as Completion;
          if (item.error)
            throw new Error("Le moteur local a interrompu la génération.");
          if (item.usage) usage = counts(item);
          const choice = item.choices?.[0];
          if (choice?.finish_reason) reason = choice.finish_reason;
          if (
            typeof choice?.delta?.content === "string" &&
            choice.delta.content
          ) {
            controller.enqueue(
              encoder.encode(
                JSON.stringify({
                  model,
                  message: { content: choice.delta.content },
                  done: false,
                }) + "\n",
              ),
            );
            return;
          }
        }
      } catch (error) {
        controller.error(error);
        await reader.cancel().catch(() => {});
        reader.releaseLock();
      }
    },
    async cancel(reason) {
      try {
        await reader.cancel(reason);
      } finally {
        reader.releaseLock();
      }
    },
  });
}

export async function localChat(
  model: string,
  init: RequestInit,
): Promise<Response> {
  if (
    !enabled ||
    !modelPattern.test(model) ||
    !modelPattern.test(model.slice(prefix.length))
  )
    throw new Error("Modèle local invalide ou moteur désactivé.");
  const body = JSON.parse(String(init.body)) as {
    messages: Message[];
    stream: boolean;
    options: Options;
    format?: Record<string, unknown>;
  };
  const response = await managedRequest(init, async () => {
    try {
      return await fetch(`${baseUrl()}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: init.signal,
        redirect: "error",
        body: JSON.stringify({
          model: model.slice(prefix.length),
          messages: body.messages,
          stream: body.stream,
          temperature: body.options.temperature,
          top_p: body.options.top_p,
          max_tokens: body.options.num_predict,
          ...(body.format
            ? {
                response_format: {
                  type: "json_schema",
                  json_schema: {
                    name: "simchat_result",
                    schema: body.format,
                    strict: true,
                  },
                },
              }
            : {}),
        }),
      });
    } catch (error) {
      if (init.signal?.aborted) throw error;
      throw new Error(
        "Serveur IA local inaccessible. Démarre son serveur HTTP et vérifie SIMCHAT_LOCAL_API_URL.",
      );
    }
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(
      `Moteur local HTTP ${response.status}. Vérifie que le modèle est chargé et compatible avec la génération demandée.`,
    );
  }
  if (body.stream) {
    if (!response.body) throw new Error("Le moteur local a répondu sans flux.");
    return new Response(normalizeStream(response.body, model));
  }
  const data = (await response.json()) as Completion;
  const choice = data.choices?.[0];
  if (!choice || data.error)
    throw new Error("Réponse du moteur local invalide.");
  return Response.json({
    model,
    message: { content: choice.message?.content ?? "" },
    done: choice.finish_reason === "stop" || choice.finish_reason === "length",
    done_reason: choice.finish_reason,
    ...counts(data),
  });
}
