import { useEffect, useState } from "react";
import { api, request } from "./api";
import { ContradictionPanel } from "./ContradictionPanel";
type Memory = {
  id: number;
  kind: string;
  content: string;
  importance: number;
  status: string;
  stale: boolean;
  related: { id: number; content: string }[];
  sources: { id: number; author: string; excerpt: string }[];
  reviews: {
    decision: string;
    previousContent: string;
    resultingContent: string;
    reviewedAt: string;
  }[];
};
type Data = { remaining: number; memories: Memory[] };
const labels: Record<string, string> = {
  fact: "Fait",
  belief: "Croyance",
  event: "Événement",
  promise: "Promesse",
  preference: "Préférence",
  pending: "À valider",
  accepted: "Validé",
  corrected: "Corrigé",
  rejected: "Refusé",
  archived: "Archivé",
};
export function SecondaryLearning({
  conversationId,
  actorId,
  model,
  disabled,
}: {
  conversationId: number;
  actorId: number;
  model: string;
  disabled: boolean;
}) {
  const [data, setData] = useState<Data | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [editing, setEditing] = useState<number | null>(null),
    [draft, setDraft] = useState(""),
    [history, setHistory] = useState(false);
  const path = `/api/conversations/${conversationId}/secondary-cast/${actorId}/memories`;
  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    let loading = false;
    const refresh = () => {
      if (loading || busy) return;
      loading = true;
      return api<Data>(path, { signal: controller.signal })
        .then((d) => {
          if (alive) {
            setData(d);
          }
        })
        .catch((e) => {
          if (alive) setError(e.message);
        })
        .finally(() => {
          loading = false;
        });
    };
    void refresh();
    const timer = setInterval(() => {
      if (!busy) void refresh();
    }, 15000);
    return () => {
      alive = false;
      controller.abort();
      clearInterval(timer);
    };
  }, [path, busy]);
  async function write(suffix: string, body: unknown) {
    setBusy(true);
    setError("");
    try {
      const d = await request<Data>(path + suffix, body);
      setData(d);
      setEditing(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const pending = data?.memories.filter((m) => m.status === "pending") ?? [];
  const valid =
    data?.memories.filter(
      (m) => ["accepted", "corrected"].includes(m.status) && !m.stale,
    ) ?? [];
  const shown =
    data?.memories.filter(
      (m) =>
        history ||
        m.status === "pending" ||
        ["accepted", "corrected"].includes(m.status),
    ) ?? [];
  return (
    <div className="secondary-learning">
      <div className="secondary-cast-heading">
        <div>
          <strong>Mémoire individuelle</strong>
          <p className="muted">
            {valid.length} validé(s) · {pending.length} à valider ·{" "}
            {data?.remaining ?? 0} messages à analyser
          </p>
        </div>
        <button
          type="button"
          className="secondary"
          disabled={disabled || busy || !data?.remaining || !!pending.length}
          onClick={() => void write("/propose", model ? { model } : {})}
        >
          {busy ? "Traitement…" : "Analyser les échanges"}
        </button>
      </div>
      <p className="muted">
        Les souvenirs ne sont accessibles qu’à ce personnage. L’analyse peut
        aussi se faire en arrière-plan.
      </p>
      <ContradictionPanel
        key={`${conversationId}-${actorId}`}
        conversationId={conversationId}
        actorId={actorId}
        model={model}
        disabled={disabled || busy}
        onChanged={() => {
          void api<Data>(path)
            .then(setData)
            .catch(() => {});
        }}
      />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!shown.length && (
        <p className="muted">Aucun souvenir individuel à afficher.</p>
      )}
      {shown.map((m) => (
        <article className="secondary-learning-memory" key={m.id}>
          <small>
            {labels[m.kind]} · {labels[m.status]} · Importance {m.importance}/5
            {m.stale ? " · Sources modifiées, exclu du chat" : ""}
          </small>
          <p>{m.content}</p>
          {!!m.related.length && (
            <details>
              <summary>
                Souvenirs proches à comparer ({m.related.length})
              </summary>
              <p className="muted">
                Vérifie si ces faits se complètent ou se contredisent. Aucun
                remplacement automatique.
              </p>
              {m.related.map((r) => (
                <p key={r.id}>{r.content}</p>
              ))}
            </details>
          )}
          <details>
            <summary>
              Sources ({m.sources.length}) et historique ({m.reviews.length})
            </summary>
            {m.sources.map((s) => (
              <blockquote key={s.id}>
                {s.author} · message #{s.id}
                <p>{s.excerpt}</p>
              </blockquote>
            ))}
            {m.reviews.map((r, i) => (
              <p key={i}>
                {labels[r.decision]} · {r.reviewedAt}
                <br />
                {r.previousContent !== r.resultingContent
                  ? `${r.previousContent} → ${r.resultingContent}`
                  : r.resultingContent}
              </p>
            ))}
          </details>
          {editing === m.id ? (
            <div>
              <textarea
                maxLength={500}
                rows={3}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
              />
              <button
                type="button"
                disabled={disabled || busy || !draft.trim()}
                onClick={() =>
                  void write(`/${m.id}/review`, {
                    decision: "corrected",
                    content: draft,
                  })
                }
              >
                Valider la correction
              </button>
              <button
                type="button"
                className="secondary"
                onClick={() => setEditing(null)}
              >
                Annuler
              </button>
            </div>
          ) : (
            <div className="secondary-cast-heading">
              {m.status === "pending" && !m.stale && (
                <button
                  type="button"
                  disabled={disabled || busy}
                  onClick={() =>
                    void write(`/${m.id}/review`, { decision: "accepted" })
                  }
                >
                  Accepter
                </button>
              )}
              {["pending", "accepted", "corrected"].includes(m.status) &&
                !m.stale && (
                  <button
                    type="button"
                    className="secondary"
                    disabled={disabled || busy}
                    onClick={() => {
                      setEditing(m.id);
                      setDraft(m.content);
                    }}
                  >
                    Corriger
                  </button>
                )}
              {m.status === "pending" && (
                <button
                  type="button"
                  className="secondary"
                  disabled={disabled || busy}
                  onClick={() =>
                    void write(`/${m.id}/review`, { decision: "rejected" })
                  }
                >
                  Refuser
                </button>
              )}
              {["accepted", "corrected"].includes(m.status) && (
                <button
                  type="button"
                  className="secondary"
                  disabled={disabled || busy}
                  onClick={() =>
                    void write(`/${m.id}/review`, { decision: "archived" })
                  }
                >
                  Archiver
                </button>
              )}
            </div>
          )}
        </article>
      ))}
      <button
        type="button"
        className="secondary"
        onClick={() => setHistory(!history)}
      >
        {history
          ? "Masquer les refus et archives"
          : "Voir aussi les refus et archives"}
      </button>
    </div>
  );
}
