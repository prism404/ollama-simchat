import { useEffect, useState } from "react";
import { SecondaryLearning } from "./SecondaryLearning";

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
    [show, setShow] = useState(false);
  const path = `/api/conversations/${conversationId}/secondary-cast`;
  useEffect(() => {
    let active = true;
    fetch(path)
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw Error(data.error);
        if (active) setActors(data.actors);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [path]);
  async function save(body: unknown) {
    setBusy(true);
    setError("");
    try {
      const r = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await r.json();
      if (!r.ok) throw Error(data.error);
      setActors(data.actors);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="secondary-cast-panel">
      <div className="secondary-cast-heading">
        <div>
          <h2>Personnages secondaires</h2>
          <p className="muted">
            Leur présence et leurs connaissances restent propres à cette
            histoire.
          </p>
        </div>
        <button
          type="button"
          className="secondary"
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
      {actors
        .filter((a) => !a.archived)
        .map((a) => (
          <div key={a.id}>
            <div className="secondary-cast-row">
              <div>
                <strong>{a.name}</strong>
                <p className="muted">{a.publicRole || "Rôle non renseigné"}</p>
              </div>
              <label>
                <input
                  type="checkbox"
                  checked={a.presentSince !== null}
                  disabled={disabled || busy}
                  onChange={(e) =>
                    void save({ id: a.id, present: e.target.checked })
                  }
                />{" "}
                Dans la scène
              </label>
              <button
                type="button"
                className="secondary"
                disabled={disabled || busy}
                onClick={() =>
                  setLearningActor(learningActor === a.id ? null : a.id)
                }
                aria-expanded={learningActor === a.id}
              >
                Souvenirs
              </button>
              <button
                type="button"
                className="secondary"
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
                Modifier
              </button>
              <button
                type="button"
                className="secondary"
                disabled={disabled || busy}
                onClick={() => void save({ id: a.id, archived: true })}
              >
                Archiver
              </button>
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
      {show && (
        <form
          className="character-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await save({ ...form, ...(editing ? { id: editing } : {}) })) {
              setShow(false);
              setEditing(null);
              setForm(empty);
            }
          }}
        >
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
              onChange={(e) => setForm({ ...form, publicRole: e.target.value })}
            />
          </label>
          <label>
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
              rows={4}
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
          <button disabled={disabled || busy} type="submit">
            Enregistrer
          </button>
        </form>
      )}
      {!!actors.filter((a) => a.archived).length && (
        <details>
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
