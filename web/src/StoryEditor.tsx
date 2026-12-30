import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { AvatarCrop } from "./Avatar";
import { StorySummary } from "./StorySummary";
import { Flashbacks } from "./Flashbacks";
import { AutonomyPanel } from "./AutonomyPanel";
import { SecondaryCast } from "./SecondaryCast";
import { request } from "./api";
import { useToast } from "./Toast";
type Setup = {
  title: string;
  relationship: string;
  initialContext: string;
  location: string;
  scene: string;
};
type Current = {
  location: string;
  scene: string;
  atmosphere: string;
  summary: string;
  socialContext?: string;
};
type Version<T> = {
  version: number;
  createdAt: string;
  form: T;
  reason?: string;
};
type Data = {
  storyId: number;
  characterName: string;
  personaName: string;
  personaAvatarUrl: string | null;
  personaAvatarCrop: AvatarCrop;
  initial: Version<Setup> | null;
  current: Version<Current> | null;
  initialVersions: Version<Setup>[];
  currentVersions: Version<Current>[];
};
const emptySetup: Setup = {
  title: "",
  relationship: "",
  initialContext: "",
  location: "",
  scene: "",
};
const emptyCurrent: Current = {
  location: "",
  scene: "",
  atmosphere: "",
  summary: "",
};
const sections = [
  {
    id: "current",
    label: "Scène actuelle",
    icon: "M3 5h18v14H3zM7 15l4-4 3 3 3-4",
  },
  {
    id: "cast",
    label: "Personnages secondaires",
    icon: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m7-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8m13 10v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
  },
  {
    id: "setup",
    label: "Point de départ",
    icon: "M12 22s7-6 7-13a7 7 0 1 0-14 0c0 7 7 13 7 13Z M12 9h.01",
  },
  {
    id: "timeline",
    label: "Agenda et temps",
    icon: "M4 5h16v16H4zM8 3v4m8-4v4M4 10h16",
  },
  {
    id: "flashbacks",
    label: "Flashbacks",
    icon: "M3 12a9 9 0 1 1 3 6.7M3 5v7h7m2-5v5l3 2",
  },
  {
    id: "summary",
    label: "Synthèses",
    icon: "M5 3h14v18H5zM9 8h6m-6 4h6m-6 4h4",
  },
] as const;
type StorySection = (typeof sections)[number]["id"];
export function StoryEditor({
  headerActions,
  conversationId,
  onBack,
  onChanged,
  onTimeskip,
  onOpenConversation,
  model = "",
}: {
  headerActions?: HTMLElement | null;
  conversationId: number;
  onBack: () => void;
  onChanged: () => Promise<void>;
  onTimeskip?: (markerId?: number) => void;
  onOpenConversation: (id: number) => Promise<void>;
  model?: string;
}) {
  const [data, setData] = useState<Data | null>(null),
    [setup, setSetup] = useState<Setup>(emptySetup),
    [current, setCurrent] = useState<Current>(emptyCurrent),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    setNotice = useToast();
  const [summaryBusy, setSummaryBusy] = useState(false);
  const [castRevision, setCastRevision] = useState(0);
  const [section, setSection] = useState<StorySection>("current");
  const [visited, setVisited] = useState<StorySection[]>(["current"]);
  const chooseSection = (next: StorySection) => {
    setSection(next);
    setVisited((previous) =>
      previous.includes(next) ? previous : [...previous, next],
    );
    setNotice("");
  };
  const path = `/api/conversations/${conversationId}/story`;
  useEffect(() => {
    let active = true;
    setBusy(true);
    setData(null);
    void request<Data>(path)
      .then((next) => {
        if (active) {
          setData(next);
          setSetup(next.initial?.form ?? emptySetup);
          setCurrent(next.current?.form ?? emptyCurrent);
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [path]);
  const setupDirty =
    !!data &&
    JSON.stringify(setup) !== JSON.stringify(data.initial?.form ?? emptySetup);
  const currentDirty =
    !!data &&
    JSON.stringify(current) !==
      JSON.stringify(data.current?.form ?? emptyCurrent);
  const dirty = setupDirty || currentDirty;
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  async function save(section: "setup" | "current") {
    if (busy || summaryBusy || !data) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await request(path, {
        section,
        expectedVersion:
          (section === "setup" ? data.initial : data.current)?.version ?? 0,
        ...(section === "setup" ? setup : current),
      });
      const next = await request<Data>(path);
      setData(next);
      if (section === "setup") setSetup(next.initial?.form ?? emptySetup);
      else setCurrent(next.current?.form ?? emptyCurrent);
      await onChanged();
      setNotice(
        section === "setup"
          ? "Point de départ enregistré. Les anciens messages et le suivi actuel restent conservés."
          : "Suivi actuel enregistré. Le récapitulatif accompagnera les prochaines réponses.",
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function leave() {
    if (
      !dirty ||
      window.confirm(
        "Quitter cette histoire sans enregistrer les modifications ?",
      )
    )
      onBack();
  }
  const actions = (
    <div className="story-header-actions">
      <button
        type="button"
        className="secondary story-refresh"
        title="Actualiser l’histoire"
        aria-label="Actualiser l’histoire"
        disabled={busy || summaryBusy}
        onClick={async () => {
          if (
            dirty &&
            !window.confirm(
              "Actualiser et abandonner les modifications non enregistrées ?",
            )
          )
            return;
          setBusy(true);
          setError("");
          setNotice("");
          try {
            const next = await request<Data>(path);
            setData(next);
            setSetup(next.initial?.form ?? emptySetup);
            setCurrent(next.current?.form ?? emptyCurrent);
            setCastRevision((r) => r + 1);
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <svg
          viewBox="0 0 24 24"
          width="18"
          height="18"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M20 11a8 8 0 1 0-2 6m2-13v7h-7" />
        </svg>
      </button>
      <button
        type="button"
        className="secondary"
        disabled={busy || summaryBusy}
        onClick={leave}
      >
        ← Conversation
      </button>
    </div>
  );
  return (
    <section className="story-editor">
      {headerActions ? createPortal(actions, headerActions) : actions}
      <nav className="story-section-nav" aria-label="Sections de l’histoire">
        {sections.map((item) => (
          <button
            type="button"
            key={item.id}
            aria-pressed={section === item.id}
            className={`story-section-link ${section === item.id ? "active" : ""} ${item.id === "flashbacks" ? "story-past-link" : ""}`}
            onClick={() => chooseSection(item.id)}
          >
            <svg
              width="19"
              height="19"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d={item.icon} />
            </svg>
            <span>{item.label}</span>
            {((item.id === "setup" && setupDirty) ||
              (item.id === "current" && currentDirty)) && (
              <span
                className="story-dirty-dot"
                title="Brouillon non enregistré"
                aria-label="Brouillon non enregistré"
              />
            )}
          </button>
        ))}
      </nav>
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      {!data && busy && (
        <p className="muted" role="status">
          Chargement de l’histoire…
        </p>
      )}
      {data && (
        <>
          {visited.includes("flashbacks") && (
            <div
              className="story-section-content"
              hidden={section !== "flashbacks"}
            >
              <Flashbacks
                key={castRevision}
                conversationId={conversationId}
                disabled={busy || summaryBusy || dirty}
                onChanged={async () => {
                  const next = await request<Data>(path);
                  setData(next);
                  if (!setupDirty) setSetup(next.initial?.form ?? emptySetup);
                  if (!currentDirty)
                    setCurrent(next.current?.form ?? emptyCurrent);
                  await onChanged();
                }}
                onOpen={async (id) => {
                  if (
                    !dirty ||
                    window.confirm(
                      "Quitter cette histoire sans enregistrer les modifications ?",
                    )
                  )
                    await onOpenConversation(id);
                }}
              />
            </div>
          )}
          {visited.includes("summary") && (
            <div
              className="story-section-content"
              hidden={section !== "summary"}
            >
              <StorySummary
                conversationId={conversationId}
                model={model}
                disabled={busy}
                onBusy={setSummaryBusy}
              />
            </div>
          )}
          {visited.includes("timeline") && (
            <div
              className="story-section-content"
              hidden={section !== "timeline"}
            >
              <AutonomyPanel
                conversationId={conversationId}
                disabled={busy || summaryBusy}
                onTimeskip={(markerId) => {
                  setCastRevision((r) => r + 1);
                  onTimeskip?.(markerId);
                }}
              />
            </div>
          )}
          {visited.includes("cast") && (
            <div className="story-section-content" hidden={section !== "cast"}>
              <SecondaryCast
                model={model}
                key={castRevision}
                conversationId={conversationId}
                disabled={busy || summaryBusy}
              />
            </div>
          )}
          <div
            className="story-section-content story-form-section"
            hidden={section !== "setup"}
          >
            <form
              className="character-form"
              onSubmit={(e) => {
                e.preventDefault();
                void save("setup");
              }}
            >
              <fieldset disabled={busy || summaryBusy}>
                <legend>Point de départ</legend>
                <p className="muted">
                  Corrige le contexte initial sans recommencer la conversation.
                  Le persona associé reste le même. Une nouvelle version est
                  conservée à chaque enregistrement.
                </p>
                <div className="story-fields-grid">
                  {(
                    [
                      ["title", "Titre de l’histoire"],
                      ["relationship", "Relation initiale"],
                      ["location", "Lieu de départ"],
                      ["initialContext", "Leur histoire avant cette rencontre"],
                      ["scene", "Première scène"],
                    ] as const
                  ).map(([key, label]) => (
                    <label
                      className={`character-field ${key === "title" || key === "initialContext" || key === "scene" ? "story-field-wide" : ""}`}
                      key={key}
                    >
                      {label}
                      {key === "title" ? (
                        <input
                          aria-label={label}
                          required
                          maxLength={200}
                          value={setup[key]}
                          onChange={(e) =>
                            setSetup({ ...setup, [key]: e.target.value })
                          }
                        />
                      ) : (
                        <textarea
                          aria-label={label}
                          rows={
                            key === "initialContext"
                              ? 5
                              : key === "scene"
                                ? 3
                                : 2
                          }
                          maxLength={8000}
                          value={setup[key]}
                          onChange={(e) =>
                            setSetup({ ...setup, [key]: e.target.value })
                          }
                        />
                      )}
                    </label>
                  ))}
                </div>
                <div className="story-save-row">
                  <small>
                    {setupDirty
                      ? "Modifications non enregistrées"
                      : `Version ${data.initial?.version ?? 0}`}
                  </small>
                  <button
                    disabled={
                      busy || summaryBusy || !setup.title.trim() || !setupDirty
                    }
                  >
                    Enregistrer le point de départ
                  </button>
                </div>
              </fieldset>
            </form>
            <details className="story-version-history">
              <summary>
                Historique du point de départ ({data.initialVersions.length})
              </summary>
              {data.initialVersions.map((item) => (
                <details className="memory-card" key={item.version}>
                  <summary>
                    Version {item.version} · {item.createdAt}
                  </summary>
                  {Object.entries(item.form).map(([key, value]) => (
                    <p className="preserve" key={key}>
                      <strong>
                        {
                          (
                            {
                              title: "Titre",
                              relationship: "Relation initiale",
                              initialContext: "Passé commun",
                              location: "Lieu de départ",
                              scene: "Première scène",
                            } as Record<string, string>
                          )[key]
                        }
                      </strong>
                      <br />
                      {value || "Non renseigné"}
                    </p>
                  ))}
                  <button
                    className="secondary"
                    disabled={busy || summaryBusy}
                    onClick={() => {
                      setSetup(item.form);
                      setNotice(
                        `Version ${item.version} chargée dans le brouillon du point de départ. Enregistre pour confirmer la restauration.`,
                      );
                    }}
                  >
                    Recharger le point de départ version {item.version}
                  </button>
                </details>
              ))}
            </details>
          </div>
          <div
            className="story-section-content story-form-section"
            hidden={section !== "current"}
          >
            <form
              className="character-form"
              onSubmit={(e) => {
                e.preventDefault();
                void save("current");
              }}
            >
              <fieldset disabled={busy || summaryBusy}>
                <legend>Scène actuelle</legend>
                <p className="muted">
                  À mettre à jour aux moments importants, pas après chaque
                  message. Ce suivi concerne cette histoire ; les bilans de
                  personnalité restent dans Évolution.
                </p>
                <div className="story-fields-grid">
                  {(
                    [
                      ["location", "Lieu actuel"],
                      ["atmosphere", "Atmosphère"],
                      ["scene", "Situation en cours"],
                      [
                        "socialContext",
                        "Personnes présentes et degré d’intimité",
                      ],
                      ["summary", "Récapitulatif de continuité"],
                    ] as const
                  ).map(([key, label]) => (
                    <label
                      className={`character-field ${key === "summary" ? "story-field-wide" : ""}`}
                      key={key}
                    >
                      {label}
                      <textarea
                        aria-label={label}
                        rows={key === "summary" ? 5 : key === "scene" ? 3 : 2}
                        maxLength={8000}
                        value={current[key] ?? ""}
                        placeholder={
                          key === "summary"
                            ? "Faits importants déjà joués, décisions, promesses, changements de relation et questions encore ouvertes. Ne transforme pas une supposition en fait."
                            : key === "socialContext"
                              ? "Ex. réunion avec les collègues : échanges professionnels ; seuls après leur départ."
                              : undefined
                        }
                        onChange={(e) =>
                          setCurrent({ ...current, [key]: e.target.value })
                        }
                      />
                    </label>
                  ))}
                </div>
                <p className="muted">
                  Le récapitulatif manuel complète les souvenirs et les
                  synthèses validées. L’archive intégrale reste intacte.
                </p>
                <div className="story-save-row">
                  <small>
                    {currentDirty
                      ? "Modifications non enregistrées"
                      : `Version ${data.current?.version ?? 0}`}
                  </small>
                  <button disabled={busy || summaryBusy || !currentDirty}>
                    Enregistrer le suivi actuel
                  </button>
                </div>
              </fieldset>
            </form>
            <details className="story-version-history">
              <summary>
                Historique du suivi ({data.currentVersions.length})
              </summary>
              {data.currentVersions.map((item) => (
                <details className="memory-card" key={item.version}>
                  <summary>
                    Version {item.version} · {item.createdAt}
                  </summary>
                  {Object.entries(item.form).map(([key, value]) => (
                    <p className="preserve" key={key}>
                      <strong>
                        {
                          (
                            {
                              location: "Lieu actuel",
                              scene: "Situation",
                              atmosphere: "Atmosphère",
                              socialContext: "Contexte social",
                              summary: "Récapitulatif",
                            } as Record<string, string>
                          )[key]
                        }
                      </strong>
                      <br />
                      {value || "Non renseigné"}
                    </p>
                  ))}
                  <button
                    className="secondary"
                    disabled={busy || summaryBusy}
                    onClick={() => {
                      setCurrent(item.form);
                      setNotice(
                        `Version ${item.version} chargée dans le brouillon du suivi. Enregistre pour confirmer.`,
                      );
                    }}
                  >
                    Recharger le suivi version {item.version}
                  </button>
                </details>
              ))}
            </details>
          </div>
        </>
      )}
    </section>
  );
}
export function CharacterStories({
  characterId,
  onOpen,
  disabled = false,
}: {
  disabled?: boolean;
  characterId: number;
  onOpen: (id: number) => void;
}) {
  const [items, setItems] = useState<
      { id: number; characterId: number; storyTitle: string }[]
    >([]),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    void request<{
      conversations: { id: number; characterId: number; storyTitle: string }[];
    }>("/api/conversations")
      .then((data) => {
        if (active)
          setItems(
            data.conversations.filter(
              (item: { characterId: number }) =>
                item.characterId === characterId,
            ),
          );
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [characterId]);
  return (
    <section className="memory-card">
      <h3>Histoires de ce personnage</h3>
      {error && <p role="alert">{error}</p>}
      {items.length ? (
        items.map((item) => (
          <p key={item.id}>
            <button
              type="button"
              className="secondary"
              disabled={disabled}
              onClick={() => onOpen(item.id)}
            >
              Histoire : {item.storyTitle}
            </button>
          </p>
        ))
      ) : (
        <p className="muted">
          Aucune histoire pour ce personnage. Le bouton « Commencer une histoire
          » crée un nouvel échange ; il ne modifie pas une histoire existante.
        </p>
      )}
    </section>
  );
}
