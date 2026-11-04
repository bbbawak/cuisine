// Presentation shared by every predictive dish-search entry point.
export function dishSuggestionRows(data, limit = 10) {
  if (!data) return [];
  const [lead, ...rest] = data.results || [];
  const ordered = [...(lead ? [lead] : []), ...(data.regional || []), ...rest, ...(data.related || []).slice(0, 3)];
  const seen = new Set();
  return ordered.filter(hit => hit?.id && !seen.has(hit.id) && seen.add(hit.id)).slice(0, Math.min(10, Math.max(1, limit)));
}

export function allDishesHref(query) {
  // The server corrects spelling again; retaining the original query preserves country and meal intent.
  return `/home/dishes?q=${encodeURIComponent(String(query || '').trim())}`;
}

export function dishDestination(hit) {
  if (hit.dishId) return `/home/dish/${encodeURIComponent(hit.dishId)}${hit.kind === 'variation' && hit.countryCodes?.[0] ? `?country=${encodeURIComponent(hit.countryCodes[0])}` : ''}`;
  return `/home/recipe/${encodeURIComponent(hit.recipeId || '')}`;
}
