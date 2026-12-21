// An observed action can be useful conversation even when a recipe step has more work left.
const actions = {
  mashed: 'mash', chopped: 'chop', diced: 'dice', sliced: 'slice', peeled: 'peel',
  drained: 'drain', rinsed: 'rinse', stirred: 'stir', mixed: 'mix', whisked: 'whisk',
  flipped: 'flip', folded: 'fold', grated: 'grate', seasoned: 'season', blended: 'blend',
};

function words(text) {
  return String(text || '').toLowerCase().replace(/’/g, "'").replace(/[.!?,]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function stepReport(message, instruction) {
  const previous = words(instruction);
  const reply = words(message);
  const match = reply.match(/^(?:(?:yes|yeah|okay) )?(?:i|we)(?:'ve| have)? (?:just |already )?(\w+) (.+?)(?: already| just now)?$/);
  if (!match || !Object.hasOwn(actions, match[1])) return false;
  const verb = actions[match[1]];
  if (!new RegExp('\\b' + verb + '\\b').test(previous)) return false;
  const object = match[2].replace(/^the /, '');
  if (/^(?:it|them)$/.test(object)) return true;
  return /^[a-z]+(?: [a-z]+){0,3}$/.test(object) && (' ' + previous + ' ').includes(' ' + object + ' ');
}

export function confirmsSingleInstruction(message, instruction) {
  if (!stepReport(message, instruction)) return false;
  const text = String(instruction).trim().replace(/[.!]$/, '');
  // Timing, doneness cues and additional actions still need confirmation.
  if (/[,;:.!?]|\b(?:and|then|until|before|after|for|while|once|when|if|to)\b/i.test(text)) return false;
  const normalized = words(text);
  return Object.values(actions).some(verb => normalized.startsWith(verb + ' '));
}
