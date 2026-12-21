import { foldText } from './search-text.js';
import { steakSaltMeasure } from './chloe-production.js';

export function steakSeasoningHelp(message, context = '') {
  const words = foldText(message);
  const steak = /\bsteaks?\b/;
  if (!steak.test(words) && !steak.test(foldText(context))) return '';
  const ask = /\b(?:how (?:do i |should i |to )?season|tell me how to season|how much (?:salt|pepper)|how do you know|that(?: is| s)? enough|right seasoning|already (?:salted|seasoned)|pre seasoned|too much salt)\b/;
  const starting = /\b(?:ready to cook|let s (?:start )?cook(?:ing)?|start cooking)\b/;
  const seasoned = /\b(?:i ve|i have|i) (?:already )?seasoned (?:it|the steak|my steak)\b/.test(words);
  if (seasoned && /\b(?:what s next|what do i do next|next step)\b/.test(words)) {
    return 'Next, get the pan ready. Heat a heavy skillet over medium-high heat and set your tongs nearby. Tell me when the pan is hot and we’ll sear the steak.';
  }
  if (!ask.test(words) && !starting.test(words)) return '';
  const needsAmount = /\b(?:how much|teaspoon|measur\w*|amount|how do you know|that(?: is| s)? enough|too much salt)\b/.test(words);
  const alreadySalted = /\b(?:already (?:salted|seasoned)|pre seasoned|i (?:salted|seasoned) (?:it|the steak))\b/.test(words);
  if (alreadySalted) return 'Skip the extra salt. Blot off any surface moisture with a paper towel, and tell me when you’re ready to heat the pan.';
  const measured = steakSaltMeasure(message);
  if (measured) return `Pat the steak dry with a paper towel. ${measured.say}`;
  const method = 'Pat the steak dry with a paper towel. Sprinkle salt in a light, even dusting over both sides, so you can still see the meat clearly. Go lighter on a thin steak. Add a few grinds of black pepper. If it’s already salted, skip the extra salt.';
  return needsAmount
    ? method + ' If you want a measured amount, is it a thin steak or about a finger thick or thicker, and is the salt fine or coarse?'
    : method + ' Tell me when it’s seasoned and we’ll get the pan ready.';
}
