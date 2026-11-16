// Hands-free cooking commands.
// Pure functions. Nothing here listens, speaks, or touches a timer. The screen passes in what was heard and what the
// cook session looks like, and gets back what to say and which actions to run. That keeps the rules testable without a microphone.
//
// Rules this file enforces:
// - A fixed command set, matched against the whole utterance. A long sentence that happens to contain "next" is not a command.
// - A command that changes something (step, timer, finishing) runs only when it was heard clearly and matched exactly.
//   A near match or a low-confidence match is repeated back and waits for yes or no.
// - Nothing advances a step on its own. The app never moves on because a timer ended or the cook was quiet.
// - Pausing guidance stops talking. It never says or implies that a stove, oven, or timer was paused.
// - Doneness is never judged from words or a timer. The answer points to a thermometer and the recipe.

const UNITS = { hour: 3600, hours: 3600, hr: 3600, hrs: 3600, minute: 60, minutes: 60, min: 60, mins: 60, second: 1, seconds: 1, sec: 1, secs: 1 };
const ONES = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
// What speech recognition often writes for a number said right before a unit: "timer for to minutes".
const HOMOPHONES = { won: 1, to: 2, too: 2, tu: 2, for: 4, ate: 8 };
const MAX_TIMER_SECONDS = 6 * 3600;

import { findTechnique, techniquesInStep, techniqueSentence } from './techniques.js';
import { assessReadiness, checkReading, foodSafetyAnswer, parseTemperature, readObservation, VERDICT_LABEL } from './readiness.js';
import { detectProblem, troubleshoot } from './troubleshoot.js';

export const STATE_CHANGING = new Set(['next', 'back', 'timerSet', 'timerStep', 'timerCancel', 'finish', 'temperature']);

