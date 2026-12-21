import assert from 'node:assert/strict';
import { parseVoiceCommand, parseDuration, digitize, handleUtterance, initialVoiceState, spokenAmount, spokenDuration, speakable, parseYesNo } from '../../shared/hands-free.js';

const steps = [
  'Heat 2 tbsp oil in a pan over medium heat until it shimmers.',
  'Add the onion and cook 5 minutes until soft and golden.',
  'Stir in the tomato paste and simmer 20 minutes.',
  'Rest 10 minutes, then serve.',
];
const ingredients = [
  { name: 'Palm oil', amount: 2, unit: 'tbsp' },
  { name: 'Onion', amount: 1, unit: '' },
  { name: 'Tomato paste', amount: 0.5, unit: 'cup' },
  { name: 'Salt', amount: 'to taste', unit: '' },
];
function session(over = {}) {
  return { now: 100000, steps, step: 1, ingredients, stepIngredients: [ingredients[1]], timers: [], cue: { minutes: 5, purpose: 'Cook the onion' }, substitutions: [], ...over };
}
function say(text, { state = initialVoiceState(), ctx = session(), confidence = 0.92 } = {}) {
  return handleUtterance(state, { text, confidence }, ctx);
}

describe('hands-free command parsing', () => {
  it('understands the required commands', () => {
    const cases = {
      'next step': 'next', 'Next.': 'next', 'go to the next step': 'next', 'hey chef next step': 'next',
      'go back': 'back', 'previous step': 'back',
      'repeat that': 'repeat', 'say that again': 'repeat', 'what did you say': 'repeat',
      'read the ingredients': 'ingredients', 'what do I need': 'ingredients',
      'how much salt': 'howMuch', 'how much of the tomato paste do I need': 'howMuch',
      'set a timer for ten minutes': 'timerSet', 'cancel the timer': 'timerCancel', 'how much time is left': 'timerRemaining',
      'pause': 'pause', 'resume': 'resume', 'speak slower': 'slower', 'speak faster': 'faster',
      'finish cooking': 'finish', "I don't have onions": 'substitute', 'is the chicken done': 'doneness',
      'what is next': 'peek', 'what step am I on': 'where', 'stop listening': 'micOff', 'help': 'help',
      'how do I fold the dough': 'ask',
    };
    for (const [spoken, intent] of Object.entries(cases)) assert.equal(parseVoiceCommand(spoken).intent, intent, spoken);
  });

  it('ignores talk that merely contains a command word', () => {
    for (const spoken of [
      'we should go to the next room and get the plates', 'the sauce is on the back burner', 'can you pass the salt',
      'my sister said she will repeat the recipe tomorrow', 'turn the radio up', 'pasta', 'um',
    ]) assert.notEqual(['next', 'back', 'repeat'].includes(parseVoiceCommand(spoken).intent), true, spoken);
    assert.equal(parseVoiceCommand('we should go to the next room and get the plates today for dinner please').intent, 'unknown');
  });

  it('treats near misses as inexact so they are confirmed', () => {
    const heard = parseVoiceCommand('nest step');
    assert.equal(heard.intent, 'next');
    assert.equal(heard.exact, false);
  });
});

