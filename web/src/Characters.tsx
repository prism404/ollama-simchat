import { CharacterStories } from "./StoryEditor";
import { request } from "./api";
import { useToast } from "./Toast";
import { createPortal } from "react-dom";
import { Avatar, type AvatarCrop } from "./Avatar";
import { CastingHero } from "./CastingHero";
import { CharacterEvolution } from "./CharacterEvolution";
import { CharacterPersonality } from "./CharacterPersonality";
import {
  MAX_PERSONALITY_PERIODS,
  personalityIssues,
  validPersonalityPeriod,
  type PersonalityPeriod,
} from "../../src/character/personality-timeline.ts";
import {
  PERSONALITY_TEXT_LIMIT,
  splitPersonality,
  traitConflicts,
  TRAIT_GROUPS,
  canToggleTrait,
  formatTraits,
  toggleTrait,
} from "./character-personality";
import { CharacterGallery, type GalleryHandle } from "./CharacterGallery";
import { useEffect, useState, useRef } from "react";

type Form = {
  fundamentalPersonality?: string;
  personalityPeriods?: PersonalityPeriod[];
  gender: string;
  appearance: string;
  examples: { situation: string; user: string; reply: string }[];
  name: string;
  pronouns: string;
  description: string;
  personality: string;
  values: string;
  motivations: string;
  tone: string;
  humor: string;
  responseLength: string;
  boundaries: string;
  exampleSituation: string;
  exampleUser: string;
  exampleReply: string;
};
type Character = {
  id: number;
  name: string;
  description: string;
  avatarUrl?: string | null;
  avatarCrop?: AvatarCrop;
  version: number;
  lastMessage: string | null;
  lastSenderType: string | null;
  lastMessageAt: string | null;
  lastConversationId: number | null;
};
type StoryPersona = {
  id: number;
  name: string;
  avatarUrl?: string | null;
  avatarCrop?: AvatarCrop;
  isDefault?: number;
};
type Detail = {
  id: number;
  version: number;
  form: Form;
  versions: { version: number; name: string; createdAt: string }[];
};
const blank: Form = {
  gender: "",
  appearance: "",
  examples: [],
  name: "",
  pronouns: "",
  description: "",
  personality: "",
  values: "",
  motivations: "",
  tone: "Naturel et contemporain",
  humor: "",
  responseLength: "1 à 3 phrases",
  boundaries: "",
  exampleSituation: "",
  exampleUser: "",
  exampleReply: "",
};
const characterSections = [
  "Présentation",
  "Sa personnalité",
  "Apparence et images",
  "Valeurs et limites",
  "Exemples de dialogue",
  "Histoires et versions",
];

