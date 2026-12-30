import { Avatar, type AvatarCrop } from "./Avatar";
import { CastingHero } from "./CastingHero";
import { CharacterGallery, type GalleryHandle } from "./CharacterGallery";
import { useEffect, useState, useRef } from "react";
import { createPortal } from "react-dom";
import { CharacterPersonality } from "./CharacterPersonality";
import { splitPersonality, TRAIT_GROUPS } from "./character-personality";
import { request } from "./api";
import { useToast } from "./Toast";
import {
  PERSONA_FIELDS,
  PERSONA_PROFILE_LIMIT,
  emptyPersonaProfile,
  readPersonaProfile,
  type PersonaProfile,
} from "../../src/persona/persona-profile";
type Persona = {
  id: number;
  name: string;
  pronouns: string | null;
  description: string;
  isDefault: number;
  profile?: PersonaProfile;
  avatarUrl?: string | null;
  avatarCrop?: AvatarCrop;
};
type Form = {
  name: string;
  pronouns: string;
  description: string;
  isDefault: boolean;
  profile: PersonaProfile;
};
const blank = (): Form => ({
  name: "",
  pronouns: "",
  description: "",
  isDefault: false,
  profile: emptyPersonaProfile(),
});
const sections = [
  {
    id: "identity",
    title: "Identité",
    headline: "Donne-lui un nom.",
    help: "Quelques repères suffisent pour commencer. Seul le nom est obligatoire.",
  },
  {
    id: "appearance",
    title: "Apparence",
    headline: "Donne-lui un visage.",
    help: "Donne-lui un visage et quelques repères visuels. Tu peux ajouter des images maintenant ou plus tard.",
  },
  {
    id: "personality",
    title: "Personnalité",
    headline: "Affirme son caractère.",
    help: "Choisis ses tendances. Tes réactions pendant le jeu restent libres.",
  },
  {
    id: "universe",
    title: "Univers",
    headline: "Imagine son histoire.",
    help: "Son passé, son quotidien et ce que les autres peuvent réellement connaître de lui.",
  },
] as const;
function searchKey(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr");
}

