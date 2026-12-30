import { useEffect, useState } from "react";
import { request } from "./api";
import { useToast } from "./Toast";

type Data = {
  parentConversationId: number;
  parentTitle: string;
  parentStart: string;
  isFlashback: boolean;
  canCreate: boolean;
  canEdit: boolean;
  dateLocked: boolean;
  configuration: {
    version: number;
    form: typeof empty;
    usePersonalityTimeline: boolean;
  } | null;
  hasPersonalityTimeline?: boolean;
  currentPersonalityPeriod?: string | null;
  personalityPeriods?: { startsAt: string; label: string }[];
  chapters: {
    conversationId: number;
    title: string;
    startsAt: string;
    messageCount: number;
  }[];
  memories: {
    id: number;
    title: string;
    content: string;
    acquiredStoryTime: string;
    transferredId: number | null;
  }[];
  inherited: {
    id: number;
    title: string;
    content: string;
    chapterTitle: string;
    acquiredStoryTime: string;
  }[];
};
const empty = {
  title: "",
  startsAt: "",
  relationship: "",
  initialContext: "",
  location: "",
  scene: "",
  characterProfile: "",
  personality: "",
  personaProfile: "",
};
export function Flashbacks({
  conversationId,
  disabled,
  onOpen,
  onChanged,
}: {
  conversationId: number;
  disabled: boolean;
  onOpen: (id: number) => Promise<void>;
  onChanged: () => Promise<void>;
}) {
  const [data, setData] = useState<Data | null>(null),
    [form, setForm] = useState(empty),
    [expanded, setExpanded] = useState(false),
    [useTimeline, setUseTimeline] = useState(true),
    [selectedMemories, setSelectedMemories] = useState<number[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    setNotice = useToast();
  const path = `/api/conversations/${conversationId}/flashbacks`;
  useEffect(() => {
    let active = true;
    setExpanded(false);
    setForm(empty);
    request<Data>(path)
      .then((d) => {
        if (active) setData(d);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [path]);
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const field = (
    key: keyof typeof empty,
    label: string,
    long = false,
    required = false,
  ) => (
    <label>
      {label}
      {long || (data?.isFlashback && key === "location") ? (
        <textarea
          rows={3}
          value={form[key]}
          required={required}
          maxLength={
            data?.isFlashback &&
            ["relationship", "initialContext", "location", "scene"].includes(
              key,
            )
              ? 8000
              : 2000
          }
          onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
        />
      ) : (
        <input
          required={required}
          maxLength={200}
          value={form[key]}
          onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
        />
      )}
    </label>
  );
  return (
    <section className="flashbacks-panel">
      <header className="narrative-clock flashback-clock">
        <div>
          <span className="narrative-kicker">Épisodes du passé</span>
          <h3>
            {data?.isFlashback ? "Tu explores le passé." : "Les flashbacks."}
          </h3>
          <p>
            Rejoue une époque antérieure sans révéler aux personnages ce qui
            arrive ensuite.
          </p>
        </div>
        {data && (
          <div className="narrative-clock-stats">
            <span>
              <strong>{data.chapters.length}</strong> Épisodes
            </span>
          </div>
        )}
      </header>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {data && (
        <>
          <div className="flashback-present">
            <span className="narrative-kicker">Histoire principale</span>
            <strong>{data.parentTitle}</strong>
            <small>
              Début · {data.parentStart.replace("T", " · ") || "non défini"}
            </small>
          </div>
          {data.isFlashback && (
            <button
              className="secondary"
              disabled={disabled || busy}
              onClick={() => void run(() => onOpen(data.parentConversationId))}
            >
              ← Revenir au présent · {data.parentTitle}
            </button>
          )}
          {data.isFlashback && data.currentPersonalityPeriod && (
            <p className="notice">
              Personnalité active : {data.currentPersonalityPeriod} · instantané
              du flashback
            </p>
          )}
          <div className="flashback-chapters">
            {[...data.chapters]
              .sort(
                (a, b) =>
                  a.startsAt.localeCompare(b.startsAt) ||
                  a.conversationId - b.conversationId,
              )
              .map((c) => (
                <button
                  key={c.conversationId}
                  className="secondary flashback-chapter-card"
                  aria-current={
                    c.conversationId === conversationId ? "true" : undefined
                  }
                  disabled={
                    disabled || busy || c.conversationId === conversationId
                  }
                  onClick={() => void run(() => onOpen(c.conversationId))}
                >
                  <span className="flashback-chapter-date">
                    {c.startsAt.replace("T", " · ")}
                  </span>
                  <strong>{c.title}</strong>
                  <small>
                    {c.messageCount} message{c.messageCount !== 1 ? "s" : ""}
                    {c.conversationId === conversationId
                      ? " · Épisode actif"
                      : ""}
                  </small>
                </button>
              ))}
          </div>
          {!data.chapters.length && (
            <p className="narrative-empty">
              Aucun épisode du passé pour le moment.
            </p>
          )}
          {(!data.isFlashback || data.canEdit) && (
            <>
              {data.canCreate || data.canEdit ? (
                <button
                  className={
                    expanded ? "secondary" : "primary flashback-create"
                  }
                  disabled={disabled || busy}
                  onClick={() => {
                    if (!expanded && data.configuration) {
                      setForm({ ...empty, ...data.configuration.form });
                      setUseTimeline(data.configuration.usePersonalityTimeline);
                    } else if (!expanded) {
                      setForm(empty);
                      setUseTimeline(true);
                    }
                    setExpanded((v) => !v);
                  }}
                >
                  {expanded
                    ? "Annuler"
                    : data.isFlashback
                      ? "Modifier le flashback"
                      : "+ Créer un flashback"}
                </button>
              ) : (
                <p>
                  Définis d’abord l’horloge narrative dans Agenda et temps, puis
                  actualise cette page.
                </p>
              )}
              {(data.canCreate || data.canEdit) && expanded && (
                <form
                  className="flashback-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void run(async () => {
                      const result = await request<{ conversationId: number }>(
                        data.isFlashback ? path + "/edit" : path,
                        {
                          ...form,
                          ...(data.configuration
                            ? { expectedVersion: data.configuration.version }
                            : {}),
                          usePersonalityTimeline:
                            !!data.hasPersonalityTimeline && useTimeline,
                        },
                      );
                      setData(await request<Data>(path));
                      setExpanded(false);
                      setForm(empty);
                      if (data.isFlashback) {
                        await onChanged();
                        setNotice(
                          "Flashback modifié. Les messages et souvenirs sont conservés.",
                        );
                      } else await onOpen(result.conversationId);
                    });
                  }}
                >
                  <p>
                    {data.isFlashback
                      ? "Modifie le point de départ et les profils de cette époque. Les échanges, souvenirs et le suivi actuel déjà joués sont conservés."
                      : "Décris les personnages tels qu’ils étaient à cette date. Les fiches actuelles et les souvenirs du présent ne seront pas utilisés."}
                  </p>
                  {field("title", "Titre du flashback", false, true)}
                  <label>
                    Date et heure dans le passé
                    <input
                      type="datetime-local"
                      value={form.startsAt}
                      required
                      disabled={data.dateLocked}
                      max={data.parentStart}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, startsAt: e.target.value }))
                      }
                    />
                  </label>
                  {data.dateLocked && (
                    <p className="muted">
                      Date protégée : des messages, souvenirs ou événements sont
                      déjà associés à cette chronologie.
                    </p>
                  )}
                  {field("relationship", "Relation à cette époque", true)}
                  {field("location", "Lieu")}
                  {field("scene", "Scène de départ", true, true)}
                  {field(
                    "initialContext",
                    "Ce qu’ils savent déjà à cette date",
                    true,
                  )}
                  {field(
                    "characterProfile",
                    "Personnage · âge, situation, passé connu",
                    true,
                  )}
                  {data.hasPersonalityTimeline && (
                    <label className="timeline-choice">
                      <input
                        type="checkbox"
                        checked={useTimeline}
                        onChange={(e) => setUseTimeline(e.target.checked)}
                      />{" "}
                      Utiliser le socle et les périodes de personnalité
                      enregistrés. La sélection suit la date fictive, sans
                      importer le profil du présent.
                    </label>
                  )}
                  {data.hasPersonalityTimeline &&
                    useTimeline &&
                    form.startsAt && (
                      <p className="muted">
                        À cette date :{" "}
                        {data.personalityPeriods
                          ?.filter((p) => p.startsAt <= form.startsAt)
                          .sort((a, b) =>
                            b.startsAt.localeCompare(a.startsAt),
                          )[0]?.label ??
                          "socle fondamental seul (aucune période datée)"}
                        .
                      </p>
                    )}
                  {field(
                    "personality",
                    data.hasPersonalityTimeline && useTimeline
                      ? "Nuances de cette scène (facultatif)"
                      : "Personnalité et comportement à cette époque",
                    true,
                  )}
                  {field(
                    "personaProfile",
                    "Persona · situation connue du personnage",
                    true,
                  )}
                  <button
                    className="primary"
                    disabled={
                      disabled ||
                      busy ||
                      !form.startsAt ||
                      form.startsAt >= data.parentStart
                    }
                  >
                    {data.isFlashback
                      ? "Enregistrer les modifications"
                      : "Créer et jouer"}
                  </button>
                </form>
              )}
            </>
          )}
          {data.isFlashback && (
            <>
              <details className="flashback-memory">
                <summary>
                  Souvenirs des scènes antérieures ·{" "}
                  {data.inherited.length === 20 ? "20+" : data.inherited.length}
                </summary>
                <p>
                  Les souvenirs validés et connus avant l’heure actuelle peuvent
                  être rappelés automatiquement s’ils sont pertinents. Ils
                  restent liés à leur scène d’origine.
                </p>
                {data.inherited.length === 0 && (
                  <p>Aucun souvenir antérieur disponible à cette date.</p>
                )}
                {data.inherited.map((m) => (
                  <div key={m.id} className="flashback-memory">
                    <strong>{m.title}</strong>
                    <p>{m.content}</p>
                    <small>
                      {m.chapterTitle} · Connu depuis{" "}
                      {m.acquiredStoryTime.replace("T", " · ")}
                    </small>
                  </div>
                ))}
              </details>
              <h4>Bilan du flashback · Souvenirs à transmettre au présent</h4>
              <p>
                Valide d’abord les souvenirs dans l’onglet Souvenirs de ce
                flashback. Le transfert crée une proposition à valider dans
                l’histoire principale. Sélectionne les faits importants (jusqu’à
                50 à la fois).
              </p>
              {data.memories.some((m) => m.transferredId === null) && (
                <div className="flashback-transfer-actions">
                  <button
                    type="button"
                    className="secondary"
                    disabled={disabled || busy}
                    onClick={() =>
                      setSelectedMemories(
                        data.memories
                          .filter((m) => m.transferredId === null)
                          .slice(0, 50)
                          .map((m) => m.id),
                      )
                    }
                  >
                    Sélectionner jusqu’à 50
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    disabled={disabled || busy || selectedMemories.length === 0}
                    onClick={() => setSelectedMemories([])}
                  >
                    Désélectionner
                  </button>
                  <button
                    type="button"
                    className="primary"
                    disabled={disabled || busy || selectedMemories.length === 0}
                    onClick={() =>
                      void run(async () => {
                        const result = await request<{
                          createdCount: number;
                          duplicateCount: number;
                        }>(path + "/transfer", { memoryIds: selectedMemories });
                        setData(await request<Data>(path));
                        setSelectedMemories([]);
                        setNotice(
                          `${result.createdCount} proposition(s) à valider dans le présent · ${result.duplicateCount} déjà proposée(s).`,
                        );
                      })
                    }
                  >
                    Proposer la sélection ({selectedMemories.length})
                  </button>
                </div>
              )}
              {data.memories.length === 0 && (
                <p>Aucun souvenir daté et validé pour le moment.</p>
              )}
              {data.memories.map((m) => (
                <div className="flashback-memory" key={m.id}>
                  <label>
                    <input
                      type="checkbox"
                      checked={selectedMemories.includes(m.id)}
                      disabled={
                        disabled ||
                        busy ||
                        m.transferredId !== null ||
                        (!selectedMemories.includes(m.id) &&
                          selectedMemories.length >= 50)
                      }
                      onChange={(e) =>
                        setSelectedMemories((previous) =>
                          e.target.checked
                            ? [...previous, m.id]
                            : previous.filter((id) => id !== m.id),
                        )
                      }
                    />{" "}
                    <strong>{m.title}</strong>
                  </label>
                  <p>{m.content}</p>
                  <small>{m.acquiredStoryTime.replace("T", " · ")}</small>
                  <button
                    className="secondary"
                    disabled={disabled || busy || m.transferredId !== null}
                    onClick={() =>
                      void run(async () => {
                        await request(path + "/transfer", { memoryId: m.id });
                        setData(await request<Data>(path));
                        setSelectedMemories((previous) =>
                          previous.filter((id) => id !== m.id),
                        );
                        setNotice(
                          "Proposition créée dans les souvenirs du présent.",
                        );
                      })
                    }
                  >
                    {m.transferredId !== null
                      ? "Déjà proposé"
                      : "Proposer au présent"}
                  </button>
                </div>
              ))}
            </>
          )}
        </>
      )}
    </section>
  );
}
