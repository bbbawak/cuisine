// Where a block sits decides whether scrolling should bring it in.
// Only a block that is still fully below the screen is animated, so nothing the cook can already see is ever hidden.
export const REVEAL_DISTANCE = 260;

export function revealRange({ top, scroll, view, content }) {
  if (![top, scroll, view, content].every(Number.isFinite) || view <= 0 || top < scroll + view) return null;
  // The last block on a page can only rise as far as the page scrolls, so its distance is shorter.
  const room = content - top;
  if (room <= 0) return null;
  return { start: top - view, distance: Math.min(REVEAL_DISTANCE, room) };
}
