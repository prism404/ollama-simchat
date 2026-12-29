// Compare substantial replies, not common short acknowledgements. A few new
// words in an otherwise copied answer do not constitute a new turn.
export function repeatsRecentReply(reply: string, previous: readonly string[]) {
  const words = (s: string) =>
    s
      .normalize("NFKC")
      .toLocaleLowerCase("fr")
      .match(/[\p{L}\p{N}]+/gu) ?? [];
  const current = words(reply);
  if (current.length < 12) return false;
  const grams = (tokens: string[]) =>
    new Set(
      tokens.slice(0, -2).map((_, i) => tokens.slice(i, i + 3).join(" ")),
    );
  const a = grams(current);
  return previous.slice(-3).some((text) => {
    const b = grams(words(text));
    const overlap = [...a].filter((g) => b.has(g)).length;
    return overlap / Math.max(a.size, b.size, 1) >= 0.72;
  });
}
