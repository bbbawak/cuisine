export type CookingTip = { title: string; body: string };

const SALT: CookingTip = { title: 'Salt the water', body: 'Pasta water should taste like the sea. The noodles season themselves.' };
const GREENS: CookingTip = { title: 'Dry the greens', body: 'Wet leaves steam instead of frying. Pat them dry before they hit the pan.' };
const TASTE: CookingTip = { title: 'Taste at the end', body: 'Acid, salt, and fat are the last three checks before you serve.' };
const RICE: CookingTip = { title: 'Rest the rice', body: 'Turn the heat off and leave the lid on for ten minutes. The steam finishes it.' };

export function tipsFor(recipe: { title?: string; ingredients?: { name?: string }[]; steps?: string[] }) {
  const blob = [recipe.title, ...(recipe.ingredients || []).map((item) => item.name), ...(recipe.steps || [])].filter(Boolean).join(' ').toLowerCase();
  const tips: CookingTip[] = [];
  if (/\b(pasta|spaghetti|macaroni|penne|fettuccine|noodle)s?\b/.test(blob) && !/rice noodle/.test(blob)) tips.push(SALT);
  if (/\b(spinach|greens|bitterleaf|eru|waterleaf|kale|lettuce|leaves)\b/.test(blob)) tips.push(GREENS);
  if (/\brice\b/.test(blob) && !/rice noodle/.test(blob)) tips.push(RICE);
  tips.push(TASTE);
  return tips;
}
