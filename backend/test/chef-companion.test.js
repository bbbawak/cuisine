import assert from 'node:assert/strict';
import { handleUtterance, initialVoiceState, parseVoiceCommand } from '../../shared/hands-free.js';
import { readinessCriteria } from '../../shared/readiness.js';

const recipe = {
  title: 'Chicken Jollof Rice',
  ingredients: [{ name: 'long grain rice', amount: 2, unit: 'cup' }, { name: 'chicken thighs', amount: 600, unit: 'g' }, { name: 'chicken stock', amount: 500, unit: 'ml' }, { name: 'tomato paste', amount: 3, unit: 'tbsp' }],
  steps: ['Season the chicken with salt and thyme.', 'Add the rice and stock, cover, and simmer on low for 25 to 30 minutes until the rice is tender and the liquid is absorbed.', 'Cook the chicken until it is cooked through.'],
};

function session(step = 1, extra = {}) {
  let state = initialVoiceState();
  let t = 1_000_000;
  const log = { effects: [], evidence: { observations: [], temperatures: [] } };
  const ctx = () => ({ now: t, steps: recipe.steps, step, ingredients: recipe.ingredients, stepIngredients: [], recipe, criteria: readinessCriteria(recipe, step), evidence: log.evidence, timers: [], ...extra });
  return {
    log,
    say(text, confidence) {
      t += 4000;
      const turn = handleUtterance(state, confidence === undefined ? text : { text, confidence }, ctx());
      state = turn.state;
      for (const effect of turn.effects) {
        log.effects.push(effect);
        if (effect.type === 'observe') log.evidence.observations.push(...effect.entries.map((entry) => ({ ...entry, source: 'user', at: t })));
        if (effect.type === 'temperature') log.evidence.temperatures.push({ c: effect.c, at: t });
      }
      return turn;
    },
    get state() { return state; },
  };
}