export function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[’‘`]/g, "'")
    .replace(/'s\b/g, ' is')
    .replace(/n't\b/g, ' not')
    .replace(/'m\b/g, ' am')
    .replace(/(\d)\.(\d)/g, '$1\u0001$2')
    .replace(/[^a-z0-9\u0001\s]/g, ' ')
    .replace(/\u0001/g, '.')
    .replace(/\s+/g, ' ')
    .trim();
}

// "twenty five" -> 25, "one hundred and five" -> 105. Returns [value, wordsUsed] or null.
function numberAt(tokens, start) {
  let total = 0;
  let current = 0;
  let used = 0;
  let seen = false;
  for (let index = start; index < tokens.length; index += 1) {
    const word = tokens[index];
    if (/^\d+(?:\.\d+)?$/.test(word)) {
      if (seen) break;
      return [Number(word), 1];
    }
    if (word in ONES) { current += ONES[word]; seen = true; used += 1; continue; }
    if (word in TENS) { current += TENS[word]; seen = true; used += 1; continue; }
    if (word === 'hundred' && seen) { current = Math.max(1, current) * 100; used += 1; continue; }
    if (word === 'and' && seen && (tokens[index + 1] in ONES || tokens[index + 1] in TENS)) { used += 1; continue; }
    break;
  }
  if (!seen) return null;
  total += current;
  return [total, used];
}

// Turn word numbers into digits and drop filler, so "set a timer for twenty five minutes" reads "set a timer for 25 minutes".
export function digitize(text) {
  const tokens = normalize(text).split(' ').filter(Boolean);
  const out = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const word = tokens[index];
    const next = tokens[index + 1];
    const beforeUnit = next in UNITS;
    if (beforeUnit && word in HOMOPHONES && (word !== 'for' || tokens[index - 1] === 'for' || index === 0) && !/^\d/.test(tokens[index - 1] || '')) {
      out.push(String(HOMOPHONES[word]));
      continue;
    }
    if ((word === 'a' || word === 'an') && beforeUnit) { out.push('1'); continue; }
    const found = numberAt(tokens, index);
    if (found) { out.push(String(found[0])); index += found[1] - 1; continue; }
    out.push(word);
  }
  return out.join(' ');
}

// Seconds from speech, or { vague: true } for "a few minutes", or null when no duration was said.
export function parseDuration(text) {
  let value = normalize(text)
    .replace(/\bhalf (?:an |a )?hour\b/g, '30 minutes')
    .replace(/\b(?:a )?quarter (?:of an |of a )?hour\b/g, '15 minutes');
  value = digitize(value);
  value = value
    .replace(/\b(?:1 hour and a half|hour and a half|1 and a half hours?)\b/g, '90 minutes')
    .replace(/\b(\d+) and a half (hours?|minutes?|mins?)\b/g, (_, whole, unit) => `${Number(whole) + 0.5} ${unit}`);
  if (/\b(?:few|couple|bit|while|some|several)\b/.test(value) && !/\d/.test(value)) return { vague: true };
  const pattern = /(\d+(?:\.\d+)?)\s*(hours?|hrs?|minutes?|mins?|seconds?|secs?)\b/g;
  let seconds = 0;
  let match;
  let found = false;
  while ((match = pattern.exec(value))) {
    found = true;
    seconds += Math.round(Number(match[1]) * UNITS[match[2]]);
  }
  if (!found) return null;
  if (seconds < 5 || seconds > MAX_TIMER_SECONDS) return { vague: true, out: true };
  return seconds;
}

export function spokenDuration(seconds) {
  const total = Math.max(0, Math.round(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const parts = [];
  if (hours) parts.push(`${hours} ${hours === 1 ? 'hour' : 'hours'}`);
  if (minutes) parts.push(`${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`);
  if (secs && !hours) parts.push(`${secs} ${secs === 1 ? 'second' : 'seconds'}`);
  return parts.join(' ') || '0 seconds';
}

const UNIT_WORDS = { tbsp: 'tablespoon', tsp: 'teaspoon', g: 'gram', kg: 'kilogram', ml: 'milliliter', l: 'liter', oz: 'ounce', lb: 'pound', cup: 'cup', cups: 'cup', pcs: '', pc: '', clove: 'clove', cloves: 'clove', sprig: 'sprig', sprigs: 'sprig', can: 'can', cans: 'can', slice: 'slice', slices: 'slice', bunch: 'bunch', pinch: 'pinch' };
function fraction(value) {
  const whole = Math.floor(value);
  const rest = Math.round((value - whole) * 100) / 100;
  const names = { 0.25: 'a quarter', 0.33: 'a third', 0.5: 'a half', 0.67: 'two thirds', 0.75: 'three quarters' };
  if (!rest) return String(whole);
  if (rest in names) return whole ? `${whole} and ${names[rest]}` : names[rest];
  return String(Math.round(value * 100) / 100);
}

// "0.5 tsp salt" -> "a half teaspoon of salt". An amount written in words ("to taste") stays as written.
export function spokenAmount(item) {
  const name = String(item?.name || '').toLowerCase();
  const amount = Number(item?.amount);
  if (!name) return '';
  if (!Number.isFinite(amount) || amount <= 0) return item?.amount ? `${item.amount} ${name}` : `${name}, with no amount written`;
  const unit = String(item.unit || '').toLowerCase();
  const word = unit in UNIT_WORDS ? UNIT_WORDS[unit] : unit;
  const plural = word && amount > 1 ? `${word}${/ch$|sh$/.test(word) ? 'es' : 's'}` : word;
  if (!word) return `${fraction(amount)} ${name}${amount > 1 && !/s$/.test(name) ? '' : ''}`.trim();
  return `${fraction(amount)} ${plural} of ${name}`;
}

// Text ready for a speech voice: degrees and abbreviations written out, long runs trimmed at a sentence.
export function speakable(text, limit = 420) {
  const value = String(text || '')
    .replace(/(\d+)\s*°\s*C\s*\/\s*(\d+)\s*°\s*F/gi, '$1 degrees Celsius, $2 degrees Fahrenheit')
    .replace(/(\d+)\s*°\s*C\b/gi, '$1 degrees Celsius')
    .replace(/(\d+)\s*°\s*F\b/gi, '$1 degrees Fahrenheit')
    .replace(/\btbsp\b/gi, 'tablespoons').replace(/\btsp\b/gi, 'teaspoons')
    .replace(/(\d)\s*ml\b/gi, '$1 milliliters').replace(/(\d)\s*kg\b/gi, '$1 kilograms').replace(/(\d)\s*g\b/gi, '$1 grams')
    .replace(/\s+/g, ' ').trim();
  if (value.length <= limit) return value;
  const cut = value.slice(0, limit);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! '));
  return `${end > 120 ? cut.slice(0, end + 1) : cut}`.trim() + ' The full step is on screen.';
}

function distance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const held = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = held;
    }
  }
  return row[b.length];
}

const NEAR = [
  ['next step', 'next'], ['next', 'next'], ['go back', 'back'], ['previous step', 'back'], ['previous', 'back'], ['repeat that', 'repeat'], ['repeat', 'repeat'], ['ingredients', 'ingredients'],
];

const WAKE = /\b(?:hey|ok|okay|hi)?\s*(?:chef|nala)\b/g;
const FILLER = /\b(?:please|can you|could you|would you|will you|just|now|for me|me)\b/g;

function clean(text) {
  return normalize(text).replace(WAKE, ' ').replace(FILLER, ' ').replace(/\s+/g, ' ').trim();
}

// One utterance in, one command out. { intent: 'unknown' } when it is not in the command set.
export function parseVoiceCommand(raw) {
  const heard = normalize(raw);
  const addressed = /\b(?:chef|nala)\b/.test(heard);
  const t = clean(raw);
  const tokens = t ? t.split(' ') : [];
  const result = (intent, args = {}, exact = true) => ({ intent, args, exact, addressed, heard, text: t });
  // A fire is answered first, however long or confused the sentence is.
  if (t && tokens.length <= 40 && detectProblem(t) === 'fire') return result('problem', { id: 'fire', text: t });
  if (!t || tokens.length > 14) return result('unknown');

  // Cooking mode, by voice. "Chef, just answer when I ask" goes quiet except for timers and safety.
  if (/^(?:(?:answer|respond|reply|speak|talk)(?: only)? when i ask(?: you)?|only (?:answer|respond|speak|talk) when i ask|ask only(?: mode)?|ask chef(?: mode)?|be quiet unless i ask|stay quiet unless i ask)$/.test(t)) return result('mode', { value: 'ask' });
  if (/^(?:guided(?: mode)?|guide me|cook with me|go back to guided(?: mode)?|switch to guided(?: mode)?|walk me through it|walk me through)$/.test(t)) return result('mode', { value: 'guided' });
  if (/^(?:extra coaching|coach me|more coaching|coaching(?: mode)?|give me more tips|teach me as we go|switch to (?:extra )?coaching(?: mode)?)$/.test(t)) return result('mode', { value: 'coach' });
  // A thermometer reading: "thermometer says 165 fahrenheit", "it reads seventy four celsius", "temperature is 74 c".
  if (/\b(?:thermometer|probe|temperature|temp|reads?|reading|degrees|celsius|fahrenheit)\b/.test(t) && /\d/.test(digitize(t)) && !/\b(?:minutes?|mins?|seconds?|hours?|timer)\b/.test(t) && !/^(?:what|how|should|can|is|do)\b/.test(t)) {
    const parsed = parseTemperature(digitize(t));
    if (parsed) return result('temperature', parsed);
  }
  // "Look at my rice", "can you see this", "let me show you": Chef opens its photo panel. The camera is never started from here.
  if (/^(?:look at (?:my |the |this )?.{0,24}|(?:can|could) you (?:see|look at|check) (?:this|my .{1,24}|the .{1,24})|let me show you(?: .{1,24})?|show (?:you|chef)(?: (?:my|the|this) .{1,24})?|take a look(?: at .{1,24})?|check (?:this|my .{1,24}) (?:out|for me)|something does not look right|this does not look right|does this look (?:right|ready|done|ok|okay).*)$/.test(t)) return result('show', { subject: (t.match(/\b(?:at|my|the) ((?:rice|stew|sauce|soup|chicken|meat|pot|pan|dough|bread|cake|onions?|plantains?|pasta|fish)\b)/) || [])[1] || '' });
  // What Chef understood of a cooking problem, said in plain words.
  const trouble = detectProblem(t);
  if (trouble && tokens.length <= 16) return result('problem', { id: trouble, text: t });

  if (/^(?:stop listening|mic off|microphone off|turn off (?:the )?(?:mic|microphone)|goodbye|that is all|stop hands free)$/.test(t)) return result('micOff');
  if (/^(?:help|what can i say|what commands|commands)$/.test(t)) return result('help');
  if (/^(?:what is next|what comes next|what is the next step|tell me the next step|what is after this)$/.test(t)) return result('peek');
  if (/^(?:what step am i on|which step(?: am i on)?|where am i|what is the current step|what step is this)$/.test(t)) return result('where');

  if (/^(?:go to |go |move to |move on to |move )?(?:the )?next(?: step| one| instruction)?$/.test(t) || /^(?:ready for the next(?: step)?|go forward)$/.test(t)) return result('next');
  if (/^(?:go |move |step )?back(?: a step| one step| to the last step)?$|^(?:go to |go )?(?:the )?previous(?: step| one| instruction)?$|^back up$/.test(t)) return result('back');
  if (/^(?:repeat|repeat that|say that again|say again|say it again|again|what was that|what did you say|come again|i did not (?:catch|hear|get) (?:that|it)|sorry what|pardon|read (?:it |that |the step )?again|read the step|repeat (?:the |that |this )?(?:last |current )?(?:instruction|step))$/.test(t)) return result('repeat');
  if (/^(?:read|list|tell me)(?: the)?(?: step)? ingredients(?: for (?:this|the) step)?$|^(?:what do i need|what ingredients(?: do i need)?|ingredients)$/.test(t)) return result('ingredients');

  if (/^(?:resume|resume guidance|resume cooking|keep going|continue guidance|carry on)$/.test(t)) return result('resume');
  if (/^(?:pause|pause guidance|pause cooking|pause voice|be quiet|quiet|stop talking|stop reading|stop|hold on|wait)$/.test(t)) return result('pause');
  if (/^(?:speak |talk |read )?(?:more )?(?:slower|slow down|more slowly)$/.test(t)) return result('slower');
  if (/^(?:speak |talk |read )?(?:faster|speed up|more quickly)$/.test(t)) return result('faster');
  if (/^(?:keep it short|keep it brief|be brief|shorter answers|less detail|short answers)$/.test(t)) return result('detail', { value: 'short' });
  if (/^(?:more detail|give me more detail|full detail|explain more|longer answers|detailed answers)$/.test(t)) return result('detail', { value: 'full' });
  if (/^(?:finish|finish cooking|end cooking|i am done cooking|i am finished cooking|we are done cooking|finish the recipe|done cooking)$/.test(t)) return result('finish');

  if (/^(?:how (?:much )?(?:time|long)(?: is)?(?: there)?(?: left| remaining)(?: on (?:the )?(.+))?|(?:time|how long) (?:left|remaining)|what is the time (?:left|remaining))$/.test(t)) {
    return result('timerRemaining', { label: (t.match(/ on (?:the )?(.+)$/) || [])[1] || '' });
  }
  // "add two" has no object. Chef asks what is meant and changes nothing.
  if (/^(?:add|put in|put|use)(?: (?:one|two|three|four|five|six|seven|eight|nine|ten|\d+|some|more|a little|a bit|a few|another|a pinch|a spoon|a cup))+$/.test(t) && !/\btimers?\b/.test(t)) return result('ambiguousAdd', { phrase: t });
  const timerWords = /\btimers?\b/.test(t);
  if (timerWords) {
    if (/^(?:cancel|stop|delete|clear|remove|turn off|dismiss|kill)\b/.test(t)) {
      const all = /\b(?:all|every|everything)\b/.test(t);
      const label = t.replace(/^(?:cancel|stop|delete|clear|remove|turn off|dismiss|kill)\b/, '').replace(/\b(?:all|every|everything|the|my|a|that|this|timers?)\b/g, ' ').replace(/\s+/g, ' ').trim();
      return result('timerCancel', { all, label });
    }
    if (/^(?:how|what|check|read|tell|time|timer status)\b/.test(t) || /\b(?:left|remaining|status)\b/.test(t)) {
      const label = t.replace(/\b(?:how|much|long|time|is|there|left|remaining|on|the|what|check|read|tell|timers?|status|for|of|my)\b/g, ' ').replace(/\s+/g, ' ').trim();
      return result('timerRemaining', { label });
    }
    if (/^(?:set|start|create|add|make|put on|begin)\b|^timer\b|^\d/.test(t) || /^(?:a|an) /.test(t)) {
      const seconds = parseDuration(t);
      const digits = digitize(t);
      let label = digits
        .replace(/\d+(?:\.\d+)?\s*(?:hours?|hrs?|minutes?|mins?|seconds?|secs?)\b/g, ' ')
        .replace(/\b(?:and|a half)\b/g, ' ')
        .replace(/^(?:set|start|create|add|make|put on|begin)\b/, ' ')
        .replace(/\b(?:a|an|another|new|the|timer|timers|for|of|called|named|on|to)\b/g, ' ')
        .replace(/\s+/g, ' ').trim();
      if (label.split(' ').length > 3) label = '';
      if (seconds && typeof seconds === 'object') return result('timerSet', { vague: true, out: Boolean(seconds.out), label });
      if (typeof seconds === 'number') return result('timerSet', { seconds, label });
      return result('timerStep', { label });
    }
  }

  const substitute = t.match(/^(?:i do not have|i have no|i am out of|i ran out of|i am missing|we are out of|substitute for|substitute|swap out|what can i use (?:instead of|for)|can i use (?:something else|something) (?:instead of|for)|do i need) (.+)$/);
  if (substitute) return result('substitute', { item: substitute[1].replace(/^(?:any|some|the|a|an)\s+/, '').trim() });
  const instead = t.match(/^can i (?:use|swap in|replace it with) (.+?) (?:instead of|in place of|for) (.+)$/);
  if (instead) return result('substitute', { item: instead[2].trim(), with: instead[1].trim() });

  const many = t.match(/^how (?:much|many)(?: of)?(?: the)? (.+?)(?: do i need| should i (?:add|use|put)| does (?:it|this|the recipe) (?:need|call for)| is (?:needed|there|in it))?$/);
  if (many && !/\b(?:time|long|left|more)\b/.test(many[1])) return result('howMuch', { item: many[1].trim() });

  const done = t.match(/^(?:is|are) (?:my |the |it |this )?(.{1,32}?) ?(?:cooked|done|ready|safe(?: to eat)?)(?: yet| through| enough)?$|^how do i know (?:if |when )?(?:it is|my .+ is|the .+ is)? ?(?:cooked|done|ready)/);
  if (done) return result('doneness', { subject: (done[1] || '').trim() });

  // Technique help comes from written entries, not from a model. "explain this technique" uses the step on screen.
  const named = t.match(/^(?:please )?(?:explain|describe|teach me|show me|tell me about|what is|what does|what do you mean by|how do i|how to|how do you|how can i|help me)\s+(?:to |the |a |an )?(.{2,30}?)(?: mean| means)?$/);
  if (named && findTechnique(named[1])) return result('technique', { id: findTechnique(named[1]).id });
  if (/^(?:explain|describe|teach me|show me|help me with|tell me about) (?:this|the current|that|the) (?:technique|step|method|instruction)$|^(?:what|how) (?:does|do) (?:this|that) (?:step )?mean$|^i do not understand (?:this|that|the) (?:step|instruction|technique)$/.test(t)) return result('technique', { id: '' });
  if (/^(?:change|switch|set)(?: the)?(?: voice| speech| spoken)? language(?: to .{2,24})?$|^(?:speak|talk|answer|reply) in (?!slower|faster|more)[a-z ]{3,20}$/.test(t)) return result('language');
  if (/^(?:check|read|tell me|show)(?: my)?(?: pantry| kitchen)(?: availability| ingredients)?$|^(?:what am i missing|am i missing anything|do i have everything|do i have all (?:of )?the ingredients|check pantry availability|check what i have|what do i have)$/.test(t)) return result('pantry', { item: '' });
  const have = t.match(/^do i have (?:any |some |enough |the )?(.{2,30}?)(?: left| at home| in my kitchen)?$/);
  if (have && !/\beverything\b|^all\b/.test(have[1])) return result('pantry', { item: have[1].trim() });

  // What the cook tastes or sees: "the rice is still hard", "it looks golden", "the center is firm".
  if (/^(?:it|they|this|the [a-z ]{1,24}|my [a-z ]{1,24}|rice|sauce|stew|soup|chicken|onions?|plantains?|dough|bread|cake)\b.{0,50}\b(?:is|are|looks?|feels?|tastes?|smells?|seems?|came out|turned out|got)\b/.test(t) || /^(?:still|almost|not yet|nearly)\b/.test(t)) return result('observe', { text: t });
  if (/^(?:what|how|why|when|can|could|should|is|are|do|does|explain|tell me|show me)\b/.test(t) && tokens.length >= 3) return result('ask', { question: t });

  for (const [phrase, intent] of NEAR) {
    if (t.length >= 3 && Math.abs(t.length - phrase.length) <= 2 && distance(t, phrase) <= Math.max(1, Math.floor(phrase.length * 0.2))) return result(intent, {}, false);
  }
  return result('unknown');
}

export function parseYesNo(raw) {
  const t = clean(raw);
  if (/^(?:yes|yeah|yep|yup|sure|correct|right|do it|go ahead|please do|that is right|affirmative|ok|okay)$/.test(t)) return 'yes';
  if (/^(?:no|nope|nah|do not|cancel|never mind|nevermind|stop|wrong|negative|not that)$/.test(t)) return 'no';
  return '';
}

const WORD_FOR = {
  next: 'next step', back: 'previous step', timerSet: 'set that timer', timerStep: 'start the timer', timerCancel: 'cancel the timer', finish: 'finish cooking',
};

function describeConfirm(command, ctx) {
  if (command.intent === 'timerSet' && command.args.seconds) return `Set a ${spokenDuration(command.args.seconds)} timer${command.args.label ? ` for ${command.args.label}` : ''}?`;
  if (command.intent === 'timerCancel') return command.args.all ? 'Cancel all timers?' : `Cancel the ${command.args.label ? `${command.args.label} ` : ''}timer?`;
  if (command.intent === 'next') return `Go to step ${Math.min(ctx.steps.length, ctx.step + 2)}?`;
  if (command.intent === 'back') return `Go back to step ${Math.max(1, ctx.step)}?`;
  if (command.intent === 'finish') return 'Finish cooking? This ends this cooking session.';
  if (command.intent === 'temperature') return `I heard ${command.args.value} degrees ${command.args.unit === 'C' ? 'Celsius' : 'Fahrenheit'}. Is that what the thermometer says?`;
  return `Did you say ${WORD_FOR[command.intent] || command.intent}?`;
}

export const HELP_LINE = 'You can say: next step, go back, repeat, read ingredients, how much of an ingredient, explain this technique, do I have onions, I do not have onions, set a timer for ten minutes, how much time is left, cancel the timer, pause, resume, speak slower, finish cooking.';

export const DONENESS_LINE = 'I can not see or measure your food, and a finished timer does not mean it is safe. Check with a food thermometer in the thickest part: 74 degrees Celsius, 165 Fahrenheit for chicken and other poultry and for ground meat dishes, 71 Celsius, 160 Fahrenheit for ground beef and pork, and 63 Celsius, 145 Fahrenheit for fish and whole cuts of beef, pork, or lamb, with a three minute rest for the meat. Use the temperature in your recipe when it gives one.';

function matchItem(list, asked) {
  const needle = normalize(asked).replace(/\b(?:the|some|any|of)\b/g, ' ').replace(/\s+/g, ' ').trim();
  if (!needle) return [];
  const root = (word) => word.replace(/(?:es|s)$/, '');
  const wanted = needle.split(' ').map(root);
  return list.filter((item) => {
    const name = normalize(item.name).split(' ').map(root);
    return wanted.every((word) => name.some((part) => part === word || part.startsWith(word) || word.startsWith(part)));
  });
}

function stepLine(ctx, index) {
  const text = ctx.steps[index] || '';
  // Short keeps the whole instruction and only drops "of N".
  return `Step ${index + 1}${ctx.detail === 'short' ? '' : ` of ${ctx.steps.length}`}. ${speakable(text)}`;
}

function timerLine(timer) {
  const left = timer.seconds <= 0 ? 'finished' : `${spokenDuration(timer.seconds)} left`;
  return `${timer.label || 'Timer'}: ${left}${timer.running === false && timer.seconds > 0 ? ', paused' : ''}`;
}

export function initialVoiceState(overrides = {}) {
  return { pending: null, paused: false, mode: 'guided', rate: 1, detail: 'full', last: { text: '', at: 0 }, ...overrides };
}

const CONFIRM_WINDOW = 9000;
const DUPLICATE_WINDOW = 1800;


const PENDING_LONG = new Set(['trouble', 'check', 'reading', 'unit']);
const LONG_WINDOW = 90000;
const STOP = new Set(['the', 'a', 'an', 'in', 'of', 'all', 'way', 'is', 'it', 'to', 'and', 'at', 'on', 'like', 'with', 'still', 'just', 'really', 'very', 'i', 'my', 'are', 'there', 'or']);
const stem = (word) => word.slice(0, 4);

// Which answer to a readiness question the cook meant. A negation ("not firm") is not guessed at: it asks again.
function matchOption(text, check) {
  const t = normalize(text);
  const said = t.split(' ').filter((word) => word && !STOP.has(word));
  if (!said.length) return null;
  const negated = /\b(?:not|never|no longer|isn't|isnt|aren't|arent|barely)\b/.test(t);
  let best = null; let tie = false; let top = 0;
  for (const option of check.options || []) {
    const label = normalize(option.label).split(' ').filter((word) => word && !STOP.has(word));
    if (negated && !/^(?:no|not)\b/.test(normalize(option.label))) continue;
    const score = label.filter((word) => said.some((heard) => heard === word || (word.length > 3 && heard.length > 3 && stem(heard) === stem(word)))).length;
    if (score > top) { top = score; best = option; tie = false; } else if (score === top && score > 0) tie = true;
  }
  return top > 0 && !tie ? best : null;
}

function checkOptions(check) { return (check?.options || []).map((option) => option.label.toLowerCase()).join(', or '); }

// One short spoken answer for a verdict: the label, the single most useful reason, and the one question that comes next.
function verdictLine(out, criteria) {
  const next = out.missing[0];
  const check = next ? (criteria?.checks || []).find((item) => item.id === next.id) : null;
  const parts = [`${out.label}.`];
  if (out.reasons[0]) parts.push(out.reasons[0]);
  if (out.verdict === 'not_ready' && out.recovery?.[0]) parts.push(out.recovery[0]);
  if (out.verdict === 'problem' && out.recovery?.[0]) parts.push(out.recovery[0]);
  if (out.safetyNote && out.verdict !== 'ready') parts.push(out.safetyNote);
  if (next) parts.push(next.question + (check ? ` You can say: ${checkOptions(check)}.` : ''));
  else if (out.nextAction) parts.push(out.nextAction);
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

function mergeEvidence(evidence, entries, now, step) {
  const base = evidence && typeof evidence === 'object' ? evidence : {};
  return { ...base, observations: [...(base.observations || []), ...entries.map((entry) => ({ id: entry.id, option: entry.option, source: 'user', at: now, step }))] };
}

// The whole conversation turn. `ctx`: { now, steps[], step, ingredients[], stepIngredients[], timers[{id,label,seconds,running}],
// cue: { minutes, purpose } | null, substitutions[] }. Returns { state, say, effects[], heard, status }.
export function handleUtterance(state, utterance, ctx) {
  const now = ctx.now ?? Date.now();
  ctx = { ...ctx, detail: state.detail === 'short' ? 'short' : 'full' };
  const text = typeof utterance === 'string' ? utterance : utterance.text;
  const confidence = typeof utterance === 'string' ? undefined : utterance.confidence;
  const conf = Number(confidence) > 0 ? Number(confidence) : 0.85;
  const next = { ...state, last: { text: normalize(text), at: now } };
  const reply = (say, effects = [], extra = {}) => ({ state: { ...next, ...extra.state }, say, effects, heard: text, status: extra.status || 'ok' });
  const quiet = (status = 'ignored') => ({ state: next, say: '', effects: [], heard: text, status });

  if (!normalize(text)) return quiet('empty');
  if (state.last.text === normalize(text) && now - state.last.at < DUPLICATE_WINDOW) return { state, say: '', effects: [], heard: text, status: 'duplicate' };

  // A question the screen asked comes first: yes or no, or the length of a timer.
  const pending = state.pending && now - state.pending.at < (PENDING_LONG.has(state.pending.type) ? LONG_WINDOW : CONFIRM_WINDOW) ? state.pending : null;
  if (pending?.type === 'confirm') {
    const answer = parseYesNo(text);
    if (answer === 'yes') return run(pending.command, { ...next, pending: null }, ctx, 1, true);
    if (answer === 'no') return reply('Okay, not doing that.', [], { state: { pending: null } });
  }
  if (pending?.type === 'duration') {
    const seconds = parseDuration(text);
    if (typeof seconds === 'number') return run({ intent: 'timerSet', args: { seconds, label: pending.label || '' }, exact: true }, { ...next, pending: null }, ctx, conf, false);
    if (parseYesNo(text) === 'no') return reply('Okay, no timer.', [], { state: { pending: null } });
    return reply('How long? For example, ten minutes.', [], { state: { pending: { ...pending, at: now } } });
  }
  if (pending?.type === 'which') {
    const label = clean(text).replace(/\b(?:the|timer)\b/g, ' ').trim();
    return run({ intent: 'timerCancel', args: { label, all: /\ball\b/.test(label) }, exact: true }, { ...next, pending: null }, ctx, 1, true);
  }

  // Answers to the question Chef just asked. A real command still wins over an answer.
  const lead = pending && PENDING_LONG.has(pending.type) ? parseVoiceCommand(text) : null;
  const answering = lead && (['unknown', 'observe', 'ask', 'doneness'].includes(lead.intent) || (lead.intent === 'problem' && lead.args.id !== 'fire') || (pending.type === 'unit' && lead.intent !== 'problem'));
  if (pending?.type === 'trouble' && answering) {
    const out = troubleshoot('', { id: pending.id, recipe: ctx.recipe || { ingredients: ctx.ingredients, steps: ctx.steps }, stepText: ctx.steps[ctx.step], evidence: ctx.evidence, answer: text });
    if (out) return reply(out.say, [{ type: 'advice', id: out.id, steps: out.steps, urgent: out.urgent }], { state: { pending: out.pending ? { type: 'trouble', id: out.pending.id, at: now } : null } });
  }
  if (pending?.type === 'unit' && answering) {
    const t = normalize(text);
    const unit = /\b(?:celsius|centigrade|c)\b/.test(t) ? 'C' : /\b(?:fahrenheit|f)\b/.test(t) ? 'F' : '';
    if (!unit) return reply('Celsius or Fahrenheit?', [], { state: { pending: { ...pending, at: now } } });
    return confirmOrRun({ intent: 'temperature', args: { value: pending.value, unit }, exact: true, addressed: true, heard: normalize(text), text: t }, { ...next, pending: null });
  }
  if (pending?.type === 'reading' && answering) {
    const parsed = parseTemperature(digitize(text));
    if (!parsed) return reply('Tell me the number on the thermometer, and Celsius or Fahrenheit.', [], { state: { pending: { ...pending, at: now } } });
    if (!parsed.unit) return reply(`${parsed.value} degrees. Celsius or Fahrenheit?`, [], { state: { pending: { type: 'unit', value: parsed.value, at: now } }, status: 'clarify' });
    return confirmOrRun({ intent: 'temperature', args: parsed, exact: true, addressed: true, heard: normalize(text), text: normalize(text) }, { ...next, pending: null });
  }
  if (pending?.type === 'check' && answering && ctx.criteria) {
    const check = ctx.criteria.checks.find((item) => item.id === pending.id);
    const option = check ? matchOption(text, check) : null;
    if (check && option) {
      const entries = [{ id: check.id, option: option.id }];
      const evidence = mergeEvidence(ctx.evidence, entries, now, ctx.step);
      const out = assessReadiness(ctx.criteria, { ...evidence, elapsedSeconds: ctx.elapsedSeconds, timerFinished: ctx.timerFinished });
      const nextCheck = out.missing[0] && ctx.criteria.checks.find((item) => item.id === out.missing[0].id);
      return reply(verdictLine(out, ctx.criteria), [{ type: 'observe', entries }], { state: { pending: nextCheck ? { type: 'check', id: nextCheck.id, at: now } : out.missing[0]?.id === 'temperature' ? { type: 'reading', at: now } : null }, status: 'ok' });
    }
    if (check) return reply(`${check.question} You can say: ${checkOptions(check)}.`, [], { state: { pending: { ...pending, at: now } }, status: 'clarify' });
  }

  const command = parseVoiceCommand(text);
  if (command.intent === 'temperature' && !command.args.unit) {
    return reply(`${command.args.value} degrees. Celsius or Fahrenheit?`, [], { state: { pending: { type: 'unit', value: command.args.value, at: now } }, status: 'clarify' });
  }
  if (command.intent === 'ambiguousAdd') {
    return reply(`${command.args.phrase.replace(/^\w/, (c) => c.toUpperCase())} of what? Chef does not change the recipe by voice. Ask how much of an ingredient to hear the amount, or say set a timer.`, [], { status: 'clarify' });
  }
  if (command.intent === 'unknown') {
    return command.addressed ? reply('I did not catch a cooking command. Say help to hear what I understand.', [], { status: 'unknown' }) : quiet('unknown');
  }
  function confirmOrRun(cmd, nextState) {
    const changes = STATE_CHANGING.has(cmd.intent);
    if (changes) {
      // A thermometer number said aloud is read back before it counts: a mishead 65 for 165 must not make food look safe.
      const alwaysAsk = cmd.intent === 'finish' || (cmd.intent === 'timerCancel' && cmd.args.all) || (cmd.intent === 'temperature' && conf < 0.995);
      if (conf < 0.5) return reply('Sorry, say that again?', [], { status: 'unclear' });
      if (alwaysAsk || !cmd.exact || conf < 0.75) {
        return reply(describeConfirm(cmd, ctx) + ' Say yes or no.', [], { state: { pending: { type: 'confirm', command: cmd, at: now } }, status: 'confirm' });
      }
    } else if (conf < 0.5 && cmd.intent !== 'unknown') {
      return reply('Sorry, say that again?', [], { status: 'unclear' });
    }
    return run(cmd, nextState, ctx, conf, false);
  }
  return confirmOrRun(command, next);
}

function run(command, next, ctx, conf, confirmed) {
  const now = ctx.now ?? Date.now();
  const reply = (say, effects = [], statePatch = {}, status = 'ok') => ({ state: { ...next, ...statePatch }, say, effects, heard: command.heard || '', status });
  const last = ctx.steps.length - 1;
  const { args } = command;

  switch (command.intent) {
    case 'next': {
      if (ctx.step >= last) return reply('That was the last step. Say finish cooking when you are done.', []);
      const index = ctx.step + 1;
      return reply(stepLine(ctx, index), [{ type: 'goto', step: index }]);
    }
    case 'back': {
      if (ctx.step <= 0) return reply('You are on the first step.', []);
      const index = ctx.step - 1;
      return reply(stepLine(ctx, index), [{ type: 'goto', step: index }]);
    }
    case 'repeat':
      return reply(stepLine(ctx, ctx.step), []);
    case 'peek': {
      if (ctx.step >= last) return reply('This is the last step.', []);
      return reply(`Next is step ${ctx.step + 2}. ${speakable(ctx.steps[ctx.step + 1], 260)} You are still on step ${ctx.step + 1}.`, []);
    }
    case 'where':
      return reply(`You are on step ${ctx.step + 1} of ${ctx.steps.length}.`, []);
    case 'ingredients': {
      const list = ctx.stepIngredients?.length ? ctx.stepIngredients : ctx.ingredients || [];
      if (!list.length) return reply('This recipe does not list ingredients for this step. The full list is on screen.', []);
      const shown = list.slice(0, 8).map(spokenAmount);
      const more = list.length > 8 ? ` And ${list.length - 8} more on screen.` : '';
      return reply(`${ctx.stepIngredients?.length ? 'For this step: ' : 'The recipe uses: '}${shown.join(', ')}.${more}`, []);
    }
    case 'howMuch': {
      const found = matchItem(ctx.ingredients || [], args.item);
      if (!found.length) return reply(`I do not see ${args.item} in this recipe. I will not guess an amount.`, []);
      const wanted = normalize(args.item).replace(/\b(?:the|some|any|of)\b/g, ' ').replace(/\s+/g, ' ').trim();
      const exact = found.filter((item) => normalize(item.name) === wanted || normalize(item.name) === `${wanted}s` || `${normalize(item.name)}s` === wanted);
      if (exact.length) return reply(exact.map(spokenAmount).join('. ') + '.', []);
      if (found.length > 3) return reply(`That matches ${found.length} ingredients. Which one?`, []);
      return reply(`The recipe has no plain ${args.item}. The closest is ${found.map(spokenAmount).join(', and ')}.`, []);
    }
    case 'timerSet': {
      if (args.vague) return reply(args.out ? 'Timers can run from five seconds to six hours. How long?' : 'How long should the timer be? For example, ten minutes.', [], { pending: { type: 'duration', label: args.label || '', at: now } });
      return reply(`Timer set for ${spokenDuration(args.seconds)}${args.label ? `, for ${args.label}` : ''}. It counts down on screen and does not move the recipe forward.`, [{ type: 'timer.add', seconds: args.seconds, label: args.label || '' }]);
    }
    case 'timerStep': {
      if (!args.label && ctx.cue?.minutes) {
        return reply(`Starting the ${ctx.cue.purpose || 'step'} timer for ${spokenDuration(ctx.cue.minutes * 60)}.`, [{ type: 'timer.add', seconds: ctx.cue.minutes * 60, label: ctx.cue.purpose || args.label || '' }]);
      }
      return reply('How long should the timer be?', [], { pending: { type: 'duration', label: args.label || '', at: now } });
    }
    case 'timerCancel': {
      const timers = ctx.timers || [];
      if (!timers.length) return reply('There are no timers running.', []);
      if (args.all) return reply('All timers cancelled.', [{ type: 'timer.cancelAll' }]);
      if (args.label) {
        const hits = timers.filter((timer) => normalize(timer.label).includes(normalize(args.label)));
        if (hits.length === 1) return reply(`${hits[0].label || 'Timer'} cancelled.`, [{ type: 'timer.cancel', id: hits[0].id }]);
        return reply(hits.length ? 'That matches more than one timer. Say the full name.' : `I could not find a timer called ${args.label}.`, []);
      }
      if (timers.length === 1) return reply(`${timers[0].label || 'Timer'} cancelled.`, [{ type: 'timer.cancel', id: timers[0].id }]);
      return reply(`Which timer? ${timers.map((timer) => timer.label || 'Timer').join(', or ')}. Or say all timers.`, [], { pending: { type: 'which', at: now } });
    }
    case 'timerRemaining': {
      const timers = ctx.timers || [];
      if (!timers.length) return reply('There are no timers running.', []);
      const pool = args.label ? timers.filter((timer) => normalize(timer.label).includes(normalize(args.label))) : timers;
      if (!pool.length) return reply(`I could not find a timer called ${args.label}.`, []);
      return reply(pool.map(timerLine).join('. ') + '. A finished timer is a reminder to check the food. It does not tell me it is done.', []);
    }
    case 'pause':
      return reply('Voice guidance paused. Your timers keep running, and nothing on your stove or oven is paused. Say resume when you want me back.', [{ type: 'guidance', paused: true }], { paused: true });
    case 'resume':
      if (!next.paused) return reply('I am already listening. Say next step to move on.', []);
      return reply('Back with you.', [{ type: 'guidance', paused: false }], { paused: false });
    case 'slower': {
      const rate = Math.max(0.6, Math.round((next.rate - 0.15) * 100) / 100);
      return reply('Speaking slower.', [{ type: 'rate', value: rate }], { rate });
    }
    case 'faster': {
      const rate = Math.min(1.5, Math.round((next.rate + 0.15) * 100) / 100);
      return reply('Speaking faster.', [{ type: 'rate', value: rate }], { rate });
    }
    case 'detail':
      return reply(args.value === 'short' ? 'Keeping it short. I still read safety notes.' : 'Giving you the full explanation.', [{ type: 'detail', value: args.value }], { detail: args.value });
    case 'finish':
      return reply('Finishing your cooking session.', [{ type: 'finish' }]);
    case 'substitute': {
      const subs = (ctx.substitutions || []).filter((line) => normalize(line).includes(normalize(args.item).replace(/s$/, '')));
      const named = matchItem(ctx.ingredients || [], args.item);
      if (subs.length) return reply(`${speakable(subs[0], 300)} Check that it suits any diet or allergy you have.`, []);
      if (!named.length) return reply(`${args.item} is not in this recipe. Choose “Open live voice” if you want to ask AI Chef live voice what to use.`, [{ type: 'coach', question: `I do not have ${args.item}. What can I use?` }]);
      return reply(`The recipe does not list a swap for ${args.item}. I will not guess. Choose “Open live voice” if you want to ask AI Chef live voice.`, [{ type: 'coach', question: `I do not have ${args.item} for this recipe. What can I use instead?` }]);
    }
    case 'technique': {
      const stepText = ctx.steps?.[ctx.step] || '';
      const found = args.id ? [TECHNIQUE_BY_ID(args.id)].filter(Boolean) : techniquesInStep(stepText);
      if (!found.length) return reply(args.id ? 'I do not have a written entry for that. Ask AI Chef with live voice.' : 'I do not see a named technique in this step. Ask me about one, for example: how do I simmer?', []);
      const more = !args.id && found.length > 1 ? ` This step also uses ${found.slice(1, 3).map((item) => item.name).join(' and ')}. Say explain ${found[1].name} to hear it.` : '';
      return reply(`${speakable(techniqueSentence(found[0], next.detail), 520)}${more}`, []);
    }
    case 'language':
      return reply('I follow your browser\'s speech language, and my commands are English only. I have only been tested in English. Live voice answers in the language you speak to it.', []);
    case 'pantry': {
      const pantry = ctx.pantry;
      if (!pantry || !pantry.on) return reply('My Kitchen is off or empty, so I cannot tell what you have. Open My Kitchen to add your food. I will not guess.', []);
      const stale = (pantry.stale || []).map(normalize);
      const STAPLE = /^(?:salt|water|oil|vegetable oil|cooking oil)$/i;
      const lines = pantry.lines || [];
      if (!args.item) {
        const staleNote = pantry.stale?.length ? ` These were last updated over two weeks ago, so check them: ${pantry.stale.join(', ')}.` : '';
        if (!lines.length) return reply(speakable(`${pantry.label}${staleNote}`, 420), []);
        // Oil, salt and water are assumptions, and the answer says so instead of calling them missing.
        const have = lines.filter((entry) => entry.state === 'available').map((entry) => entry.name);
        const need = lines.filter((entry) => entry.state === 'missing' && !STAPLE.test(entry.name)).map((entry) => entry.name);
        const unclear = lines.filter((entry) => entry.state !== 'available' && entry.state !== 'missing' && !STAPLE.test(entry.name)).map((entry) => entry.name);
        const assumed = lines.filter((entry) => entry.state !== 'available' && STAPLE.test(entry.name)).map((entry) => entry.name);
        return reply(speakable([
          have.length ? `You have ${have.join(' and ')}.` : 'Nothing in your kitchen matches this recipe yet.',
          need.length ? `Add ${need.join(', ')}.` : 'Nothing else is missing.',
          unclear.length ? `The amount is not clear for ${unclear.join(', ')}.` : '',
          assumed.length ? `I am assuming you already have ${assumed.join(', ')} at home. Check.` : '',
          staleNote.trim(),
        ].filter(Boolean).join(' '), 520), []);
      }
      const wanted = normalize(args.item).replace(/s$/, '');
      const line = (pantry.lines || []).find((entry) => normalize(entry.name).replace(/s$/, '').includes(wanted) || wanted.includes(normalize(entry.name).replace(/s$/, '')));
      if (!line) return reply(`${args.item} is not an ingredient in this recipe, and I cannot tell from here whether it is in your kitchen.`, []);
      const old = stale.some((name) => name.includes(wanted) || wanted.includes(name)) ? ' It was last updated over two weeks ago, so check it is still there.' : '';
      if (line.state === 'available') return reply(`Your kitchen lists enough ${line.name} for this recipe.${old}`, []);
      if (line.state === 'missing' && STAPLE.test(line.name)) return reply(`${line.name} is not saved in My Kitchen. Oil, salt and water are usually at home, so I am assuming you have it. Check.`, []);
      if (line.state === 'missing') return reply(`${line.text}.${old}`.replace('..', '.'), []);
      return reply(`${line.name} is saved, but the amount is not clear. Check how much you have.${old}`, []);
    }
    case 'doneness': {
      // With a checklist for this step, the answer is what evidence is still missing. Without one, the plain safety line.
      const criteria = ctx.criteria;
      const safety = foodSafetyAnswer(command.text || '', ctx.recipe || { ingredients: ctx.ingredients, steps: ctx.steps }, ctx.steps?.[ctx.step] || '');
      if (!criteria || (!criteria.checks.length && !criteria.measured)) return reply(safety?.say ? `${safety.say} ${DONENESS_LINE}` : DONENESS_LINE, []);
      const out = assessReadiness(criteria, { ...(ctx.evidence || {}), elapsedSeconds: ctx.elapsedSeconds, timerFinished: ctx.timerFinished });
      const first = out.missing[0];
      const check = first && criteria.checks.find((item) => item.id === first.id);
      const pendingNext = check ? { type: 'check', id: check.id, at: now } : first?.id === 'temperature' ? { type: 'reading', at: now } : null;
      return reply(verdictLine(out, criteria), [], pendingNext ? { pending: pendingNext } : { pending: null });
    }
    case 'observe': {
      const parsed = readObservation(args.text || command.text || '', ctx.criteria);
      if (parsed.urgent) return run({ intent: 'problem', args: { id: 'fire', text: command.text }, addressed: true, heard: command.heard }, next, ctx, conf, confirmed);
      if (parsed.problem === 'burning') return run({ intent: 'problem', args: { id: 'burning', text: command.text }, addressed: true, heard: command.heard }, next, ctx, conf, confirmed);
      if (!parsed.matches.length) {
        if (!command.addressed) return reply('', [], {}, 'ignored');
        return reply('I could not tie that to a check for this step. Tell me what you see, taste, or measure, or say is it ready.', []);
      }
      const evidence = mergeEvidence(ctx.evidence, parsed.matches, now, ctx.step);
      const out = assessReadiness(ctx.criteria, { ...evidence, elapsedSeconds: ctx.elapsedSeconds, timerFinished: ctx.timerFinished });
      const first = out.missing[0];
      const check = first && ctx.criteria.checks.find((item) => item.id === first.id);
      const pendingNext = check ? { type: 'check', id: check.id, at: now } : first?.id === 'temperature' ? { type: 'reading', at: now } : null;
      return reply(`Noted. ${verdictLine(out, ctx.criteria)}`, [{ type: 'observe', entries: parsed.matches }], { pending: pendingNext });
    }
    case 'temperature': {
      const reading = checkReading(args.value, args.unit);
      if (!reading.ok) return reply(reading.error, []);
      const evidence = { ...(ctx.evidence || {}), temperatures: [...(ctx.evidence?.temperatures || []), { c: reading.c, at: now, step: ctx.step }] };
      const criteria = ctx.criteria;
      const say = criteria && (criteria.checks.length || criteria.measured)
        ? `Recorded ${args.value} degrees ${args.unit === 'C' ? 'Celsius' : 'Fahrenheit'}. ${verdictLine(assessReadiness(criteria, { ...evidence, elapsedSeconds: ctx.elapsedSeconds, timerFinished: ctx.timerFinished }), criteria)}`
        : `Recorded ${args.value} degrees ${args.unit === 'C' ? 'Celsius' : 'Fahrenheit'}. This step has no temperature to compare it with. Go by the written step.`;
      return reply(say, [{ type: 'temperature', c: reading.c, value: args.value, unit: args.unit }], { pending: null });
    }
    case 'mode': {
      const lines = {
        ask: 'Okay, I will only answer when you ask. I will still tell you when a timer ends, and I will speak up at once if something looks dangerous.',
        guided: 'Back to guided. I will read each step when you move and answer your cooking commands.',
        coach: 'Extra coaching is on. I will say what to look for in each step and ask you to check at the right moments. Say guided to go back.',
      };
      return reply(lines[args.value] || '', [{ type: 'mode', value: args.value }], { mode: args.value, pending: null });
    }
    case 'problem': {
      const out = troubleshoot(args.text || command.text || '', { id: args.id, recipe: ctx.recipe || { ingredients: ctx.ingredients, steps: ctx.steps }, stepText: ctx.steps?.[ctx.step] || '', evidence: ctx.evidence });
      if (!out) return reply('', [], {}, 'ignored');
      const effects = [{ type: 'advice', id: out.id, steps: out.steps, urgent: out.urgent }, ...(out.urgent ? [{ type: 'hazard', id: out.id }] : [])];
      return reply(out.say, effects, { pending: out.pending ? { type: 'trouble', id: out.pending.id, at: now } : null }, out.urgent ? 'urgent' : 'ok');
    }
    case 'show':
      return reply('Okay. Tap Show Chef on the screen and choose to take or pick a photo. I only see a photo when you choose to share one. I can describe what is visible. I cannot tell from a picture that the inside is cooked or safe.', [{ type: 'show', subject: args.subject || '' }]);
    case 'ask':
      if (next.mode !== 'ask') return reply('Questions need Ask Chef mode. Switch to it on the screen, or say a cooking command.', []);
      return reply('Open questions are answered by AI Chef live voice. Nothing has switched and your microphone setting is unchanged. Choose “Open live voice” when you want it; it asks before it listens.', [{ type: 'coach', question: args.question }]);
    case 'help':
      return reply(HELP_LINE, []);
    case 'micOff':
      return reply('Microphone off.', [{ type: 'mic.off' }]);
    default:
      return reply('', [], {}, 'ignored');
  }
}

function TECHNIQUE_BY_ID(id) { return findTechnique(id); }
