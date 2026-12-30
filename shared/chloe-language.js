// Chloe speaks English unless the cook plainly asks for another language she supports.
// A dish ("switch to French toast"), a negation ("don't speak French") or a remark
// ("we speak French at home") is never a switch.

const LEAD = '(?:(?:hey|hi|ok|okay|yes|no|now|and|so|well|actually|chloe|please|only|just|lets|let us|i want you to|i need you to|you need to|you should|can you|can we|could you|could we|will you|would you) )*';
const TAIL = '(?: (?:please|now|again|only|instead|with me|to me|for me|from now on|all the time|chloe|for now|today|and stay there))*';
const VERB = '(?:speak|talk|continue|switch|change|answer|reply|respond|go|stay|stick|keep it|keep talking|keep speaking|say it|say that)';
const OTHER = '(?:french|spanish|creole|haitian creole|kreyol|languages?|portuguese|italian|german|arabic|chinese|hindi|japanese|korean|anything else)';

const TO_ENGLISH = [
  new RegExp(`^${LEAD}${VERB}(?: (?:to|with) (?:me|us))?(?: back)?(?: to| in| with)?(?: only)? english${TAIL}$`),
  new RegExp(`^${LEAD}(?:in |only |just )*english${TAIL}$`),
  new RegExp(`^(?:chloe )?(?:please )?(?:dont|do not|stop|quit|never|why are you|why do you|why did you|you keep|she keeps)\\b.*\\b(?:speak|talk|answer|reply|switch|chang)\\w*\\b.*\\b${OTHER}\\b`),
  new RegExp(`^i (?:only (?:speak|understand) english|(?:dont|do not|cant|cannot) (?:speak|understand) ${OTHER})\\b`),
];
const to = (name) => new RegExp(`^${LEAD}${VERB}(?: (?:to|with) (?:me|us))?(?: over)?(?: to| in)? ${name}${TAIL}$`);
const TO_FRENCH = [to('french')];
const TO_CREOLE = [
  to('(?:haitian creole|haitian kreyol|kreyol)'),
  /\b(?:ann?|annou) pale kreyol\b/, /^pale kreyol\b/, /\bkontinye an haitian kreyol\b/, /\bki premye etap\b/,
];

const foldSentence = (text) => text.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .replace(/['’]/g, '').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
const sentences = (message) => String(message || '').split(/[.!?;,:\n…]+/).map(foldSentence).filter(Boolean);

/** @returns {'en' | 'fr' | 'ht' | null} the language the cook plainly asked for, or null. The last request wins. */
export function languageAsk(message) {
  let asked = null;
  for (const line of sentences(message)) {
    if (TO_ENGLISH.some((rule) => rule.test(line))) asked = 'en';
    else if (TO_FRENCH.some((rule) => rule.test(line))) asked = 'fr';
    else if (TO_CREOLE.some((rule) => rule.test(line))) asked = 'ht';
  }
  return asked;
}

export const LANGUAGE_NAMES = Object.freeze({ en: 'American English', fr: 'French', ht: 'Haitian Creole' });

/** Tells an open voice session which language to use from here on. */
export function languageNotice(language) {
  const name = LANGUAGE_NAMES[language] || LANGUAGE_NAMES.en;
  return {
    type: 'conversation.item.create',
    item: { type: 'message', role: 'system', content: [{ type: 'input_text', text: `From now on reply only in ${name}, until the cook plainly asks for another language. Do not mention this.` }] },
  };
}

// Everyday function words, not food words: "poulet à la crème" or "arroz con pollo" alone never counts.
const FOREIGN = new Set(('je tu nous vous est sont avec pour dans mais votre vos que qui cette oui bonjour voulez pouvez faire '
  + 'el los las una es son para pero usted tu que como puedes quieres hola muy esta tiene vamos '
  + 'mwen ou nou yo pou nan ak ki sa vle ka se pa yon wi '
  + 'il che sono questo puoi vuoi ciao o os uma voce nao com '
  + 'ich du ist und nicht mit der das ein eine wir sie').split(' '));
const ENGLISH = new Set(('the a an is are was and or to of in on for with you your i im it its this that have has can do what '
  + 'let lets want would like yes no so but if me my we how about here okay ok add cook heat until then').split(' '));

/** True only when a spoken reply is clearly in another language. */
export function soundsForeign(text) {
  const said = String(text || '');
  const letters = said.match(/\p{L}/gu) || [];
  if (letters.length >= 6 && letters.filter((letter) => !/\p{Script=Latin}/u.test(letter)).length > letters.length / 2) return true;
  const words = foldSentence(said).split(' ').filter(Boolean);
  if (words.length < 5) return false;
  const foreign = words.filter((word) => FOREIGN.has(word)).length;
  const english = words.filter((word) => ENGLISH.has(word)).length;
  return foreign >= 3 && foreign > english * 2;
}

/**
 * A reply that reads checked words aloud. With the conversation in view the voice model answered the cook
 * itself and left the checked recipe out, so it is given only the words to read, and no tools.
 */
export function readAloud(text) {
  const words = String(text || '');
  return {
    instructions: `You are the voice of a cooking app reading a script. Say exactly the words in the script${soundsForeign(words) ? '' : ', in English'}, warmly and naturally, from the first word to the last. Do not answer it, add to it, shorten it, translate it or comment on it. Then stop.`,
    input: [{ type: 'message', role: 'user', content: [{ type: 'input_text', text: `Script: ${words}` }] }],
    tool_choice: 'none',
  };
}
