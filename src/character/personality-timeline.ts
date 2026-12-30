import { validStoryTime } from "../chat/autonomy.ts";
import {
  PERSONALITY_TEXT_LIMIT,
  splitPersonality,
  traitConflicts,
} from "./personality.ts";

export type PersonalityPeriod = {
  startsAt: string;
  label: string;
  personality: string;
};
export type PersonalityTimeline = {
  fundamentalPersonality: string;
  personalityPeriods: PersonalityPeriod[];
};
export const MAX_PERSONALITY_PERIODS = 30;

export function personalityIssues(
  fundamental: string,
  evolving: string,
): string[] {
  const all = [fundamental, evolving].filter(Boolean).join("\n");
  const ids = splitPersonality(
    all
      .split(/\n|,/)
      .map((line) => line.trim())
      .join("\n"),
  ).selected;
  return [
    ...traitConflicts(ids),
    ...(all.length > PERSONALITY_TEXT_LIMIT
      ? ["Texte de personnalité trop long"]
      : []),
  ];
}

export function validPersonalityPeriod(period: PersonalityPeriod) {
  return (
    !!period.startsAt &&
    validStoryTime(period.startsAt) &&
    !!period.label.trim() &&
    period.label.length <= 100 &&
    period.personality.length <= PERSONALITY_TEXT_LIMIT
  );
}

export function activePersonalityPeriod(
  periods: readonly PersonalityPeriod[],
  time: string,
) {
  if (!time || !validStoryTime(time)) return undefined;
  return periods
    .filter((p) => p.startsAt <= time)
    .sort((a, b) => b.startsAt.localeCompare(a.startsAt))[0];
}

export function personalityLines(text: string) {
  return [
    ...new Set(
      text
        .split(/\n|,/)
        .map((line) => line.trim())
        .filter(Boolean),
    ),
  ];
}

export function readPersonalityTimeline(
  value: unknown,
): PersonalityTimeline | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const data = value as Record<string, unknown>;
  if (
    typeof data.fundamentalPersonality !== "string" ||
    !Array.isArray(data.personalityPeriods)
  )
    return null;
  const periods = data.personalityPeriods.filter(
    (p): p is PersonalityPeriod =>
      !!p &&
      typeof p === "object" &&
      typeof p.startsAt === "string" &&
      typeof p.label === "string" &&
      typeof p.personality === "string" &&
      validPersonalityPeriod(p),
  );
  return {
    fundamentalPersonality: data.fundamentalPersonality,
    personalityPeriods: periods,
  };
}

// Store complete snapshots of evolving tendencies, not cumulative deltas.
export function resolvePersonality(
  timeline: PersonalityTimeline,
  time: string,
  undated: string,
  historical = false,
) {
  const period = activePersonalityPeriod(timeline.personalityPeriods, time);
  const evolving =
    period?.personality ??
    (historical || (time && timeline.personalityPeriods.length) ? "" : undated);
  const fundamental = personalityLines(timeline.fundamentalPersonality);
  return {
    fundamental,
    evolving: personalityLines(evolving).filter(
      (line) => !fundamental.includes(line),
    ),
    period: period?.label ?? null,
  };
}
