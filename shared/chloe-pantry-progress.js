import { foldText } from './search-text.js';
import { sameFood } from './pantry-match.js';

export function pantryProgressIntent(message) {
  const words = foldText(message);
  if (/^(?:what are you (?:working on|doing)|what s the plan|where were we)$/.test(words)) return 'status';
  if (/\b(?:something|anything|kind of like|kind of|keep it|make it) (?:really |very |nice and )?(?:easy|simple|quick)\b/.test(words)) return 'easy';
  if (/^(?:yeah but |but |it s |that s |that is |the chicken is )*(?:very |really )?(?:small|a little|not much)$/.test(words)) return 'small';
  if (/^(?:they re |they are |both are |they re both )?(?:both )?(?:already )?cooked$/.test(words)) return 'both-cooked';
  if (/\b(?:rice|chicken|both)\b.*\b(?:raw|uncooked|cooked)\b/.test(words)) return 'prep-state';
  return '';
}

export function pantryMealProgress(rows, intent, task, message = '') {
  if (intent === 'status') {
    return task?.title ? { task, reply: `We’ve picked ${task.title}. ${task.next || task.question || 'We’re getting the ingredients ready.'}` }
      : { task, reply: 'I’m narrowing it down to one meal using the ingredients you told me about.' };
  }
  if (intent === 'easy' && ['rice', 'spinach', 'chicken'].every(food => rows.some(row => sameFood(row.name, food)))) {
    const next = { kind: 'spinach-rice-bowl', title: 'a spinach rice bowl', question: 'Are the rice and chicken already cooked, or is either still raw?' };
    return { task: next, reply: `Let’s make an easy spinach rice bowl and use the little bit of chicken for flavor. If the rice is cooked, this can come together in one pan. ${next.question}` };
  }
  if (task?.kind !== 'spinach-rice-bowl' || (intent !== 'both-cooked' && intent !== 'prep-state')) return null;
  const words = foldText(message);
  const prep = { ...task.prep };
  for (const food of ['rice', 'chicken']) {
    const state = words.match(new RegExp(`\\b${food} (?:is )?(?:already |still )?(raw|uncooked|cooked)\\b`))?.[1];
    if (state) prep[food] = state === 'uncooked' ? 'raw' : state;
    if (intent === 'both-cooked') prep[food] = 'cooked';
  }
  if (!prep.rice || !prep.chicken) {
    const missing = !prep.rice && !prep.chicken ? 'the rice and chicken' : !prep.rice ? 'the rice' : 'the chicken';
    const question = `Is ${missing} already cooked, or still raw?`;
    return { task: { ...task, prep, question }, reply: question };
  }
  const next = prep.chicken === 'raw'
    ? 'Start by rinsing the spinach and setting out the rice. Keep the raw chicken separate while you prep.'
    : prep.rice === 'raw'
      ? 'Start the rice using the directions on its package. While it cooks, rinse the spinach and set the cooked chicken aside.'
      : 'Start by setting the cooked rice and chicken beside the stove. Rinse the spinach and shake off the water.';
  return { task: { ...task, prep, question: '', next }, reply: next + ' Tell me when that’s ready.' };
}