export function Personas({
  onChanged,
  headerActions,
}: {
  onChanged?: () => Promise<void>;
  headerActions?: HTMLElement | null;
}) {
  const [items, setItems] = useState<Persona[]>([]),
    [id, setId] = useState<number | null>(null),
    [form, setForm] = useState<Form>(blank),
    [baseline, setBaseline] = useState(() => JSON.stringify(blank())),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    setNotice = useToast();
  const gallery = useRef<GalleryHandle>(null);
  const [editing, setEditing] = useState(false);
  const [featuredId, setFeaturedId] = useState<number | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState("");
  const picker = useRef<HTMLDivElement>(null);
  const pickerTrigger = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState("forward");
  const [avatarPreview, setAvatarPreview] = useState<{
    src: string | null;
    crop: AvatarCrop;
  } | null>(null);
  const stepHeading = useRef<HTMLDivElement>(null);
  const [mediaBusy, setMediaBusy] = useState(false),
    [mediaDirty, setMediaDirty] = useState(false),
    [galleryKey, setGalleryKey] = useState(0);
  const dirty = JSON.stringify(form) !== baseline || mediaDirty;
  const profileLength = Object.values(form.profile).join("").length;
  const filled = [
    form.name,
    form.pronouns,
    form.description,
    form.profile.gender,
    ...PERSONA_FIELDS.map((field) => form.profile[field.key]),
  ].filter((value) => value.trim()).length;
  const fieldCount = PERSONA_FIELDS.length + 4;
  const currentPersona = items.find((item) => item.id === id);
  const invalidProfile =
    profileLength > PERSONA_PROFILE_LIMIT ||
    Object.values(form.profile).some((value) => value.length > 8000);
  const traits = splitPersonality(form.profile.personality).selected;
  const traitLabels = TRAIT_GROUPS.flatMap((group) => [...group.options])
    .filter((option) => traits.includes(option.id))
    .map((option) => option.label);
  const complete = [
    !!form.name.trim(),
    !!(
      avatarPreview?.src ||
      currentPersona?.avatarUrl ||
      form.profile.appearance.trim()
    ),
    [
      form.profile.personality,
      form.profile.values,
      form.profile.motivations,
      form.profile.fears,
    ].some((value) => value.trim()),
    [
      form.profile.past,
      form.profile.present,
      form.profile.relationships,
      form.profile.boundaries,
      form.profile.speech,
      form.profile.habits,
      form.profile.sharedKnowledge,
      form.profile.privateInfo,
    ].some((value) => value.trim()),
  ];
  const featured =
    items.find((item) => item.id === featuredId) ??
    items.find((item) => item.isDefault) ??
    items[0];
  const filteredItems = items
    .filter((item) => searchKey(item.name).includes(searchKey(query.trim())))
    .sort(
      (a, b) => b.isDefault - a.isDefault || a.name.localeCompare(b.name, "fr"),
    );
  const locked = busy || mediaBusy;
  function closePicker(restoreFocus = false) {
    setPickerOpen(false);
    setQuery("");
    if (restoreFocus) pickerTrigger.current?.focus();
  }
  useEffect(() => {
    if (!pickerOpen) return;
    search.current?.focus();
    const outside = (event: PointerEvent) => {
      if (!picker.current?.contains(event.target as Node)) {
        setPickerOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [pickerOpen]);
  useEffect(() => {
    if (locked) {
      setPickerOpen(false);
      setQuery("");
    }
  }, [locked]);
  function navigateStep(next: number) {
    setDirection(next < step ? "backward" : "forward");
    setStep(next);
    const top = stepHeading.current?.getBoundingClientRect().top;
    if (top !== undefined && top < 0) {
      stepHeading.current?.scrollIntoView({
        block: "start",
        behavior: "instant",
      });
    }
  }
  async function load() {
    const data = await request<{ personas: Persona[] }>("/api/personas");
    setItems(data.personas);
  }
  useEffect(() => {
    void load().catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  function choose(item?: Persona) {
    if (
      dirty &&
      !window.confirm(
        "Abandonner les modifications non enregistrées de ce persona ?",
      )
    )
      return false;
    const next = item
      ? {
          name: item.name,
          pronouns: item.pronouns ?? "",
          description: item.description,
          isDefault: !!item.isDefault,
          profile: readPersonaProfile(item.profile),
        }
      : blank();
    setMediaDirty(false);
    setAvatarPreview(null);
    setGalleryKey((previous) => previous + 1);
    setId(item?.id ?? null);
    setFeaturedId(item?.id ?? featuredId);
    setEditing(true);
    setStep(0);
    setForm(next);
    setBaseline(JSON.stringify(next));
    setNotice("");
    setError("");
    return true;
  }
  function profileField(key: keyof PersonaProfile, value: string) {
    setForm((previous) => ({
      ...previous,
      profile: { ...previous.profile, [key]: value },
    }));
  }
  function fields(...keys: (keyof PersonaProfile)[]) {
    return (
      <div className="persona-fields-grid">
        {PERSONA_FIELDS.filter((field) => keys.includes(field.key)).map(
          (field) => (
            <label className="character-field" key={field.key}>
              {field.label}
              <span className="muted field-guidance">{field.hint}</span>
              <textarea
                aria-label={field.label}
                rows={4}
                maxLength={8000}
                value={form.profile[field.key]}
                onChange={(e) => profileField(field.key, e.target.value)}
              />
            </label>
          ),
        )}
      </div>
    );
  }
  function backToGallery() {
    if (
      dirty &&
      !window.confirm(
        "Abandonner les modifications non enregistrées de ce persona ?",
      )
    )
      return;
    setForm(blank());
    setBaseline(JSON.stringify(blank()));
    setMediaDirty(false);
    setId(null);
    setEditing(false);
    closePicker();
    setError("");
  }
  async function makeDefault(item: Persona) {
    setBusy(true);
    setError("");
    try {
      await request(`/api/personas/${item.id}`, {
        name: item.name,
        pronouns: item.pronouns ?? "",
        description: item.description,
        isDefault: true,
      });
      await load();
      await onChanged?.();
      setNotice(`${item.name} est maintenant ton persona par défaut.`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const actions = (
    <div className="persona-directory-actions">
      {editing && (
        <div
          className="persona-picker"
          ref={picker}
          onKeyDown={(event) => {
            if (event.key === "Escape" && pickerOpen) {
              event.stopPropagation();
              closePicker(true);
            }
          }}
          onBlur={(event) => {
            if (
              event.relatedTarget &&
              !event.currentTarget.contains(event.relatedTarget)
            ) {
              closePicker();
            }
          }}
        >
          <button
            ref={pickerTrigger}
            type="button"
            className="secondary persona-picker-trigger"
            aria-label="Choisir un persona"
            aria-expanded={pickerOpen}
            aria-controls="persona-picker-options"
            disabled={locked}
            onClick={() => {
              if (pickerOpen) closePicker();
              else setPickerOpen(true);
            }}
          >
            <Avatar
              src={currentPersona?.avatarUrl}
              name={currentPersona?.name || "Nouveau persona"}
              crop={currentPersona?.avatarCrop}
              className="persona-list-avatar"
            />
            <span className="persona-picker-label">
              <strong title={currentPersona?.name}>
                {currentPersona?.name || "Nouveau persona"}
              </strong>
            </span>
            <svg
              className="persona-picker-chevron"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              aria-hidden="true"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>
          {pickerOpen && (
            <div
              className="persona-picker-panel"
              id="persona-picker-options"
              role="region"
              aria-label="Mes personas enregistrés"
            >
              <input
                ref={search}
                type="search"
                placeholder="Rechercher un persona…"
                aria-label="Rechercher un persona"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              <div className="persona-list">
                {filteredItems.map((item) => (
                  <button
                    type="button"
                    className={
                      id === item.id ? "persona-selected" : "secondary"
                    }
                    aria-pressed={id === item.id}
                    disabled={locked}
                    key={item.id}
                    aria-label={`${item.name}${item.isDefault ? " · par défaut" : ""}`}
                    onClick={() => {
                      if (id === item.id || choose(item)) closePicker(true);
                    }}
                  >
                    <Avatar
                      src={item.avatarUrl}
                      name={item.name}
                      crop={item.avatarCrop}
                      className="persona-list-avatar"
                    />
                    <span className="persona-picker-label">
                      <strong title={item.name}>{item.name}</strong>
                      {item.isDefault ? <small>Par défaut</small> : null}
                    </span>
                    {id === item.id && (
                      <span className="persona-picker-check" aria-hidden="true">
                        ✓
                      </span>
                    )}
                  </button>
                ))}
                {filteredItems.length === 0 && (
                  <p className="persona-picker-empty muted">
                    {items.length
                      ? "Aucun résultat."
                      : "Aucun persona enregistré."}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}
      <button
        type="button"
        className="persona-create fragment-create"
        disabled={locked}
        onClick={() => {
          if (choose()) closePicker();
        }}
      >
        + Créer un persona
      </button>
    </div>
  );
  return (
    <section className="persona-workspace">
      {headerActions ? createPortal(actions, headerActions) : actions}
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      {!editing ? (
        <>
          {featured && (
            <CastingHero
              name={featured.name}
              avatarUrl={featured.avatarUrl}
              avatarCrop={featured.avatarCrop}
              label="PERSONA"
              description={
                featured.description || "Un nouveau rôle à inventer."
              }
              actions={
                <button disabled={locked} onClick={() => choose(featured)}>
                  Voir la fiche ↗
                </button>
              }
            />
          )}
          <div
            className="editorial-grid persona-editorial-grid"
            aria-label="Personas enregistrés"
          >
            {items.map((item, index) => (
              <article
                key={item.id}
                className={`editorial-card persona-editorial-card ${featured?.id === item.id ? "featured-card" : ""}`}
              >
                <button
                  type="button"
                  className="persona-portrait-pick"
                  aria-label={`Sélectionner ${item.name}`}
                  aria-pressed={featured?.id === item.id}
                  disabled={locked}
                  onClick={() => setFeaturedId(item.id)}
                >
                  <Avatar
                    src={item.avatarUrl}
                    crop={item.avatarCrop}
                    name={item.name}
                    className="persona-cast-art"
                  />
                  <span className="persona-nameplate">
                    <strong>{item.name}</strong>
                    <small>{String(index + 1).padStart(2, "0")}</small>
                  </span>
                </button>
                {!!item.isDefault && (
                  <span className="persona-cast-badge">PAR DÉFAUT</span>
                )}
                <div className="persona-card-actions">
                  <button
                    type="button"
                    disabled={locked}
                    onClick={() => choose(item)}
                  >
                    Voir la fiche ↗
                  </button>
                  {!item.isDefault && (
                    <button
                      type="button"
                      className="persona-default-action"
                      title="Définir comme persona par défaut"
                      aria-label={`Définir ${item.name} par défaut`}
                      disabled={locked}
                      onClick={() => void makeDefault(item)}
                    >
                      <svg
                        width="19"
                        height="19"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.7"
                        aria-hidden="true"
                      >
                        <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9z" />
                      </svg>
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
          {!items.length && (
            <div className="empty">
              <h2>Crée ton premier persona.</h2>
              <p>Choisis le rôle que tu souhaites incarner.</p>
            </div>
          )}
        </>
      ) : (
        <>
          <button
            type="button"
            className="text-button"
            disabled={locked}
            onClick={backToGallery}
          >
            ← Revenir aux personas
          </button>
          <form
            className="character-form persona-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy || mediaBusy || !form.name.trim() || invalidProfile)
                return;
              setBusy(true);
              setError("");
              setNotice("");
              try {
                const result = await request<{ id: number }>(
                  id ? `/api/personas/${id}` : "/api/personas",
                  form,
                );
                const saved = {
                  ...form,
                  name: form.name.trim(),
                  pronouns: form.pronouns.trim(),
                  description: form.description.trim(),
                  profile: Object.fromEntries(
                    Object.entries(form.profile).map(([key, value]) => [
                      key,
                      value.trim(),
                    ]),
                  ) as PersonaProfile,
                };
                setId(result.id);
                setForm(saved);
                setBaseline(JSON.stringify(saved));
                try {
                  await gallery.current?.flush(result.id);
                } catch (error) {
                  setError(
                    `La fiche du persona est enregistrée. Certaines images ou le cadrage restent à enregistrer : ${(error as Error).message}`,
                  );
                  await load();
                  return;
                }
                await load();
                await onChanged?.();
                setNotice(
                  "Persona, images et avatar enregistrés. Sa fiche détaillée accompagnera les prochains échanges des histoires qui l’utilisent.",
                );
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <div
              className="persona-editor-heading creator-status"
              ref={stepHeading}
            >
              <div className="persona-editing-label">
                <h2>
                  {id === null
                    ? "Nouveau persona"
                    : form.name.trim() || "Fiche du persona"}
                </h2>
                {dirty && (
                  <span className="persona-draft-indicator">
                    Non enregistré
                  </span>
                )}
              </div>
              <div className="persona-progress">
                <div>
                  <strong>
                    {filled} / {fieldCount}
                  </strong>{" "}
                  champs renseignés
                </div>
                <progress
                  value={filled}
                  max={fieldCount}
                  aria-label="Champs renseignés"
                />
              </div>
            </div>
            <div
              className="persona-editor creator-studio"
              data-direction={direction}
            >
              <nav className="persona-steps" aria-label="Rubriques du persona">
                {sections.map((section, index) => (
                  <button
                    type="button"
                    key={section.id}
                    disabled={busy || mediaBusy}
                    className={
                      index === step
                        ? "persona-step-link active"
                        : "persona-step-link"
                    }
                    aria-current={index === step ? "step" : undefined}
                    onClick={() => navigateStep(index)}
                  >
                    <span className="persona-step-number">
                      {complete[index] && index !== step
                        ? "✓"
                        : String(index + 1).padStart(2, "0")}
                    </span>
                    <span>
                      {section.title}
                      <small>
                        {index === step
                          ? "En cours"
                          : complete[index]
                            ? "Renseigné"
                            : "Facultatif"}
                      </small>
                    </span>
                  </button>
                ))}
              </nav>
              <div className="persona-step-content">
                {sections.map((section, index) => (
                  <fieldset
                    disabled={busy || mediaBusy}
                    key={section.id}
                    hidden={index !== step}
                    className="persona-step"
                  >
                    <legend className="creator-legend">{section.title}</legend>
                    <div className="creator-chapter">
                      <span>0{index + 1} / 04</span>
                      <h2>{section.headline}</h2>
                    </div>
                    <p className="muted creator-intro">{section.help}</p>
                    {section.id === "identity" && (
                      <>
                        <div className="persona-identity-grid">
                          <label className="character-field">
                            Nom du persona *
                            <input
                              required
                              maxLength={100}
                              value={form.name}
                              onChange={(e) =>
                                setForm({ ...form, name: e.target.value })
                              }
                            />
                          </label>
                          <label className="character-field">
                            Genre
                            <select
                              aria-label="Genre"
                              value={form.profile.gender}
                              onChange={(e) => {
                                const gender = e.target.value;
                                setForm((previous) => ({
                                  ...previous,
                                  pronouns:
                                    gender === "homme"
                                      ? "il"
                                      : gender === "femme"
                                        ? "elle"
                                        : previous.pronouns,
                                  profile: { ...previous.profile, gender },
                                }));
                              }}
                            >
                              <option value="">Non précisé</option>
                              <option value="homme">Homme</option>
                              <option value="femme">Femme</option>
                            </select>
                          </label>
                        </div>
                        <label className="character-field">
                          Présentation générale
                          <textarea
                            aria-label="Présentation générale"
                            rows={4}
                            maxLength={8000}
                            value={form.description}
                            placeholder="Qui est-il ? Quelques phrases suffisent."
                            onChange={(e) =>
                              setForm({ ...form, description: e.target.value })
                            }
                          />
                        </label>
                        <details className="creator-details">
                          <summary>
                            Préciser son identité <small>Facultatif</small>
                          </summary>
                          <label className="character-field">
                            Pronoms (facultatif)
                            <input
                              maxLength={100}
                              value={form.pronouns}
                              onChange={(e) =>
                                setForm({ ...form, pronouns: e.target.value })
                              }
                            />
                          </label>
                          {fields("dailyLife")}
                        </details>
                        <label className="persona-default-option">
                          <input
                            type="checkbox"
                            checked={form.isDefault}
                            onChange={(e) =>
                              setForm({ ...form, isDefault: e.target.checked })
                            }
                          />
                          Utiliser ce persona par défaut pour les nouvelles
                          histoires
                        </label>
                      </>
                    )}
                    {section.id === "personality" && (
                      <>
                        <CharacterPersonality
                          compact
                          textLimit={8000}
                          value={form.profile.personality}
                          disabled={locked}
                          onChange={(text) => profileField("personality", text)}
                        />
                        <details className="creator-details">
                          <summary>
                            Valeurs, motivations et fragilités{" "}
                            <small>Facultatif</small>
                          </summary>
                          {fields("values", "motivations", "fears")}
                        </details>
                      </>
                    )}
                    {section.id === "universe" && (
                      <>
                        {fields("past", "present")}
                        <details className="creator-details">
                          <summary>
                            Relations et limites <small>Facultatif</small>
                          </summary>
                          {fields("relationships", "boundaries")}
                        </details>
                        <details className="creator-details">
                          <summary>
                            Voix et habitudes <small>Facultatif</small>
                          </summary>
                          {fields("speech", "habits")}
                        </details>
                        <details className="creator-details">
                          <summary>
                            Informations publiques et secrets{" "}
                            <small>Facultatif</small>
                          </summary>
                          {fields("sharedKnowledge", "privateInfo")}
                        </details>
                      </>
                    )}
                    {section.id === "appearance" && (
                      <>
                        {fields("appearance")}
                        <CharacterGallery
                          key={galleryKey}
                          ref={gallery}
                          id={id ?? undefined}
                          entity="persona"
                          disabled={busy}
                          onWorking={setMediaBusy}
                          onPendingChange={setMediaDirty}
                          onAvatarPreview={setAvatarPreview}
                          onAppearance={(text) =>
                            profileField("appearance", text)
                          }
                        />
                      </>
                    )}
                  </fieldset>
                ))}
                <details className="persona-form-help">
                  <summary>
                    À savoir sur l’enregistrement et le contexte
                  </summary>
                  <p className="muted">
                    Fiche détaillée : {profileLength.toLocaleString("fr-FR")} /{" "}
                    {PERSONA_PROFILE_LIMIT.toLocaleString("fr-FR")} caractères.
                    Évite les répétitions : la fiche est envoyée au modèle avec
                    celle du personnage et les échanges récents.
                  </p>
                  <p className="muted">
                    Modifier ce persona concerne les prochains échanges de
                    toutes ses histoires. Les messages déjà envoyés et le
                    persona associé à chaque histoire restent conservés. Les
                    données privées ne doivent pas être traitées comme connues
                    du personnage.
                  </p>
                </details>
              </div>
              <aside className="creator-preview" aria-label="Aperçu du persona">
                <div className="creator-portrait">
                  <Avatar
                    src={
                      avatarPreview
                        ? avatarPreview.src
                        : currentPersona?.avatarUrl
                    }
                    crop={avatarPreview?.crop ?? currentPersona?.avatarCrop}
                    name={form.name.trim() || "?"}
                    className="creator-avatar"
                  />
                  <span className="creator-preview-tag">PERSONA / APERÇU</span>
                </div>
                <div className="creator-preview-body">
                  <h3>{form.name.trim() || "Ton persona"}</h3>
                  <p>
                    {form.description.trim() || "Ton histoire commence ici."}
                  </p>
                  {traitLabels.length > 0 && (
                    <div className="creator-preview-traits">
                      {traitLabels.slice(0, 6).map((label) => (
                        <span key={label}>{label}</span>
                      ))}
                      {traitLabels.length > 6 && (
                        <span>+{traitLabels.length - 6}</span>
                      )}
                    </div>
                  )}
                </div>
              </aside>
            </div>
            <div className="persona-savebar">
              <div className="persona-save-status" role="status">
                <strong>
                  {dirty
                    ? "Brouillon modifié"
                    : id === null
                      ? "Prêt à créer"
                      : "Fiche enregistrée"}
                </strong>
                <small>
                  {error
                    ? "Un problème est survenu : consulte le message en haut de la fiche."
                    : !form.name.trim()
                      ? "Le nom est obligatoire."
                      : invalidProfile
                        ? "La fiche dépasse la limite de caractères."
                        : `${profileLength.toLocaleString("fr-FR")} / ${PERSONA_PROFILE_LIMIT.toLocaleString("fr-FR")} caractères de profil`}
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
                  type="submit"
                  disabled={
                    busy || mediaBusy || !form.name.trim() || invalidProfile
                  }
                >
                  {busy ? "Enregistrement…" : "Enregistrer"}
                </button>
              </div>
            </div>
          </form>
        </>
      )}
    </section>
  );
}
