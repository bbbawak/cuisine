export type CookingTip = { title: string; body: string };

const SALT: CookingTip = { title: 'Salt the water', body: 'Pasta water should taste like the sea. The noodles season themselves.' };
const GREENS: CookingTip = { title: 'Dry the greens', body: 'Wet leaves steam instead of frying. Pat them dry before they hit the pan.' };
const RICE: CookingTip = { title: 'Rest the rice', body: 'Turn the heat off and leave the lid on for ten minutes. The steam finishes it.' };

export function tipsFor(recipe: { title?: string; ingredients?: { name?: string }[]; steps?: string[]; guidance?: CookingTip[] }) {
  if (recipe.guidance?.length) return recipe.guidance;
  const blob = [recipe.title, ...(recipe.ingredients || []).map((item) => item.name), ...(recipe.steps || [])].filter(Boolean).join(' ').toLowerCase();
  const tips: CookingTip[] = [];
  const steps = (recipe.steps || []).join(' ');
  if (/\b(pasta|spaghetti|macaroni|penne|fettuccine|noodle)s?\b/.test(blob) && !/rice noodle/.test(blob) && !/salt/i.test(steps)) tips.push(SALT);
  if (/\b(spinach|kale|lettuce)\b/.test(blob) && /\b(fry|saut[eé]|pan)\b/i.test(steps) && !/\b(simmer|stew|do not pat|don't pat)\b/i.test(steps)) tips.push(GREENS);
  if (/\brice\b/.test(blob) && !/\bdrain(?:ed|ing)?\b/i.test(steps) && !/rice noodle/.test(blob) && !/\brest\b/i.test(steps)) tips.push(RICE);
  return tips;
}
