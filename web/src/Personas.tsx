import { Avatar, type AvatarCrop } from "./Avatar";
import { CharacterGallery, type GalleryHandle } from "./CharacterGallery";
import { useEffect, useState, useRef } from "react";
import { createPortal } from "react-dom";
import { PersonalityGuide } from "./PersonalityGuide";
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
    title: "Présentation",
    help: "Le socle de ton persona. Conserve ici les faits stables ; laisse vide ce que tu n’as pas encore défini.",
  },
  {
    id: "appearance",
    title: "Apparence et images",
    help: "Donne-lui un visage et quelques repères visuels. Tu peux ajouter des images maintenant ou plus tard.",
  },
  {
    id: "timeline",
    title: "Passé et présent",
    help: "Sépare ce qui l’a construit de sa situation actuelle. Cette fiche accompagne toutes ses histoires : leurs relations et scènes particulières se définissent au début de chaque histoire.",
  },
  {
    id: "personality",
    title: "Personnalité",
    help: "Décris des comportements selon la situation plutôt qu’une liste d’adjectifs. Tes réactions pendant le jeu restent libres.",
  },
  {
    id: "relationships",
    title: "Relations et limites",
    help: "Ces repères aident le personnage à adapter son comportement sans présumer d’une intimité ni de ton accord.",
  },
  {
    id: "details",
    title: "Voix et habitudes",
    help: "Quelques détails concrets suffisent pour donner de la présence à ton persona.",
  },
  {
    id: "knowledge",
    title: "Informations et secrets",
    help: "Le dossier sert de repère de cohérence au modèle. Il ne signifie pas que le personnage sait déjà tout de ton persona.",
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
    [notice, setNotice] = useState("");
  const gallery = useRef<GalleryHandle>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState("");
  const picker = useRef<HTMLDivElement>(null);
  const pickerTrigger = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState(0);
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
    setStep(next);
    stepHeading.current?.scrollIntoView({
      block: "start",
      behavior: "instant",
    });
  }
  async function load() {
    const response = await fetch("/api/personas");
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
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
    setGalleryKey((previous) => previous + 1);
    setId(item?.id ?? null);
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
  const actions = (
    <div className="persona-directory-actions">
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
            <small>
              {items.length} persona{items.length !== 1 ? "s" : ""}
              {currentPersona?.isDefault ? " · Par défaut" : ""}
            </small>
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
                  className={id === item.id ? "persona-selected" : "secondary"}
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
      <button
        type="button"
        className="persona-create"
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
      {notice && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}
      <form
        className="character-form persona-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (
            busy ||
            mediaBusy ||
            !form.name.trim() ||
            profileLength > PERSONA_PROFILE_LIMIT
          )
            return;
          setBusy(true);
          setError("");
          setNotice("");
          try {
            const response = await fetch(
              id ? `/api/personas/${id}` : "/api/personas",
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(form),
              },
            );
            const result = await response.json();
            if (!response.ok) throw new Error(result.error);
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
        <div className="persona-editor-heading" ref={stepHeading}>
          <div className="persona-editing-label">
            <h2>
              {id === null
                ? "Nouveau persona"
                : form.name.trim() || "Fiche du persona"}
            </h2>
            {dirty && (
              <span className="persona-draft-indicator">Non enregistré</span>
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
        <div className="persona-editor">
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
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span>{section.title}</span>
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
                <legend>
                  {section.title}{" "}
                  <small>
                    {index + 1}/{sections.length}
                  </small>
                </legend>
                <p className="muted">{section.help}</p>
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
                    </div>
                    <label className="character-field">
                      Présentation générale
                      <textarea
                        aria-label="Présentation générale"
                        rows={5}
                        maxLength={8000}
                        value={form.description}
                        placeholder="L’essentiel de son identité en quelques phrases. Les détails ont leurs champs ci-dessous ; ton ancienne description est conservée ici."
                        onChange={(e) =>
                          setForm({ ...form, description: e.target.value })
                        }
                      />
                    </label>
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
                  <PersonalityGuide
                    key={id ?? "new"}
                    disabled={busy || mediaBusy}
                    onApply={(text) => profileField("personality", text)}
                  />
                )}
                <div className="persona-fields-grid">
                  {PERSONA_FIELDS.filter((field) =>
                    field.key === "appearance"
                      ? section.id === "appearance"
                      : field.section === section.id,
                  ).map((field) => (
                    <label className="character-field" key={field.key}>
                      {field.label}
                      <span className="muted field-guidance">{field.hint}</span>
                      <textarea
                        aria-label={field.label}
                        rows={
                          field.key === "past" || field.key === "present"
                            ? 7
                            : 5
                        }
                        maxLength={8000}
                        value={form.profile[field.key]}
                        onChange={(e) =>
                          profileField(field.key, e.target.value)
                        }
                      />
                    </label>
                  ))}
                </div>
                {section.id === "appearance" && (
                  <CharacterGallery
                    key={galleryKey}
                    ref={gallery}
                    id={id ?? undefined}
                    entity="persona"
                    disabled={busy}
                    onWorking={setMediaBusy}
                    onPendingChange={setMediaDirty}
                    onAppearance={(text) => profileField("appearance", text)}
                  />
                )}
              </fieldset>
            ))}
            <details className="persona-form-help">
              <summary>À savoir sur l’enregistrement et le contexte</summary>
              <p className="muted">
                Fiche détaillée : {profileLength.toLocaleString("fr-FR")} /{" "}
                {PERSONA_PROFILE_LIMIT.toLocaleString("fr-FR")} caractères.
                Évite les répétitions : la fiche est envoyée au modèle avec
                celle du personnage et les échanges récents.
              </p>
              <p className="muted">
                Modifier ce persona concerne les prochains échanges de toutes
                ses histoires. Les messages déjà envoyés et le persona associé à
                chaque histoire restent conservés. Les données privées ne
                doivent pas être traitées comme connues du personnage.
              </p>
            </details>
          </div>
        </div>
        <div className="persona-savebar">
          <div className="persona-save-status" role="status">
            <strong>
              {notice
                ? "Persona enregistré"
                : dirty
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
                  : profileLength > PERSONA_PROFILE_LIMIT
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
                busy ||
                mediaBusy ||
                !form.name.trim() ||
                profileLength > PERSONA_PROFILE_LIMIT
              }
            >
              {busy ? "Enregistrement…" : "Enregistrer"}
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}
