import { normalizeRunningModels } from "../diagnostics/metrics.ts";
import { MAX_CHAT_CONTEXT_LENGTH } from "../chat/context-budget.ts";

export const singleModelEnabled = process.env.SIMCHAT_SINGLE_MODEL !== "0";
const base = process.env.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434";
const canonical = (name: string) => {
  const last = name.slice(name.lastIndexOf("/") + 1);
  return (last.includes(":") ? name : name + ":latest").toLowerCase();
};

// All generations in this process share one lease, including streaming bodies.
// Status/health requests remain independent and never unload a model.
let tail = Promise.resolve();

export async function managedChat(
  model: string,
  init: RequestInit,
  requestFetch: typeof fetch = fetch,
  endpoint: "chat" | "embed" = "chat",
): Promise<Response> {
  return managedRequest(init, async () => {
    if (!singleModelEnabled)
      return requestFetch(`${base}/api/${endpoint}`, init);
    const list = async () => {
      const response = await requestFetch(`${base}/api/ps`, {
        signal: init.signal
          ? AbortSignal.any([init.signal, AbortSignal.timeout(5_000)])
          : AbortSignal.timeout(5_000),
      });
      if (!response.ok)
        throw new Error(
          "Impossible de vérifier les modèles chargés dans Ollama.",
        );
      return normalizeRunningModels(await response.json());
    };
    const running = endpoint === "embed" ? [] : await list();
    const current = running.find(
      (item) => canonical(item.name) === canonical(model),
    );
    const otherModels = running.filter(
      (item) => canonical(item.name) !== canonical(model),
    );
    // Reuse a larger already allocated context instead of shrinking it and
    // causing an unnecessary reload between a long chat and a short analysis.
    let generationInit = init;
    if (
      endpoint === "chat" &&
      current?.contextLength &&
      current.contextLength <= MAX_CHAT_CONTEXT_LENGTH &&
      typeof init.body === "string"
    ) {
      const body = JSON.parse(init.body);
      if (
        typeof body.options?.num_ctx === "number" &&
        body.options.num_ctx < current.contextLength
      ) {
        generationInit = {
          ...init,
          body: JSON.stringify({
            ...body,
            options: { ...body.options, num_ctx: current.contextLength },
          }),
        };
      }
    }
    for (const other of otherModels) {
      init.signal?.throwIfAborted();
      const response = await requestFetch(`${base}/api/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: init.signal
          ? AbortSignal.any([init.signal, AbortSignal.timeout(20_000)])
          : AbortSignal.timeout(20_000),
        body: JSON.stringify({
          model: other.name,
          keep_alive: 0,
          stream: false,
        }),
      });
      if (!response.ok) {
        await response.body?.cancel();
        throw new Error(
          `Impossible de libérer le modèle ${other.name}. Vérifie Ollama puis réessaie.`,
        );
      }
      await response.text();
    }
    if (
      otherModels.length &&
      (await list()).some((item) => canonical(item.name) !== canonical(model))
    )
      throw new Error(
        "Ollama conserve un autre modèle chargé. Attends sa libération avant de réessayer.",
      );
    init.signal?.throwIfAborted();
    return requestFetch(`${base}/api/${endpoint}`, generationInit);
  });
}

// Keep alternative local runtimes on the same generation lease.
export async function managedRequest(
  init: RequestInit,
  execute: () => Promise<Response>,
): Promise<Response> {
  if (!singleModelEnabled) return execute();
  const previous = tail;
  let release!: () => void;
  const lease = new Promise<void>((resolve) => {
    release = resolve;
  });
  tail = previous.then(() => lease);
  // An expired queued request must not delay its caller or overtake the
  // current owner. Its placeholder still preserves the order of the queue.
  let removeAbort = () => {};
  try {
    await Promise.race([
      previous,
      new Promise<never>((_, reject) => {
        const abort = () => reject(init.signal?.reason);
        init.signal?.addEventListener("abort", abort, { once: true });
        removeAbort = () => init.signal?.removeEventListener("abort", abort);
        if (init.signal?.aborted) abort();
      }),
    ]);
  } catch (error) {
    release();
    throw error;
  } finally {
    removeAbort();
  }
  let released = false;
  let onAbort: (() => void) | undefined;
  const finish = () => {
    if (released) return;
    released = true;
    if (onAbort) init.signal?.removeEventListener("abort", onAbort);
    release();
  };
  try {
    init.signal?.throwIfAborted();
    const response = await execute();
    if (!response.body) {
      finish();
      return response;
    }
    const reader = response.body.getReader();
    const body = new ReadableStream<Uint8Array<ArrayBuffer>>({
      start(controller) {
        onAbort = () => {
          controller.error(init.signal?.reason);
          void reader
            .cancel(init.signal?.reason)
            .catch(() => {})
            .finally(finish);
        };
        init.signal?.addEventListener("abort", onAbort, { once: true });
        if (init.signal?.aborted) onAbort();
      },
      async pull(controller) {
        try {
          const result = await reader.read();
          if (init.signal?.aborted) return;
          if (result.done) {
            controller.close();
            finish();
          } else controller.enqueue(result.value);
        } catch (error) {
          if (!init.signal?.aborted) controller.error(error);
          finish();
        }
      },
      async cancel(reason) {
        try {
          await reader.cancel(reason);
        } finally {
          finish();
        }
      },
    });
    return new Response(body, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    });
  } catch (error) {
    finish();
    throw error;
  }
}
