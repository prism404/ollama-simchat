import { useEffect, useState } from "react";
import { SUMMARY_MAX_CHARS } from "../../src/memory/summary-limits";

type Summary = {
  id: number;
  version: number;
  content: string;
  status: string;
  fromSequence: number;
  throughSequence: number;
  messageCount: number;
  createdAt: string;
};
type State = {
  active: Summary | null;
  pending:
    | (Summary & {
        stale: boolean;
        previousContent: string | null;
        sources: {
          id: number;
          sequence: number;
          sender: string;
          content: string;
        }[];
      })
    | null;
  history: Summary[];
  remainingMessages: number;
  invalidated: boolean;
};
const labels: Record<string, string> = {
  proposed: "À valider",
  approved: "Validée",
  corrected: "Corrigée",
  rejected: "Refusée",
  superseded: "Version d’origine",
};
export function StorySummary({
  conversationId,
  model,
  disabled,
  onBusy,
}: {
  conversationId: number;
  model: string;
  disabled: boolean;
  onBusy: (busy: boolean) => void;
}) {
  const [state, setState] = useState<State | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const path = `/api/conversations/${conversationId}/summaries`;
  async function request(suffix = "", body?: unknown) {
    const response = await fetch(
      path + suffix,
      body === undefined
        ? undefined
        : {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          },
    );
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    return data as State;
  }
  useEffect(() => {
    let active = true;
    void request()
      .then((data) => {
        if (active) {
          setState(data);
          setDraft(data.pending?.content ?? "");
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [path]);
  async function run(suffix = "", body?: unknown) {
    setBusy(true);
    onBusy(true);
    setError("");
    try {
      const data = await request(suffix, body);
      setState(data);
      setDraft(data.pending?.content ?? "");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }
  const pending = state?.pending;
  const locked = busy || disabled;
  return (
    <section
      className="story-summary-panel memory-card"
      aria-label="Synthèses de l’histoire"
    >
      <div className="story-summary-header">
        <div>
          <span className="eyebrow">MÉMOIRE DE CONTINUITÉ</span>
          <h2>Synthèses des échanges</h2>
          <p className="muted">
            L’IA résume les anciens messages par lots. Rien n’entre dans la
            mémoire sans ta validation. Une proposition peut aussi être préparée
            en arrière-plan lors d’une pause, au plus une fois par semaine.
          </p>
        </div>
        <button
          className="secondary"
          disabled={locked || !!pending}
          onClick={() => void run()}
          title="Actualiser le nombre de messages"
        >
          ↻ Actualiser
        </button>
      </div>
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      {state && (
        <>
          <div className="story-summary-stats">
            <div>
              <small>Ancien historique restant</small>
              <strong>{state.remainingMessages} message(s)</strong>
            </div>
            <div>
              <small>Synthèse active</small>
              <strong>
                {state.active
                  ? `Version ${state.active.version} · jusqu’au n°${state.active.throughSequence}`
                  : "Aucune"}
              </strong>
            </div>
          </div>
          {state.invalidated && (
            <p className="error">
              Une correction d’un ancien message a rendu la dernière synthèse
              obsolète. Elle n’est plus injectée ; une nouvelle analyse
              repartira du début.
            </p>
          )}
          {pending ? (
            <div className="summary-review">
              <h3>Proposition · version {pending.version}</h3>
              <p className="muted">
                {pending.messageCount} nouveau(x) message(s) analysé(s), du n°
                {pending.fromSequence} au n°{pending.throughSequence}. Vérifie
                les faits avant de valider.
              </p>
              {pending.stale && (
                <p className="error">
                  Les sources ont changé. Refuse cette proposition puis relance
                  une analyse.
                </p>
              )}
              <label className="character-field">
                Synthèse proposée
                <textarea
                  rows={9}
                  maxLength={SUMMARY_MAX_CHARS}
                  value={draft}
                  disabled={locked || pending.stale}
                  onChange={(event) => setDraft(event.target.value)}
                />
              </label>
              <small className="muted">
                {draft.length} / {SUMMARY_MAX_CHARS} caractères
              </small>
              {pending.previousContent && (
                <details>
                  <summary>Comparer avec la synthèse précédente</summary>
                  <p className="preserve">{pending.previousContent}</p>
                </details>
              )}
              <details>
                <summary>
                  Vérifier les messages sources ({pending.sources.length})
                </summary>
                <div className="summary-source-list">
                  {pending.sources.map((source) => (
                    <div key={source.id}>
                      <small>
                        #{source.sequence} ·{" "}
                        {source.sender === "persona"
                          ? "Persona"
                          : source.sender === "character"
                            ? "Personnage"
                            : "Narration"}
                      </small>
                      <p className="preserve">{source.content}</p>
                    </div>
                  ))}
                </div>
              </details>
              <div className="summary-actions">
                <button
                  disabled={locked || pending.stale || !draft.trim()}
                  onClick={() =>
                    void run(
                      `/${pending.id}/review`,
                      draft.trim() === pending.content
                        ? { decision: "accept" }
                        : { decision: "correct", content: draft },
                    )
                  }
                >
                  {draft.trim() === pending.content
                    ? "Accepter"
                    : "Valider la correction"}
                </button>
                <button
                  className="secondary"
                  disabled={locked}
                  onClick={() =>
                    void run(`/${pending.id}/review`, { decision: "reject" })
                  }
                >
                  Refuser
                </button>
              </div>
            </div>
          ) : (
            <div className="summary-actions">
              <button
                disabled={locked || state.remainingMessages === 0}
                onClick={() => void run("/propose", model ? { model } : {})}
              >
                {busy ? "Analyse en cours…" : "Proposer une synthèse"}
              </button>
              <small className="muted">
                {state.remainingMessages
                  ? "Un seul appel Ollama par lot. Les 12 derniers messages restent disponibles directement."
                  : "Aucun ancien message à synthétiser pour le moment."}
              </small>
            </div>
          )}
          {state.active && (
            <details>
              <summary>Synthèse actuellement utilisée</summary>
              <p className="preserve">{state.active.content}</p>
            </details>
          )}
          {state.history.length > 0 && (
            <details>
              <summary>
                Historique des versions ({state.history.length})
              </summary>
              {state.history.map((item) => (
                <details className="summary-history-item" key={item.id}>
                  <summary>
                    Version {item.version} ·{" "}
                    {labels[item.status] ?? item.status} · n°
                    {item.throughSequence}
                  </summary>
                  <p className="preserve">{item.content}</p>
                </details>
              ))}
            </details>
          )}
        </>
      )}
    </section>
  );
}
