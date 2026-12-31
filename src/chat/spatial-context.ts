import { parseMessage, visiblePersonaText } from "./message-format.ts";
import type { DatabaseSync } from "node:sqlite";

export type Presence = "unknown" | "apart" | "together";
type Turn = { sender_type: string; content: string; sequence_number: number };

const normalized = (text: string) =>
  text.normalize("NFKC").toLocaleLowerCase("fr").replace(/’/g, "'");

// Only completed, explicitly narrated movements change presence. Dialogue,
// intentions, thoughts and SMS do not establish a physical transition.
function movement(
  text: string,
  character: string,
  persona: string,
  sender: string,
) {
  const firstName = (name: string) =>
    normalized(name).split(/\s+/).filter(Boolean);
  const mentions = (s: string, name: string) =>
    firstName(name).some((word) => s.split(/[^\p{L}\p{N}]+/u).includes(word));
  if (/\b(?:ne|pas|jamais|si|vais|allais|voudrais|pourrais)\b/u.test(text))
    return null;
  if (sender === "persona") {
    if (observedArrival(text, character)) return "together";
    if (/^je\s+te\s+(?:rejoins|retrouve)\b/u.test(text)) return "together";
    if (
      /^je\s+(?:rejoins|retrouve|m'approche de|reviens auprès de)\s+/u.test(
        text,
      ) &&
      mentions(text, character)
    )
      return "together";
    if (
      /^je\s+(?:pars|quitte|sors|m'éloigne|rentre|me dirige|vais chercher)\b/u.test(
        text,
      ) &&
      /\bsans\b/u.test(text) &&
      mentions(text.split(/\bsans\b/u).at(-1) ?? "", character)
    )
      return "apart";
    if (
      /^je\s+(?:quitte|sors de|pars de|pars du)\b/u.test(text) &&
      /\b(?:laissant|seul(?:e)?)\b/u.test(text) &&
      mentions(text, character) &&
      !/\bavec\b/u.test(text)
    )
      return "apart";
  } else if (
    sender === "character" &&
    mentions(text.split(/\s+/).slice(0, 3).join(" "), character) &&
    /^(?:[\p{L}\p{N}-]+\s+){1,2}(?:rejoint|retrouve)\s+/u.test(text) &&
    mentions(text, persona)
  ) {
    return "together";
  } else if (
    sender === "character" &&
    mentions(text.split(/\s+/).slice(0, 3).join(" "), character) &&
    /\b(?:quitte|sort de|part de|part du)\b/u.test(text) &&
    /\bsans\b/u.test(text) &&
    mentions(text.split(/\bsans\b/u).at(-1) ?? "", persona)
  )
    return "apart";
  return null;
}

/** An explicit observation, never a thought, prediction or SMS. */
export function observedArrival(text: string, character: string) {
  if (
    /\b(?:pas|jamais|si|demain|bientôt|plus tard|peut-être)\b/u.test(
      normalized(text),
    )
  )
    return null;
  const name = normalized(character).split(/\s+/).filter(Boolean);
  if (!name.length) return null;
  const match = normalized(text).match(
    /^je (?:vois|aperçois|remarque) (?:alors |enfin )?([\p{L}\p{N}-]+(?: [\p{L}\p{N}-]+)?) (?:arriver|entrer|me rejoindre)(?:\s+([^.!?;]+))?\s*[.!?]?$/u,
  );
  if (!match || ![name.join(" "), ...name].includes(match[1])) return null;
  const place = match[2]?.trim() ?? "";
  if (place && !/^(?:au|aux|à|chez|dans|devant|sur)\s+[^,]+$/u.test(place))
    return null;
  return { place };
}

export function projectTurn(
  state: Presence,
  content: string,
  sender: string,
  character: string,
  persona: string,
) {
  if (sender !== "persona" && sender !== "character")
    return { state, visible: content };
  const visible: string[] = [];
  for (const part of parseMessage(content)) {
    // A long action may contain private intentions before an explicit arrival.
    // Only the observation, not the preceding off-screen clauses, is exposed.
    const arrival =
      sender === "persona" && part.kind === "action"
        ? part.text
            .split(/(?<=[.!?;])\s+/u)
            .map((s) => observedArrival(s.trim(), character))
            .find(Boolean)
        : null;
    if (arrival) {
      state = "together";
      visible.push(
        `*Le persona voit le personnage arriver${arrival.place ? ` ${arrival.place}` : ""}. Ils sont de nouveau ensemble.*`,
      );
      continue;
    }
    const transition =
      part.kind === "action"
        ? movement(normalized(part.text.trim()), character, persona, sender)
        : null;
    if (sender === "persona") {
      if (transition === "together")
        visible.push("*Le persona rejoint le personnage.*");
      else if (transition === "apart" && state !== "apart")
        visible.push("*Le persona quitte les lieux sans le personnage.*");
      else if (
        part.kind === "phone" ||
        (state !== "apart" && part.kind !== "thought")
      )
        visible.push(visiblePersonaText(part.raw, character));
    }
    if (transition) state = transition;
  }
  return {
    state,
    visible: sender === "character" ? content : visible.join("").trim(),
  };
}

export function projectHistory(
  turns: Iterable<Turn>,
  character: string,
  persona: string,
  seed: Presence = "unknown",
) {
  const visible = new Map<number, string>();
  let state = seed;
  for (const turn of turns) {
    const projected = projectTurn(
      state,
      turn.content,
      turn.sender_type,
      character,
      persona,
    );
    state = projected.state;
    visible.set(turn.sequence_number, projected.visible);
  }
  return { state, visible };
}

/** Read effective messages, including gaps between extraction batches. */
export function projectStoredHistory(
  db: DatabaseSync,
  conversationId: number,
  character: string,
  persona: string,
  from: number,
  through: number,
) {
  let state: Presence = "unknown";
  const visible = new Map<number, string>();
  const rows = db
    .prepare(
      `SELECT sequence_number, sender_type, content FROM messages m
    WHERE conversation_id=? AND sequence_number<=?
      AND (sequence_number>=? OR (sender_type IN ('persona','character') AND instr(content,'*')>0))
      AND NOT EXISTS (SELECT 1 FROM messages c WHERE c.supersedes_message_id=m.id)
    ORDER BY sequence_number`,
    )
    .iterate(conversationId, through, from);
  for (const row of rows) {
    const turn = projectTurn(
      state,
      String(row.content),
      String(row.sender_type),
      character,
      persona,
    );
    state = turn.state;
    if (Number(row.sequence_number) >= from)
      visible.set(Number(row.sequence_number), turn.visible);
  }
  return { state, visible };
}
