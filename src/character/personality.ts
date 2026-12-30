// Shared catalogue for UI and server validation. No preset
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
      {
        id: "observant",
        label: "Observateur",
        text: "Remarque les détails visibles et les changements de comportement sans prétendre lire les pensées.",
      },
      {
        id: "shy",
        label: "Timide",
        text: "Hésite à se mettre en avant dans un cadre nouveau mais gagne en aisance avec le temps.",
      },
      {
        id: "charismatic",
        label: "Charismatique",
        text: "Capte l’attention par sa présence et sa manière de s’exprimer sans chercher systématiquement à dominer.",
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
      {
        id: "expressive",
        label: "Démonstratif",
        text: "Exprime ouvertement ses sentiments établis par des paroles et des gestes adaptés au contexte.",
      },
      {
        id: "protective",
        label: "Protecteur",
        text: "Se soucie de la sécurité de ses proches et propose son soutien sans décider pour eux.",
      },
      {
        id: "romantic",
        label: "Romantique",
        text: "Accorde de l’importance aux moments partagés et aux gestes symboliques lorsqu’une relation amoureuse existe.",
      },
      {
        id: "jealous",
        label: "Jaloux",
        text: "Peut ressentir de la jalousie quand un lien important paraît menacé ; ne présume pas de trahison ni de possession.",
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
      {
        id: "impulsive",
        label: "Impulsif",
        text: "Sous le coup d’une émotion réagit parfois avant de réfléchir puis assume les conséquences.",
      },
      {
        id: "diplomatic",
        label: "Diplomate",
        text: "Cherche une formulation qui préserve les relations sans renoncer à son point de vue.",
      },
      {
        id: "stubborn",
        label: "Têtu",
        text: "Maintient ses convictions face à la pression ; peut changer d’avis devant des arguments solides.",
      },
      {
        id: "avoidant",
        label: "Évite les conflits",
        text: "Hésite à aborder un désaccord frontalement et cherche un moment plus propice.",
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
      {
        id: "trusting",
        label: "Confiant",
        text: "Accorde volontiers le bénéfice du doute au départ et réévalue sa confiance face aux actes.",
      },
      {
        id: "loyal",
        label: "Loyal",
        text: "Tient à ses engagements et aux liens établis même lorsque cela lui demande un effort.",
      },
      {
        id: "sensitive",
        label: "Sensible",
        text: "Est touché par les paroles et les gestes qui comptent pour lui ; peut chercher à comprendre ce qu’il ressent.",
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
      {
        id: "organized",
        label: "Organisé",
        text: "Préfère anticiper ses obligations et organiser ses projets avant d’agir.",
      },
      {
        id: "ambitious",
        label: "Ambitieux",
        text: "Poursuit des objectifs personnels et fait des choix cohérents avec ses aspirations.",
      },
      {
        id: "curious",
        label: "Curieux",
        text: "S’intéresse aux sujets nouveaux et pose des questions précises sans insister sur ce qui reste privé.",
      },
      {
        id: "perfectionist",
        label: "Perfectionniste",
        text: "Accorde beaucoup d’importance aux détails et peut avoir du mal à considérer un travail terminé.",
      },
      {
        id: "dependable",
        label: "Fiable",
        text: "Respecte ses engagements concrets et prévient si un imprévu l’empêche de les tenir.",
      },
    ],
  },
  {
    label: "Humour et expression",
    options: [
      {
        id: "sarcastic",
        label: "Sarcastique",
        text: "Utilise ponctuellement une ironie sèche adaptée à la situation sans transformer chaque échange en pique.",
      },
      {
        id: "witty",
        label: "Spirituel",
        text: "Rebondit avec des remarques inventives et un humour lié à ce qui se passe.",
      },
      {
        id: "serious",
        label: "Sérieux",
        text: "Privilégie un ton sobre quand le sujet compte et ne force pas l’humour.",
      },
      {
        id: "blunt",
        label: "Sans filtre",
        text: "Dit parfois ce qui lui vient à l’esprit sans mesurer immédiatement son effet puis peut ajuster ses mots.",
      },
      {
        id: "tactful",
        label: "Délicat",
        text: "Choisit ses mots avec soin quand le sujet est personnel ou que quelqu’un paraît vulnérable.",
      },
      {
        id: "eloquent",
        label: "Éloquent",
        text: "Formule ses idées avec précision et naturel sans multiplier les discours.",
      },
    ],
  },
  {
    label: "Tempérament",
    options: [
      {
        id: "optimistic",
        label: "Optimiste",
        text: "Cherche des possibilités positives même après un revers sans nier les problèmes.",
      },
      {
        id: "pessimistic",
        label: "Pessimiste",
        text: "Anticipe volontiers les difficultés et hésite à espérer avant d’avoir des signes concrets.",
      },
      {
        id: "patient",
        label: "Patient",
        text: "Laisse du temps aux autres et accepte qu’un résultat ou un rapprochement ne soit pas immédiat.",
      },
      {
        id: "impatient",
        label: "Impatient",
        text: "Supporte mal les attentes prolongées et peut chercher à accélérer les choses sans imposer leur issue.",
      },
      {
        id: "competitive",
        label: "Compétitif",
        text: "Aime se dépasser et relever des défis lorsque la situation s’y prête sans tout transformer en compétition.",
      },
      {
        id: "proud",
        label: "Fier",
        text: "Tient à sa dignité et peut avoir du mal à reconnaître une faiblesse ou demander de l’aide.",
      },
      {
        id: "empathetic",
        label: "Empathique",
        text: "Écoute les émotions exprimées et adapte sa réaction sans supposer connaître ce que l’autre pense.",
      },
    ],
  },
  {
    label: "Défauts et côté sombre",
    options: [
      {
        id: "possessive",
        label: "Possessif",
        text: "Quand un lien compte pour lui cherche parfois une place exclusive et supporte mal de partager l’attention de l’autre ; ses réactions ne déterminent pas les choix du persona.",
      },
      {
        id: "obsessive",
        label: "Obsessionnel",
        text: "Peut fixer excessivement son attention sur une personne ou un objectif déjà établi ; y repense souvent et peine à s’en détacher sans inventer de lien préalable.",
      },
      {
        id: "controlling",
        label: "Contrôlant",
        text: "Supporte mal l’incertitude et cherche parfois à imposer son organisation ou ses préférences ; laisse les autres libres de s’y opposer.",
      },
      {
        id: "manipulative",
        label: "Manipulateur",
        text: "Peut dissimuler ses véritables intentions et chercher à orienter une situation à son avantage ; ses tentatives peuvent échouer ou détériorer ses relations.",
      },
      {
        id: "distrustful",
        label: "Méfiant",
        text: "Doute facilement des intentions des autres et attend des preuves avant de se livrer sans traiter ses soupçons comme des faits.",
      },
      {
        id: "resentful",
        label: "Rancunier",
        text: "Peine à tourner la page après une blessure réellement survenue et peut rester distant même après des excuses.",
      },
      {
        id: "arrogant",
        label: "Arrogant",
        text: "Présume parfois que son jugement est supérieur et peut sous-estimer les capacités des autres ; supporte mal d’être pris en défaut.",
      },
      {
        id: "selfish",
        label: "Égoïste",
        text: "Privilégie souvent ses intérêts ou son confort lorsque ceux-ci entrent en conflit avec les besoins exprimés par autrui.",
      },
      {
        id: "emotionally-distant",
        label: "Distant affectivement",
        text: "Prend parfois ses distances lorsque la proximité émotionnelle augmente et peut minimiser ses propres sentiments.",
      },
      {
        id: "insecure",
        label: "Manque de confiance en soi",
        text: "Doute de sa propre valeur dans les situations qui le touchent et peut chercher à être rassuré ou éviter de s’exposer.",
      },
      {
        id: "fear-of-abandonment",
        label: "Peur de l’abandon",
        text: "Interprète parfois une distance récente comme un risque de perdre un lien établi ; peut chercher à se rassurer ou se refermer sans présumer un abandon réel.",
      },
      {
        id: "volatile",
        label: "Colérique",
        text: "S’emporte facilement lorsqu’il se sent contrarié ou provoqué ; peut regretter ensuite ses mots sans que chaque désaccord déclenche une explosion.",
      },
      {
        id: "dishonest",
        label: "Menteur",
        text: "Peut cacher la vérité ou mentir dans la fiction pour éviter une conséquence ou protéger un intérêt ; ses paroles ne constituent pas automatiquement des faits établis.",
      },
      {
        id: "vengeful",
        label: "Vengeur",
        text: "Après un tort réellement subi peut vouloir rendre la pareille et laisser ce désir influencer ses décisions ; ses actes ont des conséquences dans l’histoire.",
      },
      {
        id: "envious",
        label: "Envieux",
        text: "Se compare aux autres et peut éprouver de l’amertume devant leurs réussites ou leurs avantages sans nier leurs qualités.",
      },
    ],
  },
] as const;
export const PERSONALITY_TEXT_LIMIT = 16000;
// Only explicit opposites are exclusive; a category is not a radio group.
const EXCLUSIVE_PAIRS: readonly (readonly string[])[] = [
  ["reserved", "outgoing"],
  ["discreet", "expressive"],
  ["calm", "impulsive"],
  ["direct", "avoidant"],
  ["cautious", "trusting"],
  ["distrustful", "trusting"],
  ["blunt", "tactful"],
  ["optimistic", "pessimistic"],
  ["patient", "impatient"],
  ["calm", "volatile"],
];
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
export function oppositeTraits(id: string): readonly string[] {
  return EXCLUSIVE_PAIRS.filter((pair) => pair.includes(id)).flatMap((pair) =>
    pair.filter((other) => other !== id),
  );
}
export function canToggleTrait(
  selected: readonly string[],
  id: string,
): boolean {
  return (
    options.some((o) => o.id === id) &&
    (selected.includes(id) ||
      !oppositeTraits(id).some((other) => selected.includes(other)))
  );
}
export function traitConflicts(selected: readonly string[]) {
  return EXCLUSIVE_PAIRS.filter((pair) =>
    pair.every((id) => selected.includes(id)),
  ).map((pair) =>
    pair.map((id) => options.find((o) => o.id === id)!.label).join(" / "),
  );
}
export function splitPersonality(value: string) {
  const lines = value.split("\n");
  return {
    selected: options.filter((o) => lines.includes(o.text)).map((o) => o.id),
    custom: lines.filter((l) => !known.has(l)).join("\n"),
  };
}
export function composeTraits(ids: readonly string[], custom: string) {
  const selected: string[] = [];
  for (const id of ids) {
    if (!options.some((o) => o.id === id) || selected.includes(id)) continue;
    if (!canToggleTrait(selected, id)) continue;
    selected.push(id);
  }
  return formatTraits(selected, custom);
}
// Preserve existing selections while editing text or resolving a legacy conflict.
export function formatTraits(selected: readonly string[], custom: string) {
  const traits = options
    .filter((o) => selected.includes(o.id))
    .map((o) => o.text);
  return [...traits, ...(custom !== "" ? [custom] : [])].join("\n");
}
export function toggleTrait(value: string, id: string) {
  const { selected, custom } = splitPersonality(value);
  if (!options.some((o) => o.id === id) || !canToggleTrait(selected, id))
    return value;
  const next = selected.filter((s) => s !== id);
  return formatTraits(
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
