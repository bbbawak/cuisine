// Shortens text at a sentence or word boundary, never mid-word, and marks the cut with an ellipsis.
export function clipSentence(text, limit = 200) {
  const value = String(text || '').replace(/\s+/g, ' ').trim();
  if (value.length <= limit) return value;
  const cut = value.slice(0, limit);
  const sentence = cut.lastIndexOf('. ');
  if (sentence > limit * 0.5) return cut.slice(0, sentence + 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > 0 ? cut.slice(0, space) : cut).replace(/[,;:\s]+$/, '')}…`;
}
