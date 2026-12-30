import { useState } from "react";
import {
  CHARACTER_PRESETS,
  PERSONALITY_TEXT_LIMIT,
  TRAIT_GROUPS,
  applyPreset,
  canToggleTrait,
  oppositeTraits,
  formatTraits,
  splitPersonality,
  traitConflicts,
  toggleTrait,
} from "./character-personality";

export function CharacterPersonality({
  value,
  onChange,
  disabled,
  compact = false,
  textLimit = PERSONALITY_TEXT_LIMIT,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  compact?: boolean;
  textLimit?: number;
}) {
  const { selected, custom } = splitPersonality(value);
  const [category, setCategory] = useState<string>(TRAIT_GROUPS[0].label);
  const [query, setQuery] = useState("");
  const [detail, setDetail] = useState("");
  const normalize = (text: string) =>
    text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const search = normalize(query.trim());
  const groups = TRAIT_GROUPS.filter(
    (group) => search || group.label === category,
  );
  const conflicts = traitConflicts(selected);
  const selectedOptions = TRAIT_GROUPS.flatMap((g) => [...g.options]).filter(
    (o) => selected.includes(o.id),
  );
  const activePreset = CHARACTER_PRESETS.find(
    (p) =>
      p.traits.length === selected.length &&
      p.traits.every((t) => selected.some((s) => s === t)),
  );
  return (
    <div
      className={`character-personality${compact ? " creator-personality" : ""}`}
    >
      <details className="trait-presets">
        <summary>
          Partir d’un archétype{" "}
          <small>Facultatif · remplace les traits sélectionnés</small>
        </summary>
        <div
          className="character-preset-grid"
          aria-label="Archétypes de personnage"
        >
          {CHARACTER_PRESETS.map((p) => (
            <button
              type="button"
              className={`character-preset${activePreset?.id === p.id ? " selected" : ""}`}
              key={p.id}
              aria-pressed={activePreset?.id === p.id}
              disabled={disabled}
              onClick={(event) => {
                if (
                  compact &&
                  selected.length &&
                  activePreset?.id !== p.id &&
                  !window.confirm(
                    "Remplacer les traits sélectionnés ? Tes nuances personnelles seront conservées.",
                  )
                )
                  return;
                onChange(applyPreset(value, p.id));
                if (compact)
                  event.currentTarget
                    .closest("details")
                    ?.removeAttribute("open");
              }}
            >
              <strong>{p.label}</strong>
              <small>{p.subtitle}</small>
            </button>
          ))}
        </div>
      </details>
      <div className="character-section-heading">
        <div>
          <h3>Ses tendances</h3>
          <p className="muted">
            Combine librement les traits compatibles. Les opposés restent
            indisponibles jusqu’à ce que tu retires le trait sélectionné.
          </p>
        </div>
        <span className="trait-count" aria-live="polite">
          {selected.length} sélectionné{selected.length !== 1 ? "s" : ""}
        </span>
      </div>
      <div className="trait-selection" aria-label="Traits sélectionnés">
        {selectedOptions.length ? (
          selectedOptions.map((o) => (
            <button
              type="button"
              className="trait-remove"
              key={o.id}
              title={o.text}
              aria-label={`Retirer ${o.label}`}
              disabled={disabled}
              onClick={() => onChange(toggleTrait(value, o.id))}
            >
              {o.label} <span aria-hidden="true">×</span>
            </button>
          ))
        ) : (
          <span className="muted">Aucun trait sélectionné pour le moment.</span>
        )}
      </div>
      {conflicts.length > 0 && (
        <p className="error" role="alert">
          Traits incompatibles : {conflicts.join(" ; ")}. Retire un trait de
          chaque paire.
        </p>
      )}
      <input
        type="search"
        className="trait-search"
        aria-label="Rechercher un trait"
        placeholder="Rechercher un trait…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        disabled={disabled}
      />
      {!search &&
        (compact ? (
          <select
            className="creator-trait-category"
            aria-label="Catégorie de personnalité"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            disabled={disabled}
          >
            {TRAIT_GROUPS.map((g) => (
              <option key={g.label} value={g.label}>
                {g.label}
              </option>
            ))}
          </select>
        ) : (
          <div
            className="trait-categories"
            role="group"
            aria-label="Catégories de personnalité"
          >
            {TRAIT_GROUPS.map((g) => (
              <button
                type="button"
                key={g.label}
                aria-pressed={category === g.label}
                onClick={() => setCategory(g.label)}
                disabled={disabled}
              >
                {g.label}{" "}
                <small>
                  {g.options.filter((o) => selected.includes(o.id)).length ||
                    ""}
                </small>
              </button>
            ))}
          </div>
        ))}
      <div className="character-trait-grid">
        {groups
          .filter((g) =>
            g.options.some((o) => normalize(o.label).includes(search)),
          )
          .map((group) => (
            <div className="character-trait-group" key={group.label}>
              <strong>{group.label}</strong>
              <div
                className="character-chips"
                role="group"
                aria-label={group.label}
              >
                {group.options
                  .filter((o) => normalize(o.label).includes(search))
                  .map((o) => {
                    const blocked = !canToggleTrait(selected, o.id);
                    const replaced = TRAIT_GROUPS.flatMap((g) =>
                      g.options
                        .filter(
                          (t) =>
                            selected.includes(t.id) &&
                            oppositeTraits(o.id).includes(t.id),
                        )
                        .map((t) => t.label),
                    );
                    return (
                      <button
                        type="button"
                        key={o.id}
                        aria-pressed={selected.some((s) => s === o.id)}
                        className="character-chip"
                        title={`${o.text}${replaced.length && blocked ? ` Incompatible avec : ${replaced.join(", ")}. Retire d’abord ce trait.` : ""}`}
                        disabled={disabled}
                        aria-disabled={blocked || disabled}
                        onPointerEnter={() =>
                          compact &&
                          setDetail(
                            o.text +
                              (blocked
                                ? ` Incompatible avec : ${replaced.join(", ")}.`
                                : ""),
                          )
                        }
                        onFocus={() =>
                          compact &&
                          setDetail(
                            o.text +
                              (blocked
                                ? ` Incompatible avec : ${replaced.join(", ")}.`
                                : ""),
                          )
                        }
                        onClick={() => {
                          if (!blocked) onChange(toggleTrait(value, o.id));
                        }}
                      >
                        <span className="trait-chip-mark" aria-hidden="true">
                          {selected.includes(o.id) ? "✓" : blocked ? "–" : "+"}
                        </span>
                        <span>{o.label}</span>
                      </button>
                    );
                  })}
              </div>
            </div>
          ))}
      </div>
      {!groups.some((g) =>
        g.options.some((o) => normalize(o.label).includes(search)),
      ) && <p className="muted">Aucun trait trouvé.</p>}
      {compact && (
        <p className="creator-trait-hint" aria-live="polite">
          {detail ||
            "Survole ou sélectionne un trait pour découvrir son comportement."}
        </p>
      )}
      <label className="character-field">
        Nuances personnelles <span className="muted">· facultatif</span>
        <textarea
          rows={3}
          value={custom}
          disabled={disabled}
          maxLength={Math.max(
            custom.length,
            textLimit -
              formatTraits(selected, "").length -
              (selected.length ? 1 : 0),
          )}
          placeholder="Ex. Il reste professionnel devant ses collègues mais devient plus taquin en tête-à-tête."
          onChange={(e) => onChange(formatTraits(selected, e.target.value))}
        />
        <span className="muted">
          Tes nuances précisent les tendances choisies ; évite de répéter les
          mêmes traits.
          {value.length > textLimit &&
            " La fiche dépasse la limite de texte ; raccourcis les nuances avant d’enregistrer."}
        </span>
      </label>
      {selected.length > 0 && (
        <details className="trait-preview">
          <summary>Voir les comportements transmis à l’IA</summary>
          <ul>
            {TRAIT_GROUPS.flatMap((g) =>
              g.options
                .filter((o) => selected.some((s) => s === o.id))
                .map((o) => <li key={o.id}>{o.text}</li>),
            )}
          </ul>
        </details>
      )}
    </div>
  );
}