describe('numbers and durations', () => {
  it('reads spoken numbers and units', () => {
    assert.equal(parseDuration('set a timer for ten minutes'), 600);
    assert.equal(parseDuration('twenty five minutes'), 1500);
    assert.equal(parseDuration('a minute'), 60);
    assert.equal(parseDuration('an hour'), 3600);
    assert.equal(parseDuration('half an hour'), 1800);
    assert.equal(parseDuration('an hour and a half'), 5400);
    assert.equal(parseDuration('two and a half minutes'), 150);
    assert.equal(parseDuration('1 hour 15 minutes'), 4500);
    assert.equal(parseDuration('90 seconds'), 90);
    assert.equal(digitize('one hundred and five minutes'), '105 minutes');
  });

  it('copes with homophones speech recognition writes for numbers', () => {
    assert.equal(parseDuration('set a timer for for minutes'), 240);
    assert.equal(parseDuration('timer for to minutes'), 120);
    assert.equal(parseDuration('timer for 4 minutes'), 240);
  });

  it('does not invent a length from a vague or absurd request', () => {
    assert.deepEqual(parseDuration('a few minutes'), { vague: true });
    assert.equal(parseDuration('set a timer'), null);
    assert.equal(parseDuration('ten hours').out, true);
    assert.equal(parseDuration('2 seconds').out, true);
  });

  it('speaks durations and amounts the way a person would', () => {
    assert.equal(spokenDuration(600), '10 minutes');
    assert.equal(spokenDuration(5400), '1 hour 30 minutes');
    assert.equal(spokenDuration(90), '1 minute 30 seconds');
    assert.equal(spokenAmount(ingredients[0]), '2 tablespoons of palm oil');
    assert.equal(spokenAmount(ingredients[2]), 'a half cup of tomato paste');
    assert.equal(spokenAmount(ingredients[3]), 'to taste salt');
    assert.match(speakable('Bake at 200°C / 392°F for 20 min.'), /200 degrees Celsius, 392 degrees Fahrenheit/);
  });

  it('reads yes and no', () => {
    assert.equal(parseYesNo('yeah'), 'yes');
    assert.equal(parseYesNo('hey chef yes please'), 'yes');
    assert.equal(parseYesNo('nope'), 'no');
    assert.equal(parseYesNo('maybe later'), '');
  });
});

