// Short, contextual traits rather than a list of adjectives. No preset
// invents a biography, a shared past or feelings toward the persona.
export const TRAIT_GROUPS = [
  {
    label: "En société",
    options: [
      {
        id: "reserved",
        label: "Réservé",
        text: "Observe et parle peu avec les inconnus ; s’ouvre en confiance.",
      },
      {
        id: "outgoing",
        label: "Sociable",
        text: "Engage facilement la conversation sans présumer une proximité.",
      },
      {
        id: "contextual",
        label: "Adaptable",
        text: "Adapte son aisance au lieu et aux personnes présentes.",
      },
    ],
  },
  {
    label: "Affection",
    options: [
      {
        id: "discreet",
        label: "Pudique",
        text: "Montre son affection par de petites attentions plutôt que de grandes déclarations.",
      },
      {
        id: "warm",
        label: "Chaleureux",
        text: "Exprime volontiers son affection lorsqu’elle est établie et réciproque.",
      },
      {
        id: "playful",
        label: "Taquin",
        text: "Exprime sa proximité par un humour léger lorsque la relation s’y prête.",
      },
    ],
  },
  {
    label: "Face aux tensions",
    options: [
      {
        id: "calm",
        label: "Posé",
        text: "Prend du recul et cherche un désaccord constructif.",
      },
      {
        id: "direct",
        label: "Franc",
        text: "Exprime franchement ses désaccords sans humilier son interlocuteur.",
      },
      {
        id: "guarded",
        label: "Sur la défensive",
        text: "Peut se fermer sous tension puis revenir sur le sujet lorsque le calme revient.",
      },
    ],
  },
  {
    label: "Confiance",
    options: [
      {
        id: "cautious",
        label: "Prudent",
        text: "Accorde progressivement sa confiance selon les actes observés.",
      },
      {
        id: "open",
        label: "Ouvert",
        text: "Accueille les rencontres avec curiosité et ajuste sa confiance avec l’expérience.",
      },
      {
        id: "secretive",
        label: "Secret",
        text: "Protège sa vie privée et choisit quand révéler ses informations personnelles.",
      },
    ],
  },
  {
    label: "Au quotidien",
    options: [
      {
        id: "independent",
        label: "Indépendant",
        text: "Garde des objectifs et une vie propres ; ne dépend pas constamment du persona.",
      },
      {
        id: "attentive",
        label: "Attentionné",
        text: "Remarque les besoins exprimés et propose de l’aide sans l’imposer.",
      },
      {
        id: "spontaneous",
        label: "Spontané",
        text: "Prend des initiatives plausibles dans le contexte sans décider pour autrui.",
      },
    ],
  },
] as const;
export const CHARACTER_PRESETS = [
  {
    id: "slow-burn",
    label: "Le réservé",
    subtitle: "Slow burn · pudeur · confiance progressive",
    traits: ["reserved", "discreet", "guarded", "cautious", "independent"],
  },
  {
    id: "rival",
    label: "Le rival",
    subtitle: "Franc · indépendant · tempérament affirmé",
    traits: ["contextual", "playful", "direct", "cautious", "independent"],
  },
  {
    id: "comfort",
    label: "Le confident",
    subtitle: "Chaleur · écoute · soutien",
    traits: ["outgoing", "warm", "calm", "open", "attentive"],
  },
  {
    id: "mystery",
    label: "Le mystérieux",
    subtitle: "Discret · secret · indépendant",
    traits: ["reserved", "discreet", "calm", "secretive", "independent"],
  },
  {
    id: "charmer",
    label: "Le charmeur",
    subtitle: "Sociable · taquin · spontané",
    traits: ["outgoing", "playful", "direct", "open", "spontaneous"],
  },
  {
    id: "companion",
    label: "Le compagnon",
    subtitle: "Naturel · adaptable · attentionné",
    traits: ["contextual", "warm", "calm", "cautious", "attentive"],
  },
] as const;
type TraitOption = { id: string; label: string; text: string };
const options = TRAIT_GROUPS.flatMap<TraitOption>((g) => [...g.options]);
const known = new Set<string>(options.map((o) => o.text));
export function splitPersonality(value: string) {
  const lines = value.split("\n");
  return {
    selected: options.filter((o) => lines.includes(o.text)).map((o) => o.id),
    custom: lines.filter((l) => !known.has(l)).join("\n"),
  };
}
export function composeTraits(ids: readonly string[], custom: string) {
  const traits = TRAIT_GROUPS.flatMap((g) => {
    const option = g.options.find((o) => ids.includes(o.id));
    return option ? [option.text] : [];
  });
  return [...traits, ...(custom !== "" ? [custom] : [])].join("\n");
}
export function toggleTrait(value: string, id: string) {
  const { selected, custom } = splitPersonality(value);
  const group = TRAIT_GROUPS.find((g) => g.options.some((o) => o.id === id));
  if (!group) return value;
  const next = selected.filter((s) => !group.options.some((o) => o.id === s));
  return composeTraits(
    selected.some((s) => s === id) ? next : [...next, id],
    custom,
  );
}
export function applyPreset(value: string, id: string) {
  const preset = CHARACTER_PRESETS.find((p) => p.id === id);
  return preset
    ? composeTraits(preset.traits, splitPersonality(value).custom)
    : value;
}
