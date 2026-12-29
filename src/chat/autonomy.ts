export const AUTONOMY_LEVELS = ["quiet", "balanced", "proactive"] as const;
export type AutonomyLevel = (typeof AUTONOMY_LEVELS)[number];
export type AutonomySettings = { level: AutonomyLevel; storyTime: string };
export type NarrativeThread = {
  id: number;
  title: string;
  description: string;
  due: string | null;
  status: string;
  importance: number;
  type: string;
  sourceMessageId: number | null;
  participants?: string;
  location?: string;
};
export type AutonomyContext = AutonomySettings & {
  turns: number;
  sinceInitiative: number;
  threads: NarrativeThread[];
  timeline?: {
    id: number;
    kind: "anchor" | "timeskip";
    from: string | null;
    to: string;
    note: string;
  }[];
  agendaCandidates?: {
    id: number;
    title: string;
    content: string;
    due: string | null;
  }[];
};
export const DEFAULT_AUTONOMY: AutonomySettings = {
  level: "balanced",
  storyTime: "",
};

export function validStoryTime(value: unknown): value is string {
  if (value === "") return true;
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)
  )
    return false;
  const date = new Date(value + ":00Z");
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 16) === value
  );
}
export function advanceStoryTime(value: string, minutes: number): string {
  if (
    !value ||
    !validStoryTime(value) ||
    !Number.isSafeInteger(minutes) ||
    minutes <= 0
  )
    return "";
  const date = new Date(Date.parse(value + ":00Z") + minutes * 60_000);
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 16) : "";
}
export function dueBetween(
  threads: NarrativeThread[],
  from: string,
  to: string,
) {
  return threads.filter((t) => t.due && t.due > from && t.due <= to);
}
export function agendaTiming(due: string | null, now: string) {
  if (!due || !now) return "unscheduled";
  if (due <= now) return "due";
  return due <= advanceStoryTime(now, 24 * 60) ? "upcoming" : "later";
}
export function readAutonomySettings(
  tone: Record<string, unknown>,
): AutonomySettings {
  const value = tone.simchatAutonomy;
  if (!value || typeof value !== "object") return { ...DEFAULT_AUTONOMY };
  const s = value as Record<string, unknown>;
  return {
    level: AUTONOMY_LEVELS.includes(s.level as AutonomyLevel)
      ? (s.level as AutonomyLevel)
      : DEFAULT_AUTONOMY.level,
    storyTime: validStoryTime(s.storyTime) ? s.storyTime : "",
  };
}
export function chooseInitiative(state: AutonomyContext, requested = false) {
  if (requested) return "continue";
  if (state.level === "quiet" || state.turns === 0) return "natural";
  const gap = state.level === "proactive" ? 2 : 4;
  if (state.sinceInitiative < gap) return "natural";
  if (
    state.storyTime &&
    state.threads.some((t) => t.due && t.due <= state.storyTime)
  )
    return "commitment";
  const choices = [
    "personal",
    "relationship",
    "opportunity",
    "commitment",
  ] as const;
  const choice =
    choices[Math.max(0, Math.floor(state.turns / gap) - 1) % choices.length];
  return choice === "commitment" && !state.threads.length ? "personal" : choice;
}
export function autonomyPrompt(state: AutonomyContext, requested = false) {
  const direction = chooseInitiative(state, requested);
  const guidance = {
    natural:
      "Réponds au moment présent. Une initiative naturelle reste possible, mais ne force pas de rebondissement.",
    continue:
      "Poursuis le moment présent par une décision, une parole ou une action propre au personnage. Laisse ensuite une ouverture réelle au persona.",
    personal:
      "Si approprié, prends une initiative liée à un objectif, une obligation ou une envie propre au personnage, même sans lien avec le persona.",
    relationship:
      "Si approprié, relance un sujet personnel ou une tension déjà établie, sans imposer de rapprochement.",
    opportunity:
      "Si approprié, crée une petite occasion nouvelle dans le présent : proposition, imprévu plausible ou changement de programme, sans imposer son acceptation.",
    commitment:
      "Si approprié, avance un projet ou un engagement encore ouvert, sans inventer sa réalisation.",
  }[direction];
  // Keep the most urgent commitments, rotate the rest so a long-lived
  // project does not disappear behind four permanently higher-ranked ones.
  const urgent = state.threads
    .filter((t) =>
      ["due", "upcoming"].includes(agendaTiming(t.due, state.storyTime)),
    )
    .sort(
      (a, b) => a.due!.localeCompare(b.due!) || b.importance - a.importance,
    );
  const remaining = [
    ...urgent.slice(3),
    ...state.threads.filter((t) => !urgent.includes(t)),
  ];
  const pool = [
    ...urgent.slice(0, 3),
    ...remaining.slice(state.turns % Math.max(1, remaining.length)),
    ...remaining.slice(0, state.turns % Math.max(1, remaining.length)),
  ];
  const threads = pool.slice(0, 4).map((t) => ({
    title: t.title,
    description: t.description,
    due: t.due ?? undefined,
    status: t.status,
    participants: t.participants || undefined,
    location: t.location || undefined,
    timing: agendaTiming(t.due, state.storyTime),
  }));
  return `AUTONOMIE DU PERSONNAGE\nTu as tes propres objectifs et obligations ; tu peux refuser, proposer, prendre une décision pour toi, ou introduire un événement nouveau au présent ou au futur. N'invente pas de passé ni de connaissance privée ; ne décide jamais de la réaction du persona. Ne change pas de lieu ou d'heure brutalement, ne résous pas un conflit majeur sans participation du persona. ${guidance}\n${state.storyTime ? `Horloge fictive établie : ${state.storyTime}.` : "Heure fictive non établie ; n'invente pas de date précise."}${threads.length ? `\nProjets et engagements ouverts (pas encore réalisés) : ${JSON.stringify(threads)}. Les échéances proches (upcoming) ou atteintes (due) sont prioritaires si pertinentes dans la scène. Une échéance dépassée ne prouve pas sa réalisation ; rappelle-la ou clarifie son état sans inventer ce qui s'est passé, ni jouer les participants à la place du persona.` : ""}`;
}