export function Characters({
  onStarted,
  initialCharacterId = null,
  onChanged,
  headerActions,
  onStory,
  storyTitles = {},
}: {
  storyTitles?: Record<number, string>;
  onStory?: (conversationId: number) => void;
  headerActions?: HTMLElement | null;
  initialCharacterId?: number | null;
  onChanged?: () => Promise<void>;
  onStarted: (id: number) => Promise<void>;
}) {
  const [characters, setCharacters] = useState<Character[]>([]);
  const [castingId, setCastingId] = useState<number | null>(null);
  const [directoryMode, setDirectoryMode] = useState<"casting" | "collection">(
    "casting",
  );
  const [directoryQuery, setDirectoryQuery] = useState("");
  const [directorySort, setDirectorySort] = useState("recent");
  const [detail, setDetail] = useState<Detail | null>(null);
  const [form, setForm] = useState<Form>(blank);
  const [mode, setMode] = useState<"list" | "edit" | "story" | "evolution">(
    "list",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState<Character | null>(null);
  const [confirmation, setConfirmation] = useState("");
  const [archives, setArchives] = useState<Character[] | null>(null);
  const setNotice = useToast();
  const [preview, setPreview] = useState<Detail | null>(null);
  const gallery = useRef<GalleryHandle>(null);
  const [galleryKey, setGalleryKey] = useState(0);
  const [step, setStep] = useState(0);
  const stepHeading = useRef<HTMLDivElement>(null);
  const pendingPeriod = useRef<number | null>(null);
  const [mediaBusy, setMediaBusy] = useState(false);
  const [mediaDirty, setMediaDirty] = useState(false);
  const [personas, setPersonas] = useState<StoryPersona[]>([]);
  const [persona, setPersona] = useState("new");
  const [story, setStory] = useState({
    title: "",
    personaName: "",
    personaDescription: "",
    relationship: "Première rencontre",
    initialContext: "",
    location: "",
    scene: "",
    storyTime: "",
  });
  async function load() {
    const data = await request<{ characters: Character[] }>("/api/characters");
    setCharacters(data.characters);
  }
  useEffect(() => {
    void load().catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    if (initialCharacterId !== null) void open(initialCharacterId);
  }, [initialCharacterId]);
  function update(
    key: Exclude<
      keyof Form,
      "examples" | "personalityPeriods" | "fundamentalPersonality"
    >,
    value: string,
  ) {
    setForm((previous) => ({ ...previous, [key]: value }));
  }
  function navigateStep(next: number) {
    setStep(next);
    stepHeading.current?.scrollIntoView({
      block: "start",
      behavior: "instant",
    });
  }
  const dirty =
    mediaDirty ||
    (detail
      ? JSON.stringify(form) !== JSON.stringify(detail.form)
      : JSON.stringify(form) !== JSON.stringify(blank));
  const conflicts = traitConflicts(splitPersonality(form.personality).selected);
  const fundamental = form.fundamentalPersonality ?? "";
  const periods = form.personalityPeriods ?? [];
  const temporalIssues = [
    ...personalityIssues(fundamental, form.personality),
    ...periods.flatMap((p) =>
      personalityIssues(fundamental, p.personality).map(
        (issue) => `${p.label || "Période"} : ${issue}`,
      ),
    ),
    ...(periods.some((p) => !validPersonalityPeriod(p))
      ? ["Complète le nom et la date de chaque période."]
      : []),
    ...(new Set(periods.map((p) => p.startsAt)).size !== periods.length
      ? ["Chaque période doit avoir une date différente."]
      : []),
  ];
  function updateTimeline(
    nextFundamental: string,
    nextPeriods: PersonalityPeriod[],
    personality = form.personality,
  ) {
    setForm((previous) => ({
      ...previous,
      fundamentalPersonality: nextFundamental,
      personalityPeriods: nextPeriods,
      personality,
    }));
  }
  function addPersonalityPeriod(personality = "") {
    pendingPeriod.current = periods.length;
    updateTimeline(fundamental, [
      ...periods,
      { startsAt: "", label: "", personality },
    ]);
  }
  const personalityInvalid =
    conflicts.length > 0 ||
    form.personality.length > PERSONALITY_TEXT_LIMIT ||
    temporalIssues.length > 0;
  const sections = detail ? characterSections : characterSections.slice(0, -1);
  async function open(id: number) {
    setBusy(true);
    setError("");
    setNotice("");
    setPreview(null);
    try {
      const result = await request<Detail>(`/api/characters/${id}`);
      setDetail(result);
      setForm(result.form);
      setStep(0);
      setGalleryKey((key) => key + 1);
      setMediaDirty(false);
      setMode("edit");
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function prepareStory(character: Detail) {
    setBusy(true);
    setError("");
    try {
      const data = await request<{ personas: StoryPersona[] }>("/api/personas");
      setPersonas(data.personas);
      setPersona(data.personas[0] ? String(data.personas[0].id) : "new");
      setStory({
        title: `Une histoire avec ${character.form.name}`,
        personaName: "",
        personaDescription: "",
        relationship: "Première rencontre",
        initialContext: "",
        location: "",
        scene: "",
        storyTime: "",
      });
      setDetail(character);
      setMode("story");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (busy || mediaBusy) return;
    if (!form.name.trim()) {
      setError("Le nom est obligatoire.");
      navigateStep(0);
      return;
    }
    if (personalityInvalid) {
      setError(
        "Vérifie les traits incompatibles et la longueur de la personnalité.",
      );
      navigateStep(1);
      return;
    }
    if (
      form.examples.some((example) =>
        Object.values(example).some((value) => !value.trim()),
      )
    ) {
      setError(
        "Complète les trois champs de chaque exemple ou retire l’exemple incomplet.",
      );
      navigateStep(4);
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await request<{ id: number }>(
        detail ? `/api/characters/${detail.id}` : "/api/characters",
        form,
      );
      const saved = await request<Detail>(`/api/characters/${result.id}`);
      setDetail(saved);
      setForm(saved.form);
      try {
        await gallery.current?.flush(result.id);
      } catch (error) {
        setError(
          `La fiche est enregistrée. Certaines images ou l’avatar restent à enregistrer : ${(error as Error).message}`,
        );
        await load();
        await onChanged?.();
        return;
      }
      await load();
      await onChanged?.();
      setNotice(`Fiche enregistrée · version ${saved.version}.`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const createButton = (
    <button
      className="fragment-create"
      disabled={busy}
      onClick={() => {
        setDetail(null);
        setForm({ ...blank });
        setStep(0);
        setGalleryKey((key) => key + 1);
        setMediaDirty(false);
        setNotice("");
        setError("");
        setMode("edit");
      }}
    >
      + Créer un personnage
    </button>
  );
  const visible = characters.filter((character) =>
    `${character.name} ${character.description}`
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLocaleLowerCase("fr")
      .includes(
        directoryQuery
          .trim()
          .normalize("NFD")
          .replace(/\p{M}/gu, "")
          .toLocaleLowerCase("fr"),
      ),
  );
  if (directorySort === "name")
    visible.sort((a, b) => a.name.localeCompare(b.name, "fr"));
  const featured = visible.find((c) => c.id === castingId) ?? visible[0];
  function resumeCharacter(character: Character) {
    if (character.lastConversationId)
      void onStarted(character.lastConversationId).catch((e) =>
        setError(e.message),
      );
    else void open(character.id);
  }
  const archiveLabel =
    archives !== null ? "Masquer les archives" : "Personnages archivés";
  const directoryActions = (
    <div className="directory-actions">
      <button
        className="archive-icon"
        title={archiveLabel}
        aria-label={archiveLabel}
        aria-expanded={archives !== null}
        aria-controls="archived-characters"
        disabled={busy}
        onClick={async () => {
          if (archives !== null) {
            setArchives(null);
            return;
          }
          setBusy(true);
          setError("");
          try {
            setArchives(
              (
                await request<{ characters: Character[] }>(
                  "/api/archived-characters",
                )
              ).characters,
            );
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="3" y="3" width="18" height="5" rx="1" />
          <path d="M5 8v12h14V8m-9 4h4" />
        </svg>
      </button>
      {createButton}
    </div>
  );
  const field = (
    key: Exclude<
      keyof Form,
      "examples" | "personalityPeriods" | "fundamentalPersonality"
    >,
    label: string,
    placeholder = "",
    rows = 3,
  ) => (
    <label className="character-field">
      {label}
      <textarea
        rows={rows}
        value={form[key]}
        placeholder={placeholder}
        disabled={busy}
        maxLength={8000}
        onChange={(e) => update(key, e.target.value)}
      />
    </label>
  );
  return (
    <section
      className={`character-panel${mode === "list" ? " character-directory" : ""}`}
    >
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      {mode === "list" ? (
        <>
          {headerActions
            ? createPortal(directoryActions, headerActions)
            : directoryActions}
          {(characters.length > 1 ||
            directoryQuery ||
            directoryMode === "collection") && (
            <details className="casting-tools">
              <summary>Recherche et affichage</summary>
              <div className="casting-toolbar">
                <input
                  type="search"
                  aria-label="Rechercher dans le casting"
                  placeholder="Rechercher un personnage…"
                  value={directoryQuery}
                  onChange={(e) => setDirectoryQuery(e.target.value)}
                />
                <select
                  aria-label="Trier les personnages"
                  value={directorySort}
                  onChange={(e) => setDirectorySort(e.target.value)}
                >
                  <option value="recent">Récents</option>
                  <option value="name">Nom A–Z</option>
                </select>
                <div className="casting-switch" aria-label="Mode d’affichage">
                  <button
                    type="button"
                    aria-pressed={directoryMode === "casting"}
                    onClick={() => setDirectoryMode("casting")}
                  >
                    Casting
                  </button>
                  <button
                    type="button"
                    aria-pressed={directoryMode === "collection"}
                    onClick={() => setDirectoryMode("collection")}
                  >
                    Collection
                  </button>
                </div>
              </div>
            </details>
          )}
          {directoryMode === "casting" && featured && (
            <CastingHero
              name={featured.name}
              avatarUrl={featured.avatarUrl}
              avatarCrop={featured.avatarCrop}
              label="CAST"
              description={featured.description || "Une histoire à inventer."}
              context={
                featured.lastConversationId
                  ? storyTitles[featured.lastConversationId] ||
                    "Une histoire à poursuivre"
                  : "Une nouvelle histoire t’attend"
              }
              actions={
                <>
                  <button
                    disabled={busy}
                    onClick={() => resumeCharacter(featured)}
                  >
                    {featured.lastConversationId
                      ? "Reprendre ↗"
                      : "Commencer ↗"}
                  </button>
                  <button
                    className="casting-secondary"
                    disabled={busy}
                    onClick={() => void open(featured.id)}
                  >
                    Voir la fiche
                  </button>
                </>
              }
            />
          )}
          <div
            className={`character-card-grid editorial-grid ${directoryMode === "collection" ? "collection-grid" : ""}`}
          >
            {visible.map((character) => (
              <article
                key={character.id}
                className={`character-card editorial-card ${directoryMode === "casting" && featured?.id === character.id ? "featured-card" : ""}`}
              >
                <button
                  className="character-card-open"
                  aria-label={
                    directoryMode === "casting"
                      ? `Sélectionner ${character.name}`
                      : `Ouvrir ${character.name}`
                  }
                  aria-pressed={
                    directoryMode === "casting"
                      ? featured?.id === character.id
                      : undefined
                  }
                  disabled={busy}
                  onClick={() =>
                    directoryMode === "casting"
                      ? setCastingId(character.id)
                      : resumeCharacter(character)
                  }
                >
                  <Avatar
                    src={character.avatarUrl}
                    name={character.name}
                    crop={character.avatarCrop}
                    className="character-card-portrait"
                  />
                  <span className="character-card-body">
                    <span className="character-card-name">
                      {character.name}
                    </span>
                    <span className="character-card-caption">
                      {character.lastMessage
                        ? "Dernier échange"
                        : "Ton histoire"}
                    </span>
                    <span className="character-card-preview">
                      {character.lastMessage
                        ? `${character.lastSenderType === "persona" ? "Toi : " : ""}${character.lastMessage}`
                        : character.lastConversationId
                          ? "Aucun message · Commencer à discuter"
                          : "Commencer sa première histoire"}
                    </span>
                    <span className="character-card-cta" hidden>
                      {character.lastConversationId
                        ? "Reprendre le chat"
                        : "Commencer une histoire"}
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M5 12h14m-6-6 6 6-6 6" />
                      </svg>
                    </span>
                  </span>
                </button>
                <div className="character-card-actions">
                  <button
                    className="secondary casting-resume"
                    disabled={busy}
                    onClick={() => resumeCharacter(character)}
                  >
                    {character.lastConversationId ? "Reprendre ↗" : "Ouvrir ↗"}
                  </button>
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={async () => {
                      if (await open(character.id)) setMode("evolution");
                    }}
                  >
                    Évolution
                  </button>
                  <button
                    className="secondary character-icon-action"
                    title="Modifier"
                    aria-label="Modifier"
                    disabled={busy}
                    onClick={() => void open(character.id)}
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
                      <path d="m15 5 4 4M4 20l5-1L21 7a2.8 2.8 0 0 0-4-4L5 15z" />
                    </svg>
                  </button>
                  <button
                    className="secondary character-icon-action danger-text"
                    title="Supprimer"
                    aria-label="Supprimer"
                    disabled={busy}
                    onClick={() => {
                      setRemoving(character);
                      setConfirmation("");
                    }}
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
                      <path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7" />
                    </svg>
                  </button>
                </div>
              </article>
            ))}
          </div>
          {characters.length > 0 && !visible.length && (
            <p className="muted">
              Aucun personnage ne correspond à ta recherche.
            </p>
          )}
          {removing && (
            <section
              className="memory-card"
              role="region"
              aria-label="Confirmer la suppression"
            >
              <h3>Supprimer {removing.name} de mes personnages ?</h3>
              <p>
                Le personnage sera archivé et retiré de la liste. Ses fiches,
                images, histoires et souvenirs seront conservés. Tu pourras le
                restaurer depuis les archives.
              </p>
              <label className="character-field">
                Recopie son nom pour confirmer : {removing.name}
                <input
                  autoFocus
                  value={confirmation}
                  onChange={(e) => setConfirmation(e.target.value)}
                  disabled={busy}
                />
              </label>
              <div className="actions">
                <button
                  disabled={busy || confirmation !== removing.name}
                  onClick={async () => {
                    setBusy(true);
                    setError("");
                    try {
                      await request(`/api/characters/${removing.id}/archive`, {
                        confirmation,
                      });
                      setRemoving(null);
                      setArchives(null);
                      await load();
                      await onChanged?.();
                      setNotice(
                        "Personnage archivé. Ses données sont conservées.",
                      );
                    } catch (e) {
                      setError((e as Error).message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Confirmer la suppression
                </button>
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => setRemoving(null)}
                >
                  Annuler
                </button>
              </div>
            </section>
          )}
          <section
            id="archived-characters"
            className="memory-card"
            hidden={archives === null}
          >
            {archives && (
              <>
                <h3>Personnages archivés</h3>
                {!archives.length && <p>Aucun personnage archivé.</p>}
                {archives.map((item) => (
                  <p key={item.id}>
                    {item.name}{" "}
                    <button
                      disabled={busy}
                      className="secondary"
                      onClick={async () => {
                        setBusy(true);
                        setError("");
                        try {
                          await request(`/api/characters/${item.id}/restore`, {
                            confirmation: item.name,
                          });
                          setArchives(archives.filter((a) => a.id !== item.id));
                          await load();
                          await onChanged?.();
                          setNotice("Personnage restauré.");
                        } catch (e) {
                          setError((e as Error).message);
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      Restaurer {item.name}
                    </button>
                  </p>
                ))}
              </>
            )}
          </section>
          {!characters.length && (
            <div className="empty">
              <span className="empty-symbol">◇</span>
              <h2>Qui aimerais-tu rencontrer ?</h2>
              <p>
                Crée ton premier personnage. Aucun modèle IA n’est nécessaire
                pour rédiger sa fiche.
              </p>
            </div>
          )}
        </>
      ) : mode === "evolution" && detail ? (
        <CharacterEvolution
          id={detail.id}
          name={detail.form.name}
          onBack={() => {
            setMode("list");
            void load().catch((e) => setError(e.message));
          }}
        />
      ) : mode === "edit" ? (
        <>
          <button
            className="text-button"
            disabled={busy || mediaBusy}
            onClick={() => {
              setMode("list");
              void load().catch((e) => setError(e.message));
              setError("");
              setNotice("");
            }}
          >
            ← Tous les personnages
          </button>
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
            className="character-form character-creation-form persona-form"
          >
            <div
              className="persona-editor-heading character-editor-heading"
              ref={stepHeading}
            >
              <div className="persona-editing-label">
                <Avatar
                  src={characters.find((c) => c.id === detail?.id)?.avatarUrl}
                  crop={characters.find((c) => c.id === detail?.id)?.avatarCrop}
                  name={form.name || "Nouveau personnage"}
                />
                <h2>{form.name || "Nouveau personnage"}</h2>
                {dirty && (
                  <span className="persona-draft-indicator">
                    Non enregistré
                  </span>
                )}
              </div>
              <span className="muted">
                Rubrique {step + 1} / {sections.length} · seul le nom est
                obligatoire
              </span>
            </div>
            <div className="persona-editor">
              <nav
                className="persona-steps"
                aria-label="Rubriques du personnage"
              >
                {sections.map((label, index) => (
                  <button
                    type="button"
                    key={label}
                    className={`persona-step-link${index === step ? " active" : ""}`}
                    aria-current={index === step ? "step" : undefined}
                    disabled={busy || mediaBusy}
                    onClick={() => navigateStep(index)}
                  >
                    <span className="persona-step-number">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span>{label}</span>
                  </button>
                ))}
              </nav>
              <div className="persona-step-content">
                <fieldset
                  className="persona-step"
                  hidden={step !== 0}
                  disabled={busy || mediaBusy}
                >
                  <legend>Présentation</legend>
                  <div className="field-row">
                    <label className="character-field">
                      Nom *
                      <input
                        required
                        maxLength={100}
                        value={form.name}
                        onChange={(e) => update("name", e.target.value)}
                        placeholder="Comment s’appelle le personnage ?"
                      />
                    </label>
                    <label className="character-field">
                      Genre
                      <select
                        aria-label="Genre"
                        value={form.gender}
                        onChange={(e) => {
                          setForm({
                            ...form,
                            gender: e.target.value,
                            pronouns:
                              e.target.value === "homme"
                                ? "il"
                                : e.target.value === "femme"
                                  ? "elle"
                                  : form.pronouns,
                          });
                        }}
                      >
                        <option value="">Choisir…</option>
                        <option value="homme">Homme</option>
                        <option value="femme">Femme</option>
                      </select>
                    </label>
                  </div>
                  {field(
                    "description",
                    "L’essentiel de son histoire · facultatif",
                    "Ex. 29 ans, guitariste, vient de rejoindre une nouvelle équipe. Quelques faits stables et un objectif suffisent.",
                    4,
                  )}
                  <p className="muted">
                    Garde ici les faits fondamentaux. Le contexte de sa
                    rencontre avec ton persona appartient à l’histoire, ses
                    souvenirs se construiront ensuite.
                  </p>
                </fieldset>
                <fieldset
                  className="persona-step"
                  hidden={step !== 1}
                  disabled={busy || mediaBusy}
                >
                  <legend>Sa personnalité</legend>
                  <p className="muted">
                    Pour jouer des flashbacks, définis d’abord le socle commun,
                    puis les périodes de vie. Le profil sans date est facultatif
                    et sert aux histoires sans horloge ou sans période datée
                    (hors flashbacks).
                  </p>
                  <details className="trait-presets personality-section">
                    <summary>
                      <span className="personality-section-label">
                        <strong>01 · Nature fondamentale</strong>
                        <span>Les traits conservés à chaque époque.</span>
                      </span>
                      <span className="personality-section-count">
                        {splitPersonality(fundamental).selected.length} trait(s)
                      </span>
                    </summary>
                    <p className="muted">
                      Choisis uniquement les traits réellement présents dès le
                      passé. Les nuances privées ou acquises plus tard ne
                      doivent pas être placées ici.
                    </p>
                    <CharacterPersonality
                      value={fundamental}
                      onChange={(value) => updateTimeline(value, periods)}
                      disabled={busy || mediaBusy}
                    />
                    {splitPersonality(form.personality).selected.length > 0 && (
                      <div className="personality-transfer">
                        <p className="muted">
                          Déplacer un trait du profil sans date vers le socle :
                        </p>
                        <div
                          className="character-chips"
                          aria-label="Déplacer des traits vers le socle"
                        >
                          {splitPersonality(form.personality).selected.map(
                            (id) => {
                              const option = TRAIT_GROUPS.flatMap((g) => [
                                ...g.options,
                              ]).find((o) => o.id === id)!;
                              return (
                                <button
                                  type="button"
                                  className="secondary"
                                  key={id}
                                  disabled={
                                    !canToggleTrait(
                                      splitPersonality(fundamental).selected,
                                      id,
                                    )
                                  }
                                  onClick={() =>
                                    updateTimeline(
                                      formatTraits(
                                        [
                                          ...splitPersonality(fundamental)
                                            .selected,
                                          id,
                                        ],
                                        splitPersonality(fundamental).custom,
                                      ),
                                      periods,
                                      toggleTrait(form.personality, id),
                                    )
                                  }
                                >
                                  ↑ {option.label}
                                </button>
                              );
                            },
                          )}
                        </div>
                      </div>
                    )}
                  </details>
                  <details className="trait-presets personality-section">
                    <summary>
                      <span className="personality-section-label">
                        <strong>02 · Profil évolutif sans date</strong>
                        <span>Profil de secours · facultatif.</span>
                      </span>
                      <span className="personality-section-count">
                        {splitPersonality(form.personality).selected.length}{" "}
                        trait(s)
                      </span>
                    </summary>
                    <p className="muted">
                      Utilisé dans les histoires sans horloge, ou sans période
                      datée. Jamais importé automatiquement dans un flashback.
                      Tu peux copier ce profil dans une période datée à l’étape
                      03.
                    </p>
                    <CharacterPersonality
                      value={form.personality}
                      onChange={(text) => update("personality", text)}
                      disabled={busy || mediaBusy}
                    />
                  </details>
                  <details className="trait-presets personality-section">
                    <summary>
                      <span className="personality-section-label">
                        <strong>03 · Périodes de vie</strong>
                        <span>
                          Les traits qui changent au fil de l’histoire.
                        </span>
                      </span>
                      <span className="personality-section-count">
                        {periods.length} période(s)
                      </span>
                    </summary>
                    <div className="personality-periods">
                      <p className="muted">
                        Une période commence à sa date fictive et reste active
                        jusqu’à la suivante. Renseigne tous les traits évolutifs
                        valables à cette époque, sans répéter le socle.
                      </p>
                      {!periods.length && (
                        <p className="muted">
                          Aucune période pour le moment. Ajoute par exemple «
                          Université » et « Vie adulte ».
                        </p>
                      )}
                      {periods.map((period, index) => (
                        <details
                          className="trait-presets personality-life-period"
                          key={index}
                          ref={(element) => {
                            if (element && pendingPeriod.current === index) {
                              element.open = true;
                              pendingPeriod.current = null;
                            }
                          }}
                        >
                          <summary>
                            {period.label || "Nouvelle période"}{" "}
                            <small>
                              {period.startsAt.replace("T", " · ") ||
                                "Date à définir"}{" "}
                              ·{" "}
                              {
                                splitPersonality(period.personality).selected
                                  .length
                              }{" "}
                              trait(s)
                            </small>
                          </summary>
                          <div className="field-row">
                            <label className="character-field">
                              Nom de la période
                              <input
                                maxLength={100}
                                value={period.label}
                                onChange={(e) =>
                                  updateTimeline(
                                    fundamental,
                                    periods.map((p, i) =>
                                      i === index
                                        ? { ...p, label: e.target.value }
                                        : p,
                                    ),
                                  )
                                }
                              />
                            </label>
                            <label className="character-field">
                              À partir du
                              <input
                                type="datetime-local"
                                value={period.startsAt}
                                onChange={(e) =>
                                  updateTimeline(
                                    fundamental,
                                    periods.map((p, i) =>
                                      i === index
                                        ? { ...p, startsAt: e.target.value }
                                        : p,
                                    ),
                                  )
                                }
                              />
                            </label>
                          </div>
                          <CharacterPersonality
                            value={period.personality}
                            onChange={(personality) =>
                              updateTimeline(
                                fundamental,
                                periods.map((p, i) =>
                                  i === index ? { ...p, personality } : p,
                                ),
                              )
                            }
                            disabled={busy || mediaBusy}
                          />
                          <button
                            type="button"
                            className="secondary"
                            onClick={() =>
                              updateTimeline(
                                fundamental,
                                periods.filter((_, i) => i !== index),
                              )
                            }
                          >
                            Retirer cette période
                          </button>
                        </details>
                      ))}
                      <div className="actions">
                        <button
                          type="button"
                          className="secondary"
                          disabled={periods.length >= MAX_PERSONALITY_PERIODS}
                          onClick={() => addPersonalityPeriod()}
                        >
                          + Ajouter une période
                        </button>
                        <button
                          type="button"
                          className="secondary"
                          disabled={
                            !form.personality ||
                            periods.length >= MAX_PERSONALITY_PERIODS
                          }
                          onClick={() => addPersonalityPeriod(form.personality)}
                        >
                          + Copier le profil sans date
                        </button>
                      </div>
                    </div>
                  </details>
                  {temporalIssues.length > 0 && (
                    <p className="error" role="alert">
                      {temporalIssues.join(" · ")}
                    </p>
                  )}
                  <div className="field-row">
                    {field(
                      "tone",
                      "Sa voix · facultatif",
                      "Naturel, direct, doux…",
                      2,
                    )}
                    {field(
                      "humor",
                      "Humour · facultatif",
                      "Sarcasme léger, humour sec…",
                      2,
                    )}
                  </div>
                </fieldset>
                <fieldset
                  className="persona-step"
                  hidden={step !== 2}
                  disabled={busy || mediaBusy}
                >
                  <legend>
                    Apparence et images{" "}
                    <small>
                      {mediaDirty ? "Images à enregistrer" : "Facultatif"}
                    </small>
                  </legend>
                  {field(
                    "appearance",
                    "Apparence physique",
                    "Quelques détails stables : silhouette, cheveux, signes distinctifs…",
                    4,
                  )}
                  <CharacterGallery
                    key={galleryKey}
                    ref={gallery}
                    id={detail?.id}
                    disabled={busy}
                    onWorking={setMediaBusy}
                    onPendingChange={setMediaDirty}
                    onAppearance={(text) => update("appearance", text)}
                    onChanged={onChanged}
                  />
                </fieldset>
                <fieldset
                  className="persona-step"
                  hidden={step !== 3}
                  disabled={busy || mediaBusy}
                >
                  <legend>Valeurs et limites</legend>
                  <p className="muted">
                    Ajoute uniquement les éléments qui changent réellement son
                    comportement. Pas besoin de répéter sa personnalité ou son
                    histoire.
                  </p>
                  {field("pronouns", "Pronoms", "il, elle, iel…", 1)}
                  <div className="field-row">
                    {field(
                      "values",
                      "Valeurs",
                      "Exemple : loyauté — tient ses engagements même quand cela devient inconfortable. Choisis 2 ou 3 valeurs et montre comment elles influencent ses décisions.",
                    )}
                    {field(
                      "motivations",
                      "Motivations",
                      `Objectif concret : …
Pourquoi cela compte : …
Obstacle ou hésitation : …
Ce qui peut le faire évoluer : …`,
                    )}
                  </div>
                  <div className="field-row">
                    {field(
                      "responseLength",
                      "Longueur des réponses",
                      "1 à 3 phrases",
                      2,
                    )}
                    {field(
                      "boundaries",
                      "Ses limites et refus",
                      "Ce qu’il ne ferait pas ou ne dirait pas.",
                    )}
                  </div>
                </fieldset>
                <fieldset
                  className="persona-step"
                  hidden={step !== 4}
                  disabled={busy || mediaBusy}
                >
                  <legend>
                    Exemples de dialogue{" "}
                    <small>{form.examples.length || "Facultatif"}</small>
                  </legend>
                  <p className="muted">
                    Varie les situations : humour, désaccord, affection, moment
                    ordinaire. Chaque exemple reste fictif. Jusqu’à 12 exemples
                    conservés ; un seul au maximum sert au prompt pour limiter
                    son poids.
                  </p>
                  {form.examples.map((example, index) => (
                    <div className="dialogue-example" key={index}>
                      <div className="memory-top">
                        <h3>Exemple {index + 1}</h3>
                        <button
                          type="button"
                          className="text-button"
                          disabled={busy}
                          onClick={() =>
                            setForm({
                              ...form,
                              examples: form.examples.filter(
                                (_, i) => i !== index,
                              ),
                            })
                          }
                        >
                          Retirer l’exemple {index + 1}
                        </button>
                      </div>
                      {(
                        [
                          ["situation", "Situation"],
                          ["user", "Message du persona"],
                          ["reply", "Réponse idéale du personnage"],
                        ] as const
                      ).map(([key, label]) => (
                        <label className="character-field" key={key}>
                          {label} {index + 1}
                          <textarea
                            required
                            disabled={busy}
                            maxLength={2000}
                            rows={3}
                            value={example[key]}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                examples: form.examples.map((old, i) =>
                                  i === index
                                    ? { ...old, [key]: e.target.value }
                                    : old,
                                ),
                              })
                            }
                          />
                        </label>
                      ))}
                    </div>
                  ))}
                  <button
                    type="button"
                    className="secondary"
                    disabled={busy || form.examples.length >= 12}
                    onClick={() =>
                      setForm({
                        ...form,
                        examples: [
                          ...form.examples,
                          { situation: "", user: "", reply: "" },
                        ],
                      })
                    }
                  >
                    + Ajouter un exemple
                  </button>
                </fieldset>
                {detail && (
                  <fieldset
                    className="persona-step"
                    hidden={step !== 5}
                    disabled={busy || mediaBusy}
                  >
                    <legend>Histoires et versions</legend>
                    <div className="actions">
                      <button
                        type="button"
                        className="secondary"
                        disabled={dirty || busy || mediaBusy}
                        onClick={() => setMode("evolution")}
                      >
                        Voir son évolution
                      </button>
                      <button
                        type="button"
                        className="secondary"
                        disabled={dirty || busy || mediaBusy}
                        onClick={() => void prepareStory(detail)}
                      >
                        Commencer une histoire
                      </button>
                    </div>
                    {onStory && (
                      <CharacterStories
                        characterId={detail.id}
                        onOpen={onStory}
                        disabled={dirty || busy || mediaBusy}
                      />
                    )}
                  </fieldset>
                )}
              </div>
            </div>
            <div className="persona-savebar">
              <div className="persona-save-status" role="status">
                <strong>
                  {dirty
                    ? "Brouillon modifié"
                    : detail
                      ? "Fiche enregistrée"
                      : "Nouveau personnage"}
                </strong>
                <small>
                  {personalityInvalid
                    ? "Vérifie sa personnalité."
                    : "Les anciennes versions restent conservées."}
                </small>
              </div>
              <div className="persona-step-actions">
                <button
                  type="button"
                  className="secondary"
                  disabled={step === 0 || busy || mediaBusy}
                  onClick={() => navigateStep(step - 1)}
                >
                  ← Précédent
                </button>
                {step < sections.length - 1 && (
                  <button
                    type="button"
                    className="secondary"
                    disabled={busy || mediaBusy}
                    onClick={() => navigateStep(step + 1)}
                  >
                    Suivant →
                  </button>
                )}
                <button
                  disabled={
                    busy || mediaBusy || !form.name.trim() || personalityInvalid
                  }
                >
                  {busy ? "Enregistrement…" : "Enregistrer la fiche"}
                </button>
              </div>
            </div>
          </form>
          {detail && step === 5 && (
            <details>
              <summary>Versions conservées ({detail.versions.length})</summary>
              {detail.versions.map((version) => (
                <p key={version.version}>
                  Version {version.version} · {version.name} ·{" "}
                  {version.createdAt}{" "}
                  <button
                    type="button"
                    className="secondary"
                    disabled={busy || mediaBusy || mediaDirty}
                    onClick={async () => {
                      setBusy(true);
                      setError("");
                      try {
                        setPreview(
                          await request<Detail>(
                            `/api/characters/${detail.id}/versions/${version.version}`,
                          ),
                        );
                      } catch (e) {
                        setError((e as Error).message);
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    Consulter la version {version.version}
                  </button>
                </p>
              ))}
            </details>
          )}
          {preview && detail && step === 5 && (
            <section className="memory-card" aria-label="Ancienne version">
              <h3>
                Version {preview.version} — {preview.form.name}
              </h3>
              <p>
                La restauration chargera cette version dans le formulaire.
                Enregistre ensuite la fiche pour créer une nouvelle version. Les
                images, l’avatar, les conversations et les bilans d’évolution
                restent séparés.
              </p>
              <dl>
                {Object.entries(preview.form)
                  .filter(
                    ([key]) =>
                      ![
                        "exampleSituation",
                        "exampleUser",
                        "exampleReply",
                      ].includes(key),
                  )
                  .map(([key, value]) => (
                    <div key={key}>
                      <dt>
                        {
                          (
                            {
                              name: "Nom",
                              gender: "Genre",
                              pronouns: "Pronoms",
                              description: "Présentation",
                              appearance: "Apparence physique",
                              personality: "Personnalité",
                              fundamentalPersonality: "Nature fondamentale",
                              personalityPeriods: "Périodes de personnalité",
                              values: "Valeurs",
                              motivations: "Motivations",
                              tone: "Ton",
                              humor: "Humour",
                              responseLength: "Longueur des réponses",
                              boundaries: "Limites",
                              examples: "Exemples de dialogue",
                            } as Record<string, string>
                          )[key]
                        }
                      </dt>
                      <dd className="preserve">
                        {Array.isArray(value)
                          ? value
                              .map((item, index) =>
                                "startsAt" in item
                                  ? `${item.label} · ${item.startsAt}\n${item.personality}`
                                  : `Exemple ${index + 1}\nSituation : ${item.situation}\nPersona : ${item.user}\nPersonnage : ${item.reply}`,
                              )
                              .join("\n\n")
                          : value || "Non renseigné"}
                      </dd>
                    </div>
                  ))}
              </dl>
              <button
                type="button"
                disabled={busy || mediaBusy || mediaDirty}
                onClick={() => {
                  setForm({
                    ...preview.form,
                    ...(detail.form.fundamentalPersonality !== undefined &&
                    preview.form.fundamentalPersonality === undefined
                      ? { fundamentalPersonality: "", personalityPeriods: [] }
                      : {}),
                  });
                  navigateStep(0);
                  setNotice(
                    `Version ${preview.version} chargée dans le formulaire. Enregistre la fiche pour confirmer la restauration.`,
                  );
                  setPreview(null);
                }}
              >
                Restaurer cette version dans le formulaire
              </button>
              <button
                type="button"
                className="text-button"
                onClick={() => setPreview(null)}
              >
                Fermer
              </button>
            </section>
          )}
        </>
      ) : (
        <>
          <button
            className="text-button"
            disabled={busy}
            onClick={() => setMode("edit")}
          >
            ← Revenir à la fiche
          </button>
          <h2>Une histoire avec {detail?.form.name}</h2>
          <p className="muted">
            La relation et la scène sont propres à cette histoire. Elles ne
            changent pas sa fiche permanente.
          </p>
          <form
            className="character-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!detail) return;
              setBusy(true);
              setError("");
              try {
                const { personaName, personaDescription, ...rest } = story;
                const result = await request<{ conversationId: number }>(
                  `/api/characters/${detail.id}/stories`,
                  {
                    ...rest,
                    ...(persona === "new"
                      ? { personaName, personaDescription }
                      : { personaId: Number(persona) }),
                  },
                );
                await onStarted(result.conversationId);
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <fieldset disabled={busy}>
              <legend>Le point de départ</legend>
              <label className="character-field">
                Titre de l’histoire *
                <input
                  required
                  maxLength={200}
                  value={story.title}
                  onChange={(e) =>
                    setStory({ ...story, title: e.target.value })
                  }
                />
              </label>
              <label className="character-field">
                Date et heure initiales (facultatif)
                <input
                  type="datetime-local"
                  value={story.storyTime}
                  onChange={(e) =>
                    setStory({ ...story, storyTime: e.target.value })
                  }
                />
                <small className="muted">
                  Le temps de l’histoire est indépendant de l’heure de ton PC.
                </small>
              </label>
              <fieldset className="story-persona-picker">
                <legend>Ton persona</legend>
                <div className="story-persona-options">
                  {personas.map((p) => (
                    <label className="story-persona-choice" key={p.id}>
                      <input
                        type="radio"
                        name="story-persona"
                        aria-label={p.name}
                        value={p.id}
                        checked={persona === String(p.id)}
                        onChange={() => setPersona(String(p.id))}
                      />
                      <Avatar
                        src={p.avatarUrl}
                        name={p.name}
                        crop={p.avatarCrop}
                        className="story-persona-avatar"
                      />
                      <span>
                        <strong>{p.name}</strong>
                        <small>
                          {persona === String(p.id)
                            ? "Sélectionné"
                            : p.isDefault
                              ? "Par défaut"
                              : "Choisir ce persona"}
                        </small>
                      </span>
                    </label>
                  ))}
                  <label className="story-persona-choice">
                    <input
                      type="radio"
                      name="story-persona"
                      aria-label="Créer un persona"
                      value="new"
                      checked={persona === "new"}
                      onChange={() => setPersona("new")}
                    />
                    <span
                      className="story-persona-avatar avatar-fallback"
                      aria-hidden="true"
                    >
                      +
                    </span>
                    <span>
                      <strong>Créer un persona</strong>
                      <small>Une nouvelle fiche pour cette histoire</small>
                    </span>
                  </label>
                </div>
              </fieldset>
              {persona === "new" && (
                <label className="character-field">
                  Nom de ton persona *
                  <input
                    required
                    maxLength={100}
                    value={story.personaName}
                    onChange={(e) =>
                      setStory({ ...story, personaName: e.target.value })
                    }
                  />
                </label>
              )}
              {persona === "new" && (
                <label className="character-field">
                  Description de ton persona
                  <textarea
                    rows={8}
                    maxLength={8000}
                    value={story.personaDescription}
                    placeholder="Identité, apparence, personnalité et passé connu de la personne que tu incarnes."
                    onChange={(e) =>
                      setStory({ ...story, personaDescription: e.target.value })
                    }
                  />
                </label>
              )}
              <p className="muted">
                Retrouve et complète tes fiches dans « Personas ». Les
                changements d’un persona s’appliqueront à ses prochaines
                conversations.
              </p>
              {(
                [
                  [
                    "relationship",
                    "Relation initiale",
                    "Amis, inconnus, collègues…",
                  ],
                  [
                    "initialContext",
                    "Leur histoire avant cette rencontre",
                    "Ce qu’ils savent déjà l’un de l’autre.",
                  ],
                  ["location", "Lieu de départ", "Où commence la scène ?"],
                  [
                    "scene",
                    "Première scène",
                    "Que se passe-t-il au moment où la conversation commence ?",
                  ],
                ] as const
              ).map(([key, label, placeholder]) => (
                <label className="character-field" key={key}>
                  {label}
                  <textarea
                    rows={3}
                    maxLength={8000}
                    placeholder={placeholder}
                    value={story[key]}
                    onChange={(e) =>
                      setStory({ ...story, [key]: e.target.value })
                    }
                  />
                </label>
              ))}
            </fieldset>
            <button
              disabled={
                busy ||
                !story.title.trim() ||
                (persona === "new" && !story.personaName.trim())
              }
            >
              {busy
                ? "Ouverture…"
                : "Créer l’histoire et ouvrir la conversation"}
            </button>
          </form>
        </>
      )}
    </section>
  );
}
