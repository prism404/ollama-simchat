import { useEffect, useState } from "react";
import { request } from "./api";
import { useToast } from "./Toast";
import type { AutonomyContext, AutonomyLevel } from "../../src/chat/autonomy";
import {
  advanceStoryTime,
  agendaTiming,
  dueBetween,
} from "../../src/chat/autonomy";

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
  onTimeskip,
}: {
  conversationId: number;
  disabled: boolean;
  onTimeskip?: (markerId?: number) => void;
}) {
  const [data, setData] = useState<AutonomyContext | null>(null);
  const [level, setLevel] = useState<AutonomyLevel>("balanced"),
    [storyTime, setStoryTime] = useState("");
  const [title, setTitle] = useState(""),
    [description, setDescription] = useState(""),
    [due, setDue] = useState(""),
    [type, setType] = useState("goal");
  const [participants, setParticipants] = useState(""),
    [location, setLocation] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [skipMinutes, setSkipMinutes] = useState(1440),
    [skipNote, setSkipNote] = useState(""),
    [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    setNotice = useToast();
  const path = `/api/conversations/${conversationId}/autonomy`;
  useEffect(() => {
    let active = true;
    request<AutonomyContext>(path)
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
      const d = await request<AutonomyContext>(path, body);
      setData(d);
      setStoryTime(d.storyTime);
      setNotice("Enregistré.");
      return d;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  const locked = disabled || busy || !data;
  const dueCount =
    data?.threads.filter(
      (thread) => agendaTiming(thread.due, data.storyTime) === "due",
    ).length ?? 0;
  const upcomingCount =
    data?.threads.filter(
      (thread) => agendaTiming(thread.due, data.storyTime) === "upcoming",
    ).length ?? 0;
  const nextTime = advanceStoryTime(data?.storyTime ?? "", skipMinutes);
  const crossed = data
    ? dueBetween(data.threads, data.storyTime, nextTime)
    : [];
  useEffect(() => {
    setAck(false);
  }, [data, skipMinutes]);
  function resetForm() {
    setEditing(null);
    setTitle("");
    setDescription("");
    setDue("");
    setParticipants("");
    setLocation("");
    setType("goal");
  }
  return (
    <section className="memory-card autonomy-panel">
      <header className="narrative-clock">
        <div>
          <span className="narrative-kicker">Horloge narrative</span>
          <h3>
            {data
              ? data.storyTime.replace("T", " · ") || "Date non définie"
              : "Chargement…"}
          </h3>
          <p>Le temps fictif de ce récit, indépendant du temps réel.</p>
        </div>
        {data && (
          <div className="narrative-clock-stats">
            <span>
              <strong>{dueCount}</strong> À reprendre
            </span>
            <span>
              <strong>{upcomingCount}</strong> Dans les 24 h
            </span>
            <span>
              <strong>{data.threads.length}</strong> Projets ouverts
            </span>
          </div>
        )}
      </header>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <details
        className="autonomy-threads autonomy-settings"
        open={data ? !data.storyTime : undefined}
      >
        <summary>Rythme et réglages de l’histoire</summary>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const dateChanged = data?.storyTime !== storyTime;
            void write({ action: "settings", level, storyTime }).then((ok) => {
              if (ok && dateChanged) onTimeskip?.();
            });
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
                disabled={!!data?.storyTime}
                onChange={(e) => setStoryTime(e.target.value)}
              />
              <small className="muted">
                {data?.storyTime
                  ? "Date de référence enregistrée. Utilise Avancer dans le temps pour changer de scène."
                  : "Date facultative : elle s’appliquera aux nouveaux échanges, sans dater rétroactivement les anciens."}
              </small>
            </label>
            <button
              className="secondary"
              disabled={
                locked ||
                (data?.level === level && data.storyTime === storyTime)
              }
            >
              Enregistrer le rythme
            </button>
          </fieldset>
        </form>
      </details>
      <details className="autonomy-threads narrative-markers">
        <summary>Chronologie narrative ({data?.timeline?.length ?? 0})</summary>
        {!data?.timeline?.length && (
          <p className="muted">
            Aucun repère daté. Définis la date initiale ci-dessus pour
            commencer.
          </p>
        )}
        {data?.timeline?.map((marker) => (
          <div className="autonomy-thread narrative-marker" key={marker.id}>
            <div>
              <strong>
                {marker.kind === "anchor"
                  ? "Date de référence"
                  : "Saut temporel"}
              </strong>
              <p>
                {marker.from ? `${marker.from.replace("T", " ")} → ` : ""}
                {marker.to.replace("T", " ")}
              </p>
              {marker.note && <p className="muted">{marker.note}</p>}
            </div>
          </div>
        ))}
      </details>
      <details className="autonomy-threads narrative-agenda" open>
        <summary>Agenda narratif ({data?.threads.length ?? 0})</summary>
        <p className="muted">
          Les projets restent ouverts jusqu’à ce que tu les clôtures ; une date
          atteinte ne signifie pas qu’un événement a eu lieu.
        </p>
        {data && !data.threads.length && (
          <p className="narrative-empty">
            Aucun engagement ouvert. Ajoute un rendez-vous, un projet ou une
            promesse pour ne pas le perdre de vue.
          </p>
        )}
        {data?.threads.map((t) => (
          <div
            className="autonomy-thread narrative-event"
            key={t.id}
            data-timing={agendaTiming(t.due, data.storyTime)}
          >
            <div>
              <span className="narrative-event-status">
                {agendaTiming(t.due, data.storyTime) === "due"
                  ? "À reprendre"
                  : agendaTiming(t.due, data.storyTime) === "upcoming"
                    ? "Dans les 24 h"
                    : t.due
                      ? "Planifié"
                      : "Sans échéance"}
              </span>
              <strong>{t.title}</strong>
              {t.due && <small> · {t.due.replace("T", " ")}</small>}
              <p>{t.description}</p>
              {(t.participants || t.location) && (
                <small>
                  {[t.participants, t.location].filter(Boolean).join(" · ")}
                </small>
              )}
            </div>
            <div className="actions">
              <button
                type="button"
                className="text-button"
                disabled={locked}
                onClick={() => {
                  setEditing(t.id);
                  setTitle(t.title);
                  setDescription(t.description);
                  setDue(t.due ?? "");
                  setType(t.type);
                  setParticipants(t.participants ?? "");
                  setLocation(t.location ?? "");
                }}
              >
                Modifier
              </button>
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
        {!!data?.agendaCandidates?.length && (
          <details>
            <summary>
              Engagements retrouvés dans les souvenirs (
              {data.agendaCandidates.length})
            </summary>
            <p className="muted">
              Confirme uniquement les événements encore à venir ou non résolus.
            </p>
            {data.agendaCandidates.map((c) => (
              <div className="autonomy-thread" key={c.id}>
                <div>
                  <strong>{c.title}</strong>
                  <p>{c.content}</p>
                  {c.due && <small>{c.due}</small>}
                </div>
                <button
                  className="secondary"
                  disabled={locked}
                  onClick={() =>
                    void write({ action: "fromMemory", memoryId: c.id })
                  }
                >
                  Suivre
                </button>
              </div>
            ))}
          </details>
        )}
        <form
          className="narrative-agenda-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              await write({
                action: editing === null ? "add" : "edit",
                ...(editing !== null ? { id: editing } : {}),
                title,
                description,
                due,
                type,
                participants,
                location,
              })
            )
              resetForm();
          }}
        >
          <fieldset disabled={locked}>
            <legend>
              {editing === null ? "Nouveau repère" : "Modifier le repère"}
            </legend>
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
            <div className="autonomy-form-grid">
              <label className="character-field">
                Participants
                <input
                  value={participants}
                  maxLength={160}
                  onChange={(e) => setParticipants(e.target.value)}
                  placeholder="Heeju, Rina, amis du groupe"
                />
              </label>
              <label className="character-field">
                Lieu
                <input
                  value={location}
                  maxLength={120}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Studio de répétition"
                />
              </label>
            </div>
            <button className="secondary" disabled={locked || !title.trim()}>
              {editing === null
                ? "Ajouter à l’agenda"
                : "Enregistrer la modification"}
            </button>
            {editing !== null && (
              <button type="button" className="text-button" onClick={resetForm}>
                Annuler la modification
              </button>
            )}
          </fieldset>
        </form>
      </details>
      <details className="autonomy-threads narrative-timeskip">
        <summary>Avancer dans le temps</summary>
        {!data?.storyTime ? (
          <p className="muted">
            Enregistre d’abord la date et l’heure de l’histoire.
          </p>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const result = await write({
                action: "timeskip",
                expectedTime: data.storyTime,
                minutes: skipMinutes,
                note: skipNote,
                acknowledgedIds: crossed.map((t) => t.id),
              });
              if (result) {
                setAck(false);
                setSkipNote("");
                const marker = result.timeline?.at(-1);
                onTimeskip?.(
                  marker?.kind === "timeskip" ? marker.id : undefined,
                );
              }
            }}
          >
            <label className="character-field">
              Durée
              <select
                value={skipMinutes}
                onChange={(e) => {
                  setSkipMinutes(Number(e.target.value));
                  setAck(false);
                }}
              >
                <option value={60}>1 heure</option>
                <option value={360}>6 heures</option>
                <option value={1440}>1 jour</option>
                <option value={4320}>3 jours</option>
                <option value={10080}>1 semaine</option>
                <option value={43200}>30 jours</option>
              </select>
            </label>
            <p className="muted">Arrivée : {nextTime.replace("T", " ")}</p>
            {!!crossed.length && (
              <div>
                <strong>Engagements atteints pendant le saut</strong>
                <ul>
                  {crossed.map((t) => (
                    <li key={t.id}>
                      {t.title} · {t.due?.replace("T", " ")}
                    </li>
                  ))}
                </ul>
                <label>
                  <input
                    type="checkbox"
                    checked={ack}
                    onChange={(e) => setAck(e.target.checked)}
                  />{" "}
                  Je garde ces événements ouverts ; rien n’est considéré comme
                  réalisé.
                </label>
              </div>
            )}
            <label className="character-field">
              Repère de transition (facultatif)
              <textarea
                maxLength={500}
                rows={2}
                value={skipNote}
                onChange={(e) => setSkipNote(e.target.value)}
                placeholder="Le quotidien a été calme, sans événement particulier."
              />
            </label>
            <button
              className="secondary"
              disabled={locked || !nextTime || (!!crossed.length && !ack)}
            >
              Confirmer le saut temporel
            </button>
            <p className="muted">
              Aucune action ni parole n’est inventée pendant le saut. Les
              engagements restent ouverts. Selon son autonomie, le personnage
              peut t’écrire un SMS à l’arrivée.
            </p>
          </form>
        )}
      </details>
    </section>
  );
}
