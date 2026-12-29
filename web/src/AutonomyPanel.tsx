import { useEffect, useState } from "react";
import type { AutonomyContext, AutonomyLevel } from "../../src/chat/autonomy";

const levels: { value: AutonomyLevel; label: string; description: string }[] = [
  {
    value: "quiet",
    label: "Discret",
    description: "Suit le rythme de la scène, sans relance programmée.",
  },
  {
    value: "balanced",
    label: "Naturel",
    description: "Des initiatives ponctuelles, sans forcer l’histoire.",
  },
  {
    value: "proactive",
    label: "Entreprenant",
    description:
      "Plus d’occasions, de propositions et de décisions personnelles.",
  },
];
export function AutonomyPanel({
  conversationId,
  disabled,
}: {
  conversationId: number;
  disabled: boolean;
}) {
  const [data, setData] = useState<AutonomyContext | null>(null);
  const [level, setLevel] = useState<AutonomyLevel>("balanced"),
    [storyTime, setStoryTime] = useState("");
  const [title, setTitle] = useState(""),
    [description, setDescription] = useState(""),
    [due, setDue] = useState(""),
    [type, setType] = useState("goal");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const path = `/api/conversations/${conversationId}/autonomy`;
  useEffect(() => {
    let active = true;
    fetch(path)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw Error(d.error);
        return d as AutonomyContext;
      })
      .then((d) => {
        if (active) {
          setData(d);
          setLevel(d.level);
          setStoryTime(d.storyTime);
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [path]);
  async function write(body: unknown) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const r = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      setData(d);
      setNotice("Enregistré.");
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  const locked = disabled || busy || !data;
  return (
    <section className="memory-card autonomy-panel">
      <h3>Autonomie du personnage</h3>
      <p className="muted">
        Donne-lui sa propre vie, sans contrôler ses réactions. Ses initiatives
        respectent la scène et la personnalité.
      </p>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="notice">
          {notice}
        </p>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void write({ action: "settings", level, storyTime });
        }}
      >
        <fieldset disabled={locked}>
          <legend>Rythme des initiatives</legend>
          <div className="autonomy-levels">
            {levels.map((item) => (
              <label
                key={item.value}
                className={
                  level === item.value
                    ? "autonomy-level selected"
                    : "autonomy-level"
                }
              >
                <input
                  type="radio"
                  name="autonomy-level"
                  value={item.value}
                  checked={level === item.value}
                  onChange={() => setLevel(item.value)}
                />
                <span>
                  <strong>{item.label}</strong>
                  <small>{item.description}</small>
                </span>
              </label>
            ))}
          </div>
          <label className="character-field">
            Date et heure de l’histoire (facultatif)
            <input
              type="datetime-local"
              value={storyTime}
              onChange={(e) => setStoryTime(e.target.value)}
            />
            <small className="muted">
              Le temps fictif ne progresse pas avec l’horloge de ton PC.
              Modifie-le lorsque l’histoire avance.
            </small>
          </label>
          <button
            className="secondary"
            disabled={
              locked || (data?.level === level && data.storyTime === storyTime)
            }
          >
            Enregistrer le rythme
          </button>
        </fieldset>
      </form>
      <details className="autonomy-threads">
        <summary>Projets et engagements ({data?.threads.length ?? 0})</summary>
        <p className="muted">
          Les projets restent ouverts jusqu’à ce que tu les clôtures ; une date
          atteinte ne signifie pas qu’un événement a eu lieu.
        </p>
        {data?.threads.map((t) => (
          <div className="autonomy-thread" key={t.id}>
            <div>
              <strong>{t.title}</strong>
              {t.due && (
                <small>
                  {" "}
                  · {t.due.replace("T", " ")}
                  {data.storyTime && t.due <= data.storyTime
                    ? " · À reprendre"
                    : ""}
                </small>
              )}
              <p>{t.description}</p>
            </div>
            <div className="actions">
              <button
                className="secondary"
                disabled={locked}
                onClick={() =>
                  void write({
                    action: "resolve",
                    id: t.id,
                    status: "completed",
                  })
                }
              >
                Terminé
              </button>
              <button
                className="text-button"
                disabled={locked}
                onClick={() =>
                  void write({
                    action: "resolve",
                    id: t.id,
                    status: "cancelled",
                  })
                }
              >
                Annuler
              </button>
            </div>
          </div>
        ))}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (await write({ action: "add", title, description, due, type })) {
              setTitle("");
              setDescription("");
              setDue("");
            }
          }}
        >
          <fieldset disabled={locked}>
            <legend>Nouveau repère</legend>
            <div className="autonomy-form-grid">
              <label className="character-field">
                Intitulé
                <input
                  required
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Répétition avec le groupe"
                />
              </label>
              <label className="character-field">
                Type
                <select value={type} onChange={(e) => setType(e.target.value)}>
                  <option value="goal">Objectif personnel</option>
                  <option value="plan">Projet</option>
                  <option value="promise">Engagement</option>
                  <option value="event">Événement</option>
                </select>
              </label>
            </div>
            <label className="character-field">
              Détail
              <textarea
                maxLength={300}
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </label>
            <label className="character-field">
              Échéance fictive (facultatif)
              <input
                type="datetime-local"
                value={due}
                onChange={(e) => setDue(e.target.value)}
              />
            </label>
            <button className="secondary" disabled={locked || !title.trim()}>
              Ajouter le projet
            </button>
          </fieldset>
        </form>
      </details>
    </section>
  );
}
