import {
  CHARACTER_PRESETS,
  MAX_TRAITS,
  TRAIT_GROUPS,
  applyPreset,
  canToggleTrait,
  oppositeTraits,
  composeTraits,
  splitPersonality,
  toggleTrait,
} from "./character-personality";

export function CharacterPersonality({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
}) {
  const { selected, custom } = splitPersonality(value);
  const activePreset = CHARACTER_PRESETS.find(
    (p) =>
      p.traits.length === selected.length &&
      p.traits.every((t) => selected.some((s) => s === t)),
  );
  return (
    <div className="character-personality">
      <div className="character-section-heading">
        <div>
          <h3>Un point de départ</h3>
          <p className="muted">
            Choisis un archétype facultatif, puis personnalise ses réactions.
            Aucun passé commun ou sentiment n’est imposé.
          </p>
        </div>
      </div>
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
            onClick={() => onChange(applyPreset(value, p.id))}
          >
            <strong>{p.label}</strong>
            <small>{p.subtitle}</small>
          </button>
        ))}
      </div>
      <div className="character-section-heading">
        <div>
          <h3>Ses tendances</h3>
          <p className="muted">
            Choisis jusqu’à cinq traits dans les catégories de ton choix. Les
            traits opposés se remplacent automatiquement.
          </p>
        </div>
        <span className="trait-count" aria-live="polite">
          {selected.length} / {MAX_TRAITS}
        </span>
      </div>
      {selected.length === MAX_TRAITS && (
        <p className="trait-limit" role="status">
          Cinq traits sélectionnés. Retire un trait pour en choisir un autre ;
          tu peux toujours remplacer un trait par son opposé.
        </p>
      )}
      <div className="character-trait-grid">
        {TRAIT_GROUPS.map((group) => (
          <div className="character-trait-group" key={group.label}>
            <strong>{group.label}</strong>
            <div
              className="character-chips"
              role="group"
              aria-label={group.label}
            >
              {group.options.map((o) => {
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
                    title={`${o.text}${replaced.length ? ` Remplace : ${replaced.join(", ")}.` : blocked ? " Retire un trait pour le sélectionner." : ""}`}
                    disabled={disabled}
                    aria-disabled={blocked || disabled}
                    onClick={() => {
                      if (!blocked) onChange(toggleTrait(value, o.id));
                    }}
                  >
                    {o.label}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <label className="character-field">
        Nuances personnelles <span className="muted">· facultatif</span>
        <textarea
          rows={3}
          value={custom}
          disabled={disabled}
          maxLength={7000}
          placeholder="Ex. Il reste professionnel devant ses collègues mais devient plus taquin en tête-à-tête."
          onChange={(e) => onChange(composeTraits(selected, e.target.value))}
        />
        <span className="muted">
          Tes nuances précisent les tendances choisies ; évite de répéter les
          mêmes traits.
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
