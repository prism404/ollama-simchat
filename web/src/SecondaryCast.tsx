import { useEffect, useState } from "react";
import { SecondaryLearning } from "./SecondaryLearning";
import { request } from "./api";

export type SecondaryActor = {
  id: number;
  name: string;
  publicRole: string;
  personality: string;
  privateKnowledge: string;
  mainKnowledge: string;
  presentSince: number | null;
  archived: number;
};
const empty = {
  name: "",
  publicRole: "",
  personality: "",
  privateKnowledge: "",
  mainKnowledge: "",
};
function CastIcon({ action }: { action: "memory" | "edit" | "archive" }) {
  const paths = {
    memory: "M6 4h12v17l-6-4-6 4z",
    edit: "m14 5 5 5M4 20l5-1L20 8l-5-5L4 14z",
    archive: "M4 4h16v5H4zM6 9v11h12V9m-8 4h4",
  };
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[action]} />
    </svg>
  );
}
export function SecondaryCast({
  conversationId,
  disabled,
  model = "",
}: {
  conversationId: number;
  disabled: boolean;
  model?: string;
}) {
  const [actors, setActors] = useState<SecondaryActor[]>([]);
  const [learningActor, setLearningActor] = useState<number | null>(null);
  const [form, setForm] = useState(empty),
    [editing, setEditing] = useState<number | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [show, setShow] = useState(false),
    [loading, setLoading] = useState(true);
  const path = `/api/conversations/${conversationId}/secondary-cast`;
  useEffect(() => {
    let active = true;
    request<{ actors: SecondaryActor[] }>(path)
      .then((data) => {
        if (active) setActors(data.actors);
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [path]);
  async function save(body: unknown) {
    setBusy(true);
    setError("");
    try {
      const data = await request<{ actors: SecondaryActor[] }>(path, body);
      setActors(data.actors);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  const activeActors = actors.filter((a) => !a.archived);
  const presentCount = activeActors.filter(
    (a) => a.presentSince !== null,
  ).length;
  return (
    <section className="secondary-cast-panel">
      <div className="secondary-cast-heading">
        <div>
          <h2>Personnages secondaires</h2>
          <p className="muted">
            {activeActors.length} personnage(s) · {presentCount} dans la scène
          </p>
        </div>
        <button
          type="button"
          className={show ? "secondary" : ""}
          disabled={disabled || busy}
          onClick={() => {
            setEditing(null);
            setForm(empty);
            setShow(!show);
          }}
        >
          {show ? "Fermer" : "+ Ajouter"}
        </button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {loading && (
        <p className="muted" role="status">
          Chargement…
        </p>
      )}
      {!loading && !error && !activeActors.length && !show && (
        <div className="cast-empty">
          <strong>Une histoire à plusieurs</strong>
          <p>
            Ajoute un collègue, un ami ou un proche, puis indique quand il
            rejoint la scène.
          </p>
        </div>
      )}
      <div className="secondary-cast-grid">
        {activeActors.map((a) => (
          <div
            className={
              learningActor === a.id
                ? "secondary-cast-item expanded"
                : "secondary-cast-item"
            }
            key={a.id}
          >
            <div className="secondary-cast-row">
              <div className="cast-identity">
                <span className="cast-avatar" aria-hidden="true">
                  {Array.from(a.name.trim())[0]?.toUpperCase() || "?"}
                </span>
                <div>
                  <strong>{a.name}</strong>
                  <p className="muted">
                    {a.publicRole || "Rôle non renseigné"}
                  </p>
                </div>
              </div>
              <div className="cast-card-footer">
                <label
                  className="cast-presence"
                  data-present={a.presentSince !== null}
                >
                  <input
                    type="checkbox"
                    checked={a.presentSince !== null}
                    disabled={disabled || busy}
                    onChange={(e) =>
                      void save({ id: a.id, present: e.target.checked })
                    }
                  />{" "}
                  {a.presentSince !== null ? "Dans la scène" : "Absent"}
                </label>
                <div className="cast-actions">
                  <button
                    type="button"
                    className="secondary cast-icon-button"
                    title="Souvenirs"
                    aria-label={`Souvenirs de ${a.name}`}
                    disabled={disabled || busy}
                    onClick={() =>
                      setLearningActor(learningActor === a.id ? null : a.id)
                    }
                    aria-expanded={learningActor === a.id}
                  >
                    <CastIcon action="memory" />
                  </button>
                  <button
                    type="button"
                    className="secondary cast-icon-button"
                    title="Modifier"
                    aria-label={`Modifier ${a.name}`}
                    disabled={disabled || busy}
                    onClick={() => {
                      setEditing(a.id);
                      setForm({
                        name: a.name,
                        publicRole: a.publicRole,
                        personality: a.personality,
                        privateKnowledge: a.privateKnowledge,
                        mainKnowledge: a.mainKnowledge,
                      });
                      setShow(true);
                    }}
                  >
                    <CastIcon action="edit" />
                  </button>
                  <button
                    type="button"
                    className="secondary cast-icon-button"
                    title="Archiver"
                    aria-label={`Archiver ${a.name}`}
                    disabled={disabled || busy}
                    onClick={() => void save({ id: a.id, archived: true })}
                  >
                    <CastIcon action="archive" />
                  </button>
                </div>
              </div>
            </div>
            {learningActor === a.id && (
              <SecondaryLearning
                key={a.id}
                conversationId={conversationId}
                actorId={a.id}
                model={model}
                disabled={disabled || busy}
              />
            )}
          </div>
        ))}
      </div>
      {show && (
        <form
          className="character-form cast-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await save({ ...form, ...(editing ? { id: editing } : {}) })) {
              setShow(false);
              setEditing(null);
              setForm(empty);
            }
          }}
        >
          <fieldset disabled={disabled || busy}>
            <legend>
              {editing
                ? "Modifier le personnage secondaire"
                : "Nouveau personnage secondaire"}
            </legend>
            <div className="story-fields-grid">
              <label>
                Nom *
                <input
                  required
                  maxLength={80}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </label>
              <label>
                Rôle public (connu du personnage principal)
                <input
                  maxLength={300}
                  value={form.publicRole}
                  onChange={(e) =>
                    setForm({ ...form, publicRole: e.target.value })
                  }
                />
              </label>
              <label className="story-field-wide">
                Personnalité du secondaire
                <textarea
                  rows={3}
                  maxLength={800}
                  value={form.personality}
                  onChange={(e) =>
                    setForm({ ...form, personality: e.target.value })
                  }
                />
              </label>
              <label>
                Ce qu’il sait · privé
                <textarea
                  rows={3}
                  maxLength={1500}
                  placeholder="Ses informations, secrets et croyances. Non transmis au principal."
                  value={form.privateKnowledge}
                  onChange={(e) =>
                    setForm({ ...form, privateKnowledge: e.target.value })
                  }
                />
              </label>
              <label>
                Ce que le principal sait de lui
                <textarea
                  rows={3}
                  maxLength={500}
                  value={form.mainKnowledge}
                  onChange={(e) =>
                    setForm({ ...form, mainKnowledge: e.target.value })
                  }
                />
              </label>
            </div>
            <div className="story-save-row">
              <button
                className="secondary"
                type="button"
                onClick={() => {
                  setShow(false);
                  setEditing(null);
                  setForm(empty);
                }}
              >
                Annuler
              </button>
              <button
                disabled={disabled || busy || !form.name.trim()}
                type="submit"
              >
                Enregistrer
              </button>
            </div>
          </fieldset>
        </form>
      )}
      {!!actors.filter((a) => a.archived).length && (
        <details className="cast-archive">
          <summary>Secondaires archivés</summary>
          {actors
            .filter((a) => a.archived)
            .map((a) => (
              <div className="secondary-cast-row" key={a.id}>
                {a.name}
                <button
                  className="secondary"
                  disabled={disabled || busy}
                  type="button"
                  onClick={() => void save({ id: a.id, archived: false })}
                >
                  Restaurer
                </button>
              </div>
            ))}
        </details>
      )}
      <small>
        Active la présence avant de faire intervenir un secondaire dans le chat.
        Les échanges privés et antérieurs à son arrivée ne lui sont pas
        transmis. Un saut temporel réinitialise la présence.
      </small>
    </section>
  );
}
