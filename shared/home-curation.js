/** Choose one useful default meal without hiding any manually selectable meal. */
export function homeMealAt(hour) {
  return hour < 11 ? 'breakfast' : hour < 16 ? 'lunch' : 'dinner';
}

/** Keep the most relevant lead; vary the other origins without inventing a source. */
export function chooseHomePicks(cards) {
  const usable = cards.filter((card) => card?.id);
  if (!usable.length) return [];
  const [lead, ...rest] = usable;
  const seenIds = new Set([lead.id]);
  const origin = (card) => (card.origin || '').trim().toLowerCase();
  const seenOrigins = new Set([origin(lead)].filter(Boolean));
  const chosen = [lead];
  for (const card of rest) {
    const cuisine = origin(card);
    if (seenIds.has(card.id) || !cuisine || seenOrigins.has(cuisine)) continue;
    chosen.push(card);
    seenIds.add(card.id);
    seenOrigins.add(cuisine);
    if (chosen.length === 3) return chosen;
  }
  for (const card of rest) {
    if (seenIds.has(card.id)) continue;
    chosen.push(card);
    seenIds.add(card.id);
    if (chosen.length === 3) break;
  }
  return chosen;
}
