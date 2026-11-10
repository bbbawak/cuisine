// Close-up food photographs from Pexels. Each one was checked against the recipe it is allowed to illustrate.
// Pexels License: https://www.pexels.com/license/
const fold = (value) => String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const photo = (id, photographer, titles, label) => ({
  image: `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=1200`,
  credit: `Photo: ${photographer} · Pexels License · Pexels`,
  license: 'Pexels License',
  source: `https://www.pexels.com/photo/${id}/`,
  photographer,
  titles,
  label,
});

// Only photographs that show the same dish as the recipe. A stuffed tomato is not caprese,
// a saffron plate is not mushroom risotto, and an eggplant curry is not the spinach curry.
export const PLATED_PHOTOS = {
  paella: photo('37371285', 'Aleyna Yetkin', ['seafood paella'], 'Pexels photograph of seafood paella. Not a photograph of this exact preparation.'),
  garlicshrimp: photo('8697543', 'Farhad Ibrahimzade', ['garlic butter shrimp'], 'Pexels photograph of garlic shrimp. Not a photograph of this exact preparation.'),
};

export function platedPhoto(id) {
  return PLATED_PHOTOS[id] || null;
}

export function platedByTitle(title) {
  const text = fold(title);
  if (!text) return null;
  return Object.values(PLATED_PHOTOS).find((item) => item.titles.includes(text)) || null;
}