describe('AI Chef cooking companion: voice', () => {
  it('goes quiet on request and says what it will still do', () => {
    const s = session();
    const turn = s.say('Chef, just answer when I ask');
    assert.deepEqual(turn.effects, [{ type: 'mode', value: 'ask' }]);
    assert.equal(s.state.mode, 'ask');
    assert.match(turn.say, /still tell you when a timer ends/);
    assert.match(turn.say, /something looks dangerous/);
    assert.equal(s.say('extra coaching').state.mode, 'coach');
    assert.equal(s.say('guided mode').state.mode, 'guided');
  });

  it('answers a fire first, with no joke, even in a long frightened sentence', () => {
    const s = session();
    const turn = s.say('oh no my pan with the oil is on fire what do i do');
    assert.equal(turn.status, 'urgent');
    assert.match(turn.say, /Never use water/);
    assert.ok(turn.effects.some((effect) => effect.type === 'hazard'));
    assert.ok(turn.effects.some((effect) => effect.type === 'advice' && effect.urgent));
  });

  it('asks one question about a burning smell and then answers from the reply', () => {
    const s = session();
    const first = s.say('it is burning');
    assert.match(first.say, /off the heat/);
    assert.equal(s.state.pending.type, 'trouble');
    const answer = s.say('only the bottom is stuck');
    assert.match(answer.say, /Do not scrape/);
    assert.equal(s.state.pending, null);
  });

  it('says a wholly burnt dish cannot be fixed', () => {
    const s = session();
    s.say('it smells burnt');
    assert.match(s.say('the whole pot tastes burnt').say, /cannot fix it/);
  });

  it('handles hard rice by checking the liquid before it recommends water', () => {
    const s = session();
    assert.match(s.say('the rice is still hard').say, /liquid left/);
    const dry = s.say('it is dry, nothing left');
    assert.match(dry.say, /Add about 50 milliliters/);
    assert.match(dry.say, /Do not stir|hot water/);
  });

  it('asks about the stage and amount before a fix for salt', () => {
    const s = session();
    const first = s.say('my stew is too salty');
    assert.match(first.say, /Is it still in the pot or already served/);
    assert.match(s.say('still in the pot, just a little').say, /unsalted/);
  });

  it('reads a thermometer number back before it counts, and then records the Celsius value', () => {
    const s = session(2);
    const heard = s.say('thermometer says 165 fahrenheit', 0.9);
    assert.equal(heard.status, 'confirm');
    assert.match(heard.say, /I heard 165 degrees Fahrenheit/);
    assert.equal(s.log.evidence.temperatures.length, 0, 'nothing is recorded before the cook says yes');
    const yes = s.say('yes');
    const effect = yes.effects.find((item) => item.type === 'temperature');
    assert.equal(effect.c, 73.9);
    assert.match(yes.say, /Recorded 165 degrees Fahrenheit/);
    assert.match(yes.say, /below 74/, '165 F rounds to 73.9 C, under the 74 C line');
  });

  it('asks for the unit when the cook gives only a number', () => {
    const s = session(2);
    assert.match(s.say('the thermometer reads 80').say, /Celsius or Fahrenheit/);
    const out = s.say('celsius', 1);
    assert.equal(out.effects.find((item) => item.type === 'temperature').c, 80);
  });

  it('refuses a reading that cannot be food', () => {
    const s = session(2);
    const out = s.say('the thermometer says 900 celsius', 1);
    assert.match(out.say, /not a reading I can use/);
    assert.equal(s.log.evidence.temperatures.length, 0);
  });

  it('walks a chicken step to ready only after a real reading', () => {
    const s = session(2);
    const ask = s.say('is it cooked yet');
    assert.match(ask.say, /Not enough evidence yet/);
    assert.match(ask.say, /food thermometer/);
    assert.equal(s.state.pending.type, 'reading');
    s.say('it is cooked through', 1);
    const bad = s.say('78', 1);
    assert.match(bad.say, /Celsius or Fahrenheit/);
    const done = s.say('celsius', 1);
    assert.match(done.say, /Recorded 78 degrees Celsius/);
    assert.doesNotMatch(done.say, /Ready to continue\. Color/);
  });

  it('asks the readiness question for the rice, takes a spoken answer, and keeps asking', () => {
    const s = session(1);
    const ask = s.say('is the rice ready');
    assert.match(ask.say, /Taste a grain/);
    assert.match(ask.say, /tender all the way, or still firm in the center/);
    const unclear = s.say('not firm');
    assert.match(unclear.say, /Taste a grain/, 'a negation is asked again, not guessed');
    const tender = s.say('tender');
    assert.ok(tender.effects.some((item) => item.type === 'observe' && item.entries[0].option === 'tender'));
    assert.match(tender.say, /Possibly ready, confirm it/);
    assert.match(tender.say, /liquid/);
  });

  it('lets a real command win over an open question', () => {
    const s = session(1);
    s.say('is the rice ready');
    const next = s.say('next step', 1);
    assert.ok(next.effects.some((item) => item.type === 'goto'));
  });

  it('opens Show Chef from "look at my rice" without starting a camera', () => {
    const s = session(1);
    const out = s.say('look at my rice');
    assert.deepEqual(out.effects, [{ type: 'show', subject: 'rice' }]);
    assert.match(out.say, /Tap Show Chef/);
    assert.match(out.say, /only see a photo when you choose/);
    assert.doesNotMatch(out.say, /camera is on|started the camera|I am looking/i);
  });

  it('repeats the step for "I did not catch that" and pauses for "wait"', () => {
    const s = session(1);
    assert.match(s.say("I didn't catch that").say, /^Step 2 of 3/);
    assert.deepEqual(s.say('wait').effects, [{ type: 'guidance', paused: true }]);
  });

  it('does not tell the cook to add water without checking the pot', () => {
    const s = session(1);
    assert.match(parseVoiceCommand('Should I add more water?').intent, /problem/);
    assert.match(s.say('Should I add more water?').say, /Not before you check/);
  });

  it('records a spoken observation and does not jump to ready on one clue', () => {
    const s = session(1);
    const out = s.say('the rice is tender');
    assert.ok(out.effects.some((item) => item.type === 'observe'));
    assert.doesNotMatch(out.say, /^Noted\. Ready to continue/);
  });

  it('ignores talk that is not about the food when nobody addressed Chef', () => {
    const s = session(1);
    assert.equal(s.say('it is a nice day today').status, 'ignored');
  });
});
