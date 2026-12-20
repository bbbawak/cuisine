// The canvas is a projection of the transcript. It never changes saved turns.
export function currentCanvasLines(history, showHistory) {
  if (showHistory || !history.length) return history;
  let start = history.length - 1;
  while (start > 0 && history[start].role !== 'user') start--;
  return history.slice(start);
}
