import { useEffect, useState } from "react";
import { api, request } from "./api";
type Snapshot = {
  id: number;
  title: string;
  content: string;
  date: string | null;
  status: string;
  historical?: boolean;
  chapterTitle?: string;
  acquiredStoryTime?: string | null;
  sources: { id: number; excerpt: string }[];
};
type Report = {
  id: number;
  left: Snapshot;
  right: Snapshot;
  classification: string;
  category: string;
  severity: number;
  explanation: string;
  suggestion: string;
  decision: string | null;
  stale: boolean;
};
type Data = { hasMore: boolean; checkedCount: number; reports: Report[] };
const labels: Record<string, string> = {
  contradiction: "Contradiction possible",
  evolution: "Évolution possible",
  uncertain: "À éclaircir",
  timeline: "Chronologie",
  fact: "Faits",
  personality: "Personnalité",
  relationship: "Relation",
  scene: "Scène",
  intent: "Intention",
  dismiss: "Écarté",
  confirm: "Confirmé",
  keep_left: "Première version conservée",
  keep_right: "Seconde version conservée",
};
export function ContradictionPanel({
  conversationId,
  actorId,
  model,
  disabled,
  onChanged,
}: {
  conversationId: number;
  actorId?: number;
  model: string;
  disabled: boolean;
  onChanged?: () => void;
}) {
  const [data, setData] = useState<Data | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [history, setHistory] = useState(false);
  const path = `/api/conversations/${conversationId}/contradictions`,
    query = actorId ? `?actorId=${actorId}` : "";
  useEffect(() => {
    const controller = new AbortController();
    let loading = false;
    const refresh = async () => {
      if (busy || loading) return;
      loading = true;
      try {
        const d = await api<Data>(path + query, { signal: controller.signal });
        if (!controller.signal.aborted) setData(d);
      } catch (e) {
        if (!controller.signal.aborted) setError((e as Error).message);
      } finally {
        loading = false;
      }
    };
    void refresh();
    const timer = setInterval(() => void refresh(), 15000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [path, query, busy]);
  async function write(suffix: string, body: unknown) {
    setBusy(true);
    setError("");
    try {
      setData(await request<Data>(path + suffix + query, body));
      onChanged?.();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const active =
    data?.reports.filter(
      (r) => !r.stale && (!r.decision || r.decision === "confirm"),
    ) ?? [];
  return (
    <section className="contradiction-panel">
      <div className="secondary-cast-heading">
        <div>
          <strong>Contradictions et évolutions</strong>
          <p className="muted">
            {active.length} à examiner · {data?.checkedCount ?? 0} comparaisons
            effectuées
          </p>
        </div>
        <button
          type="button"
          className="secondary"
          disabled={disabled || busy || !data?.hasMore}
          onClick={() => void write("/analyze", model ? { model } : {})}
        >
          {busy ? "Analyse…" : "Comparer les souvenirs"}
        </button>
      </div>
      <p className="muted">
        Les divergences sont des pistes à vérifier, pas des corrections
        automatiques. L’analyse se fait aussi pendant les longues pauses.
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {(history ? (data?.reports ?? []) : active).map((r) => (
        <article key={r.id} className="secondary-learning-memory">
          <small>
            {labels[r.classification]} · {labels[r.category]} · Gravité{" "}
            {r.severity}/5{r.decision ? ` · ${labels[r.decision]}` : ""}
            {r.stale ? " · Versions modifiées ou archivées" : ""}
          </small>
          <p>{r.explanation}</p>
          <div className="contradiction-pair">
            {[r.left, r.right].map((s, i) => (
              <div key={s.id}>
                <strong>
                  {i === 0 ? "A" : "B"} · {s.title || `Souvenir #${s.id}`}
                </strong>
                <p>{s.content}</p>
                {s.historical && (
                  <p className="muted">
                    Scène antérieure · {s.chapterTitle} (lecture seule)
                  </p>
                )}
                {s.acquiredStoryTime && (
                  <p className="muted">
                    Connu depuis {s.acquiredStoryTime.replace("T", " · ")}
                  </p>
                )}
                {s.date && <small>Événement : {s.date}</small>}
                <details>
                  <summary>Sources ({s.sources.length})</summary>
                  {s.sources.map((source) => (
                    <blockquote key={source.id}>
                      #{source.id} — {source.excerpt || "Extrait non public"}
                    </blockquote>
                  ))}
                </details>
              </div>
            ))}
          </div>
          {r.suggestion && <p className="muted">{r.suggestion}</p>}
          {!r.stale && (!r.decision || r.decision === "confirm") && (
            <div className="contradiction-actions">
              {!r.decision && (
                <button
                  type="button"
                  className="secondary"
                  disabled={busy || disabled}
                  onClick={() =>
                    void write(`/${r.id}/review`, { decision: "confirm" })
                  }
                >
                  Confirmer
                </button>
              )}
              <button
                type="button"
                className="secondary"
                disabled={busy || disabled}
                onClick={() =>
                  void write(`/${r.id}/review`, { decision: "dismiss" })
                }
              >
                Conserver les deux
              </button>
              {(["keep_left", "keep_right"] as const).map((decision, i) => (
                <button
                  key={decision}
                  type="button"
                  className="secondary"
                  disabled={
                    busy ||
                    disabled ||
                    (i === 0 ? r.right.historical : r.left.historical)
                  }
                  onClick={() => {
                    if (
                      window.confirm(
                        `Conserver ${i ? "B" : "A"} et retirer l’autre souvenir du contexte ? Une proposition non validée restera à valider.`,
                      )
                    )
                      void write(`/${r.id}/review`, { decision });
                  }}
                >
                  Conserver {i ? "B" : "A"}
                </button>
              ))}
            </div>
          )}
        </article>
      ))}
      {!active.length && !history && (
        <p className="muted">Aucune divergence à examiner pour le moment.</p>
      )}
      <button
        type="button"
        className="secondary"
        onClick={() => setHistory((v) => !v)}
      >
        {history ? "Masquer l’historique" : "Historique des rapports"}
      </button>
    </section>
  );
}
