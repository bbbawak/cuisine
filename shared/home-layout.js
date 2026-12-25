// Keep the editorial feature separate from the active meal and the complete browse catalog.
export function homeEditorial(feed, day = new Date().getDate()) {
  if (feed?.season?.items?.length) return feed.season;
  const choices = (feed?.shelves || []).filter(shelf =>
    (shelf.id === 'country' || shelf.id === 'caribbean') && shelf.items?.length);
  if (!choices.length) return null;
  const feature = choices[day % choices.length];
  if (feature.id !== 'country') return feature;
  const country = feature.title.match(/^(?:Breakfast|Lunch|Dinner) in (.+)$/i)?.[1];
  return country ? { ...feature, title: `A taste of ${country}` } : feature;
}

export function homeMealForHour(hour) {
  return hour >= 4 && hour < 11 ? 'breakfast' : hour >= 11 && hour < 14 ? 'lunch' : 'dinner';
}

// Approximate the actual card width, not the full hero width. Keep desktop and tablet photos sharp.
export function homeMealPhotoSlot(viewport, compact = false) {
  if (compact) return 82;
  const width = Math.max(240, Math.min(1280, Number(viewport) || 390));
  return Math.max(120, width >= 1024 ? Math.ceil((width * 0.66 - 64) / 3) : Math.ceil((width - 52) / 2));
}
