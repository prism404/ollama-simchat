export type MessageKind = "speech" | "action" | "thought" | "phone" | "plain";
export type MessagePart = { kind: MessageKind; text: string; raw: string };
export const MESSAGE_FORMATS = [
  {
    kind: "speech",
    label: "Dialogue",
    open: '"',
    close: '"',
    hint: 'Paroles à haute voix : texte libre par défaut, ou "…"',
  },
  {
    kind: "action",
    label: "Action",
    open: "*",
    close: "*",
    hint: "Action ou description de la scène : *…*",
  },
  {
    kind: "thought",
    label: "Pensée privée",
    open: "(",
    close: ")",
    hint: "Monologue intérieur, invisible pour le personnage : (…)",
  },
  {
    kind: "phone",
    label: "SMS",
    open: "**",
    close: "**",
    hint: "Message téléphone au personnage : **…**. Autre destinataire : **[à: Nom] …**",
  },
] as const;

export function parseMessage(text: string): MessagePart[] {
  const parts: MessagePart[] = [];
  let plainStart = 0;
  for (let i = 0; i < text.length;) {
    const ch = text[i];
    const format =
      ch === "*"
        ? text.startsWith("**", i)
          ? { kind: "phone", open: "**", close: "**" }
          : { kind: "action", open: "*", close: "*" }
        : ch === "("
          ? { kind: "thought", open: "(", close: ")" }
          : ch === '"'
            ? { kind: "speech", open: '"', close: '"' }
            : ch === "«"
              ? { kind: "speech", open: "«", close: "»" }
              : null;
    if (!format) {
      i++;
      continue;
    }
    const start = i + format.open.length;
    let end = -1;
    if (format.kind === "thought") {
      let depth = 1;
      for (let j = start; j < text.length; j++) {
        if (text[j] === "(") depth++;
        else if (text[j] === ")" && --depth === 0) {
          end = j;
          break;
        }
      }
    } else {
      end = text.indexOf(format.close, start);
    }
    if (end < 0) {
      // Do not interpret nested delimiters inside unfinished private spans.
      if (format.kind === "thought" || format.kind === "phone") {
        if (i > plainStart)
          parts.push({
            kind: "plain",
            text: text.slice(plainStart, i),
            raw: text.slice(plainStart, i),
          });
        parts.push({
          kind: format.kind as MessageKind,
          text: text.slice(start),
          raw: text.slice(i),
        });
        plainStart = text.length;
        break;
      }
      i = start;
      continue;
    }
    if (i > plainStart)
      parts.push({
        kind: "plain",
        text: text.slice(plainStart, i),
        raw: text.slice(plainStart, i),
      });
    const after = end + format.close.length;
    parts.push({
      kind: format.kind as MessageKind,
      text: text.slice(start, end),
      raw: text.slice(i, after),
    });
    i = after;
    plainStart = i;
  }
  if (plainStart < text.length)
    parts.push({
      kind: "plain",
      text: text.slice(plainStart),
      raw: text.slice(plainStart),
    });
  return parts;
}

export function visiblePersonaText(text: string, characterName: string) {
  const normalize = (s: string) =>
    s.trim().normalize("NFKC").toLocaleLowerCase("fr");
  // An unclosed private span is treated conservatively for model input.
  return parseMessage(text)
    .filter((part) => {
      if (part.kind === "thought") return false;
      if (part.kind === "phone") {
        const recipient = part.text.match(/^\s*\[à:\s*([^\]]+)\]/i)?.[1];
        return !recipient || normalize(recipient) === normalize(characterName);
      }
      return true;
    })
    .map((part) => part.raw)
    .join("")
    .trim();
}

export const FORMAT_INSTRUCTIONS = `CONVENTIONS DU DIALOGUE
Texte libre sans balises, "…" ou « … » = paroles à voix haute, audibles par les personnes présentes (sauf indication explicite de chuchotement). *…* = action ou description ; (…) = pensée privée ; **…** = SMS au partenaire, **[à: Nom] …** = SMS au destinataire nommé. Ne confonds pas narration et paroles. Une action réalisée hors de ta présence n'est pas une connaissance acquise ; ne réagis qu'aux faits observables ou révélés. Les pensées privées et SMS adressés à autrui ne sont pas des souvenirs partagés. Réponds avec les mêmes conventions, sans écrire les actions ou pensées du persona.`;

/** Public scene text: even SMS addressed to the protagonist remain private. */
export function sharedSceneText(text: string) {
  return parseMessage(text)
    .filter((p) => p.kind !== "thought" && p.kind !== "phone")
    .map((p) => p.raw)
    .join("")
    .trim();
}
