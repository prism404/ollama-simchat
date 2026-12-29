export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init);
  let data: unknown;
  try {
    data = await response.json();
  } catch (error) {
    if (init?.signal?.aborted) throw error;
    throw new Error(
      response.ok
        ? "Réponse inattendue du serveur."
        : `La requête a échoué (HTTP ${response.status}).`,
    );
  }
  if (!response.ok) {
    const message =
      typeof data === "object" &&
      data !== null &&
      "error" in data &&
      typeof data.error === "string"
        ? data.error
        : "La requête a échoué.";
    throw new Error(message);
  }
  return data as T;
}
export const post = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify(body),
});
export function request<T>(path: string, body?: unknown): Promise<T> {
  return api<T>(path, body === undefined ? undefined : post(body));
}
