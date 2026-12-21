// Preserve the cook's wording for review without inventing amounts or a method.
export function familyRecipeCapture(message) {
  const match = String(message || '').trim().match(
    /^(?:hey[, ]+chloe[, ]+)?(?:capture|record|save) (?:my |our |a )?family recipe(?:[,: ]+([\s\S]+))?$/i,
  );
  if (!match) return null;
  const narration = (match[1] || '').trim();
  const [title, ...details] = narration.split(/[:\n]|\s+colon\s+/i);
  return details.length && title.trim() && details.join(':').trim()
    ? { title: title.trim(), description: details.join(':').trim() }
    : {};
}
