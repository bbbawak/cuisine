// One light stem for dish and food words. Never strip “fries” to “frie”.
// tomatoes → tomato, fries → fry, leaves → leaf, chips → chip.

const IRREGULAR = {
  tomatoes: 'tomato',
  potatoes: 'potato',
  leaves: 'leaf',
  knives: 'knife',
  loaves: 'loaf',
  lives: 'life',
  mice: 'mouse',
  geese: 'goose',
};

export function stemWord(value) {
  const word = String(value || '').toLowerCase().trim();
  if (!word) return word;
  if (IRREGULAR[word]) return IRREGULAR[word];
  if (word.length > 4 && word.endsWith('oes')) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (word.length > 4 && /(?:ches|shes|sses|xes)$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s') && !/(?:ss|us|is)$/.test(word)) return word.slice(0, -1);
  return word;
}
