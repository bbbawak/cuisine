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