describe('hands-free decisions', () => {
  it('runs a clearly heard next step and reads it', () => {
    const turn = say('next step');
    assert.deepEqual(turn.effects, [{ type: 'goto', step: 2 }]);
    assert.match(turn.say, /Step 3 of 4/);
    assert.match(turn.say, /tomato paste/);
  });

  it('stops at the ends and never wraps or finishes on its own', () => {
    assert.equal(say('next step', { ctx: session({ step: 3 }) }).effects.length, 0);
    assert.match(say('next step', { ctx: session({ step: 3 }) }).say, /finish cooking/);
    assert.match(say('go back', { ctx: session({ step: 0 }) }).say, /first step/);
  });

  it('asks before acting on a low-confidence command', () => {
    const turn = say('next step', { confidence: 0.6 });
    assert.equal(turn.status, 'confirm');
    assert.equal(turn.effects.length, 0);
    assert.match(turn.say, /Go to step 3\? Say yes or no/);
    const yes = handleUtterance(turn.state, { text: 'yes', confidence: 0.9 }, session({ now: 101000 }));
    assert.deepEqual(yes.effects, [{ type: 'goto', step: 2 }]);
  });

  it('asks about a near match and drops the question on no or when it goes stale', () => {
    const turn = say('nest step');
    assert.equal(turn.status, 'confirm');
    const no = handleUtterance(turn.state, { text: 'no', confidence: 0.9 }, session({ now: 101000 }));
    assert.equal(no.effects.length, 0);
    assert.equal(no.state.pending, null);
    const late = handleUtterance(turn.state, { text: 'yes', confidence: 0.9 }, session({ now: 100000 + 20000 }));
    assert.equal(late.effects.length, 0);
  });

  it('does not act on very low confidence and does not treat chatter as a command', () => {
    const unclear = say('next step', { confidence: 0.3 });
    assert.equal(unclear.effects.length, 0);
    assert.match(unclear.say, /say that again/i);
    const chatter = say('I think we need more garlic in the next dish honestly');
    assert.equal(chatter.effects.length, 0);
    assert.equal(chatter.say, '');
  });

  it('answers when addressed but not understood', () => {
    assert.match(say('hey chef banana').say, /did not catch|Opening/);
    assert.equal(say('hey chef banana').effects.length, 0);
  });

  it('ignores the same words heard twice in a moment', () => {
    const first = say('next step');
    const second = handleUtterance(first.state, { text: 'next step', confidence: 0.9 }, session({ now: 100500 }));
    assert.equal(second.status, 'duplicate');
    assert.equal(second.effects.length, 0);
  });

  it('sets a named timer from speech and says it does not move the recipe', () => {
    const turn = say('set a timer for ten minutes for the rice');
    assert.deepEqual(turn.effects, [{ type: 'timer.add', seconds: 600, label: 'rice' }]);
    assert.match(turn.say, /Timer set for 10 minutes, for rice/);
    assert.match(turn.say, /does not move the recipe/);
    assert.equal(say('set a rice timer for 12 minutes').effects[0].label, 'rice');
    assert.equal(say('set a twenty minute timer').effects[0].seconds, 1200);
  });

  it('asks how long when the timer length is missing, then sets it', () => {
    const ask = say('set a timer for the beans');
    assert.equal(ask.effects.length, 0);
    assert.equal(ask.state.pending.type, 'duration');
    const done = handleUtterance(ask.state, { text: 'fifteen minutes', confidence: 0.9 }, session({ now: 101000 }));
    assert.deepEqual(done.effects, [{ type: 'timer.add', seconds: 900, label: 'beans' }]);
  });

  it('uses the step\'s own timing for "start the timer" and asks when the step has none', () => {
    const turn = say('start the timer');
    assert.deepEqual(turn.effects, [{ type: 'timer.add', seconds: 300, label: 'Cook the onion' }]);
    const none = say('start the timer', { ctx: session({ cue: null }) });
    assert.equal(none.state.pending.type, 'duration');
  });

  it('cancels one named timer, asks which when it is unclear, and confirms before cancelling all', () => {
    const timers = [{ id: 'a', label: 'rice', seconds: 300, running: true }, { id: 'b', label: 'beans', seconds: 900, running: true }];
    assert.deepEqual(say('cancel the rice timer', { ctx: session({ timers }) }).effects, [{ type: 'timer.cancel', id: 'a' }]);
    const which = say('cancel the timer', { ctx: session({ timers }) });
    assert.equal(which.effects.length, 0);
    assert.match(which.say, /Which timer/);
    assert.deepEqual(handleUtterance(which.state, { text: 'beans', confidence: 0.9 }, session({ timers, now: 101000 })).effects, [{ type: 'timer.cancel', id: 'b' }]);
    const all = say('cancel all timers', { ctx: session({ timers }) });
    assert.equal(all.status, 'confirm');
    assert.equal(all.effects.length, 0);
    assert.deepEqual(handleUtterance(all.state, { text: 'yes', confidence: 0.9 }, session({ timers, now: 101000 })).effects, [{ type: 'timer.cancelAll' }]);
    assert.match(say('cancel the timer').say, /no timers/);
    assert.match(say('cancel the soup timer', { ctx: session({ timers }) }).say, /could not find/);
  });

  it('reports time left and says a finished timer is a prompt to check, not proof of doneness', () => {
    const timers = [{ id: 'a', label: 'rice', seconds: 120, running: true }, { id: 'b', label: 'beans', seconds: 0, running: false }];
    const turn = say('how much time is left', { ctx: session({ timers }) });
    assert.match(turn.say, /rice: 2 minutes left/);
    assert.match(turn.say, /beans: finished/);
    assert.match(turn.say, /does not tell me it is done/);
  });

  it('reads this step\'s ingredients with amounts and answers how much without guessing', () => {
    assert.match(say('read the ingredients').say, /For this step: 1 onion/);
    assert.match(say('read the ingredients', { ctx: session({ stepIngredients: [] }) }).say, /2 tablespoons of palm oil/);
    assert.match(say('how much tomato paste').say, /a half cup of tomato paste/);
    assert.match(say('how much saffron').say, /will not guess/);
    const cod = [{ name: 'Salt cod', amount: 450, unit: 'g' }, { name: 'Onion', amount: 1, unit: '' }];
    assert.match(say('how much salt', { ctx: session({ ingredients: cod }) }).say, /no plain salt. The closest is 450 grams of salt cod/);
    assert.equal(say('how much salt', { ctx: session({ ingredients: [...cod, { name: 'Salt', amount: 1, unit: 'tsp' }] }) }).say, '1 teaspoon of salt.');
  });

  it('pausing guidance never claims anything else was paused', () => {
    const turn = say('pause');
    assert.equal(turn.state.paused, true);
    assert.match(turn.say, /timers keep running/);
    assert.match(turn.say, /nothing on your stove or oven is paused/);
    assert.equal(say('resume', { state: turn.state }).state.paused, false);
  });

  it('keeps the speaking rate inside sane limits', () => {
    let state = initialVoiceState();
    for (let index = 0; index < 8; index += 1) state = handleUtterance(state, { text: `speak slower ${'now '.repeat(index)}`.trim(), confidence: 0.9 }, session({ now: 100000 + index * 5000 })).state;
    assert.ok(state.rate >= 0.6);
    for (let index = 0; index < 10; index += 1) state = handleUtterance(state, { text: 'speak faster', confidence: 0.9 }, session({ now: 200000 + index * 5000 })).state;
    assert.ok(state.rate <= 1.5);
  });

  it('answers doneness with a thermometer, never from appearance or a timer', () => {
    const turn = say('is the chicken done');
    assert.match(turn.say, /thermometer/);
    assert.match(turn.say, /74 degrees Celsius/);
    assert.doesNotMatch(turn.say, /looks|clear juices|golden/i);
  });

  it('finishing always asks first', () => {
    const turn = say('finish cooking', { confidence: 0.99 });
    assert.equal(turn.status, 'confirm');
    assert.equal(turn.effects.length, 0);
  });

  it('sends questions to the chef only in Ask Chef mode', () => {
    const asked = say('how do I fold the dough', { state: initialVoiceState({ mode: 'ask' }) });
    assert.deepEqual(asked.effects, [{ type: 'coach', question: 'how do i fold the dough' }]);
    const guided = say('how do I fold the dough');
    assert.equal(guided.effects.length, 0);
    assert.match(guided.say, /Ask Chef mode/);
  });

  it('offers live voice for an open question without switching anything or touching the microphone', () => {
    const asked = say('how do I fold the dough', { state: initialVoiceState({ mode: 'ask' }) });
    assert.match(asked.say, /Nothing has switched/);
    assert.match(asked.say, /asks before it listens/);
    assert.deepEqual(asked.effects.map((effect) => effect.type), ['coach']);
    // Only the screen can open live voice; the command layer never turns the microphone off or on for a question.
    assert.ok(!asked.effects.some((effect) => ['mic.off', 'goto', 'finish'].includes(effect.type)));
  });

  it('does not make up a substitute', () => {
    const missing = say("I don't have tomato paste");
    assert.match(missing.say, /will not guess/);
    const listed = say("I don't have palm oil", { ctx: session({ substitutions: ['Palm oil: use peanut oil, plus a little paprika for colour.'] }) });
    assert.match(listed.say, /peanut oil/);
    assert.match(listed.say, /diet or allergy/);
  });

  it('handles repeat, peek, and where without moving', () => {
    assert.match(say('repeat that').say, /Step 2 of 4/);
    const peek = say('what is next');
    assert.equal(peek.effects.length, 0);
    assert.match(peek.say, /Next is step 3/);
    assert.match(peek.say, /still on step 2/);
    assert.equal(say('where am I').say, 'You are on step 2 of 4.');
  });

  it('asks what an ambiguous add means and changes nothing', () => {
    for (const phrase of ['add two', 'add two more', 'put in some', 'chef add a little']) {
      const out = say(phrase);
      assert.equal(out.status, 'clarify', phrase);
      assert.deepEqual(out.effects, [], phrase);
      assert.match(out.say, /of what\?/i, phrase);
    }
    // A command with an object is not ambiguous, and timers are never swallowed.
    assert.notEqual(parseVoiceCommand('add two eggs').intent, 'ambiguousAdd');
    assert.equal(parseVoiceCommand('add two minutes timer').intent === 'ambiguousAdd', false);
  });

  it('explains a technique from written entries, for this step or by name', () => {
    const simmerCtx = session({ steps: ['Heat oil, then sauté the onion 5 minutes.', 'Stir in the tomato paste and simmer 20 minutes.'], step: 1 });
    const here = say('explain this technique', { ctx: simmerCtx });
    assert.match(here.say, /^To simmer:/);
    assert.match(here.say, /just under a boil/);
    const byName = say('how do I fold', { ctx: simmerCtx });
    assert.match(byName.say, /^To fold:/);
    assert.deepEqual(byName.effects, []);
    const meaning = say('what does deglaze mean', { ctx: simmerCtx });
    assert.match(meaning.say, /^To deglaze:/);
    // Doneness for sear and roast points at a thermometer, never at color.
    assert.match(say('explain sear').say, /thermometer/);
    assert.match(say('how do I fry').say, /Never add water to hot oil/);
    // A step with no named technique does not invent one.
    const plain = say('explain this technique', { ctx: session({ steps: ['Serve warm.'], step: 0 }) });
    assert.match(plain.say, /do not see a named technique/);
    // It does not swallow doneness or substitution questions.
    assert.equal(parseVoiceCommand('is my chicken cooked').intent, 'doneness');
    assert.equal(parseVoiceCommand('how much salt').intent, 'howMuch');
  });
  it('answers pantry questions only from a pantry that is on, and names old items', () => {
    const off = say('do I have onions', { ctx: session({ pantry: null }) });
    assert.match(off.say, /My Kitchen is off or empty/);
    const pantry = { on: true, label: 'You have Onion. Add Palm oil.', stale: ['Onion'], lines: [{ name: 'Onion', state: 'available' }, { name: 'Palm oil', state: 'missing', text: 'Palm oil: 2 tbsp more needed' }, { name: 'Tomato paste', state: 'unknown' }] };
    const ctx = session({ pantry });
    assert.match(say('what am I missing', { ctx }).say, /You have Onion\. Add Palm oil\./);
    assert.match(say('what am I missing', { ctx }).say, /last updated over two weeks ago, so check them: Onion/);
    assert.match(say('do I have onions', { ctx }).say, /enough Onion for this recipe\. It was last updated over two weeks ago/);
    assert.match(say('do I have palm oil', { ctx }).say, /Palm oil: 2 tbsp more needed/);
    assert.match(say('do I have tomato paste', { ctx }).say, /amount is not clear/);
    assert.match(say('do I have saffron', { ctx }).say, /not an ingredient in this recipe/);
    assert.deepEqual(say('do I have onions', { ctx }).effects, []);
  });
  it('is honest about language and about what it cannot do', () => {
    for (const phrase of ['change language', 'switch the language to french', 'speak in spanish']) {
      const out = say(phrase);
      assert.match(out.say, /answer in English/, phrase);
      assert.match(out.say, /I answer in English/, phrase);
      assert.deepEqual(out.effects, []);
    }
    assert.equal(parseVoiceCommand('speak slower').intent, 'slower');
    assert.match(say('help').say, /explain this technique/);
  });
  it('keeps answers short on request, and still reads the safety line', () => {
    let state = initialVoiceState();
    const ctx = { steps: ['Simmer the sauce on low heat for 20 minutes.', 'Serve.'], step: 0, ingredients: [], timers: [], now: 1000 };
    let turn = handleUtterance(state, 'keep it short', ctx);
    assert.equal(turn.state.detail, 'short');
    assert.deepEqual(turn.effects, [{ type: 'detail', value: 'short' }]);
    turn = handleUtterance(turn.state, 'repeat', { ...ctx, now: 9000 });
    assert.match(turn.say, /^Step 1\. Simmer/);
    turn = handleUtterance(turn.state, 'how do I boil', { ...ctx, now: 20000 });
    assert.doesNotMatch(turn.say, /Ready when/);
    assert.match(turn.say, /Safety:/);
    turn = handleUtterance(turn.state, 'more detail', { ...ctx, now: 30000 });
    assert.equal(turn.state.detail, 'full');
    turn = handleUtterance(turn.state, 'repeat', { ...ctx, now: 40000 });
    assert.match(turn.say, /^Step 1 of 2\./);
  });
  it('names oil, salt and water as assumptions instead of calling them missing', () => {
    const pantry = { on: true, label: 'You have Rice. Add Tomato, Oil.', lines: [{ name: 'Rice', state: 'available' }, { name: 'Tomato', state: 'missing', text: 'Tomato: 2 more needed' }, { name: 'Oil', state: 'missing', text: 'Oil: 2 tbsp more needed' }] };
    const ctx = session({ pantry });
    const all = say('what am I missing', { ctx }).say;
    assert.match(all, /^You have Rice\. Add Tomato\./);
    assert.doesNotMatch(all, /Add Tomato, Oil/);
    assert.match(all, /I am assuming you already have Oil at home\. Check\./);
    assert.match(say('do I have oil', { ctx }).say, /not saved in My Kitchen\. Oil, salt and water are usually at home, so I am assuming you have it/);
  });
});

