import { useEffect, useState } from "react";
import { api } from "./api";
type Status = { model: string; total: number; indexed: number };
export function EmbeddingPanel({
  conversationId,
  disabled,
  revision,
}: {
  conversationId: number;
  disabled: boolean;
  revision: string;
}) {
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const path = `/api/conversations/${conversationId}/embeddings`;
  useEffect(() => {
    let active = true;
    api<Status>(path)
      .then((s) => {
        if (active) setStatus(s);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [path, revision]);
  async function index() {
    setBusy(true);
    setError("");
    try {
      const data = await api<Status>(path, { method: "POST" });
      setStatus(data);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="embedding-panel memory-card">
      <div>
        <h3>Recherche sémantique</h3>
        <p className="muted">
          {status
            ? `${status.indexed} / ${status.total} souvenirs validés indexés`
            : "Vérification de l’index…"}{" "}
          · BGE-M3
        </p>
      </div>
      <button
        className="secondary"
        disabled={
          disabled || busy || !status || status.indexed === status.total
        }
        onClick={() => void index()}
      >
        {busy ? "Indexation…" : "Indexer les souvenirs"}
      </button>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <small className="muted">
        Les souvenirs non indexés restent recherchables par mots-clés. Une
        indexation traite jusqu’à 24 souvenirs.
      </small>
    </section>
  );
}
