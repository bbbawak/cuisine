import { homeEditorial } from './home-layout.js';

// Keep the home feed bounded and avoid showcasing the same dish twice. Full counts and
// navigation remain unchanged: the user's Explore results are not truncated.
export function focusedHomeShelves(feed, day = new Date().getDate()) {
  const ids = new Set();
  const titles = new Set();
  const preview = (shelf) => {
    if (!shelf || !Array.isArray(shelf.items)) return null;
    const items = [];
    for (const item of shelf.items) {
      const title = String(item?.title || '').toLowerCase().trim();
      if (!item?.id || !title || ids.has(item.id) || titles.has(title)) continue;
      ids.add(item.id);
      titles.add(title);
      items.push(item);
      if (items.length === 4) break;
    }
    return items.length ? { ...shelf, items } : null;
  };
  const meal = preview(feed?.shelves?.find(shelf => shelf.id === 'tonight'));
  const feature = preview(homeEditorial(feed, day));
  return { meal, feature };
}
