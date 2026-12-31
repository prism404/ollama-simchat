/** Narrow detection of technical assistant replies, not in-character refusals. */
export function isOutOfRoleReply(text: string) {
  const value = text
    .normalize("NFKC")
    .toLocaleLowerCase("fr")
    .replace(/’/g, "'")
    .trim();
  return (
    /^\[?pas d'information disponible(?: ou non communiqu[ée]e?)?\]?\.?$/u.test(
      value,
    ) ||
    /^(?:je ne peux pas|je ne suis pas en mesure de) (?:générer|créer|rédiger|produire)\b[^\n]*(?:dialogue|interaction|scène|réponse|contexte)/u.test(
      value,
    ) ||
    (/\b(?:je peux t'aider à|je peux vous aider à)\b/u.test(value) &&
      /\b(?:créer une scène|rédiger une description|générer un dialogue)\b/u.test(
        value,
      ))
  );
}
