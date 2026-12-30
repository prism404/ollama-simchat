import { validStoryTime } from "../../src/chat/autonomy";
import type { MotionMode } from "./MotionStudio";

// Fictional time is a wall-clock value, not a local or UTC instant.
export function chapterDate(value?: string | null) {
  if (!value || !validStoryTime(value)) return null;
  const [day, time] = value.split("T");
  const [year, month, date] = day.split("-");
  return { date: `${date}.${month}.${year}`, time };
}

export function ChapterMarker({
  storyId,
  storyTime,
  past,
  mode,
}: {
  storyId: string;
  storyTime?: string | null;
  past: boolean;
  mode: MotionMode;
}) {
  const clock = chapterDate(storyTime);
  return (
    <span
      key={`${storyId}:${storyTime ?? ""}:${past}`}
      className={`chapter-marker${past ? " past header-past-label" : ""}`}
      data-chapter-motion={mode}
      title={`${past ? "Flashback" : "Histoire principale"} · ${clock ? `${clock.date} à ${clock.time}` : "Date fictive non définie"}`}
    >
      <span className="chapter-marker-label">
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {past ? (
            <path d="M3 7V2m0 5h5M3 7a5.5 5.5 0 1 1 1 5" />
          ) : (
            <path d="m8 2 6 6-6 6-6-6Z" />
          )}
        </svg>
        {past ? "Flashback" : "Principal"}
      </span>
      {clock && (
        <time
          className="chapter-marker-clock"
          dateTime={storyTime ?? undefined}
        >
          {clock.date}
          <span aria-hidden="true"> · </span>
          {clock.time}
        </time>
      )}
    </span>
  );
}
