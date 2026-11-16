import assert from 'node:assert/strict';
import { assessReadiness, checkReading, foodSafetyAnswer, parseTemperature, readObservation, readinessCriteria, safetyFor } from '../../shared/readiness.js';
import { detectProblem, splash, troubleshoot } from '../../shared/troubleshoot.js';

const jollof = {
  title: 'Jollof Rice',
  ingredients: [{ name: 'long grain rice', amount: 2, unit: 'cup' }, { name: 'chicken stock', amount: 500, unit: 'ml' }, { name: 'tomato paste', amount: 3, unit: 'tbsp' }, { name: 'onion', amount: 1, unit: '' }],
  steps: ['Rinse the rice until the water runs clear.', 'Fry the onion in oil until soft, then add the tomato paste and fry for 10 minutes.', 'Add the rice and stock, cover, and simmer on low for 25 to 30 minutes until the rice is tender and the liquid is absorbed.'],
};
const chickenStew = {
  title: 'Chicken Stew',
  ingredients: [{ name: 'chicken thighs', amount: 800, unit: 'g' }, { name: 'tomato', amount: 4, unit: '' }, { name: 'water', amount: 2, unit: 'cup' }],
  steps: ['Season the chicken with salt.', 'Simmer the chicken in the sauce for 35 minutes until it is cooked through.'],
};
const at = (n) => 1000 + n;

describe('readiness criteria', () => {
  it('gives the rice step grain, liquid and scorch checks from the recipe step', () => {
    const c = readinessCriteria(jollof, 2);
    assert.equal(c.source, 'derived');
    assert.deepEqual(c.checks.map((item) => item.id), ['grain', 'liquid', 'stick']);
    assert.deepEqual(c.timeRange, { minSeconds: 1500, maxSeconds: 1800 });
    assert.equal(c.measured, null);
  });

  it('gives a preparation step no doneness check and says so', () => {
    const c = readinessCriteria(jollof, 0);
    assert.equal(c.checks.length, 0);
    const out = assessReadiness(c, {});
    assert.equal(out.verdict, 'possibly_ready');
    assert.match(out.reasons[0], /no doneness check/);
  });

  it('requires a thermometer for the chicken step even though the step says "it"', () => {
    const c = readinessCriteria(chickenStew, 1);
    assert.equal(c.measured.minC, 74);
    assert.equal(c.measured.safety, true);
    assert.equal(safetyFor(chickenStew, chickenStew.steps[0]), null, 'seasoning is not a cooking step');
  });

  it('prefers a readiness list the recipe carries itself', () => {
    const own = { ...jollof, readiness: [null, null, { expected: ['Grains separate'], checks: [{ id: 'sep', question: 'Do the grains separate?', options: [{ id: 'yes', label: 'Yes', effect: 'pass' }, { id: 'no', label: 'No', effect: 'fail' }], critical: true }], recovery: ['Cover and wait.'] }] };
    const c = readinessCriteria(own, 2);
    assert.equal(c.source, 'authored');
    assert.equal(c.checks[0].id, 'sep');
  });

  it('does not treat bake in a chicken step as bread', () => {
    const c = readinessCriteria({ title: 'Roast Chicken', ingredients: [{ name: 'whole chicken' }], steps: ['Bake the chicken for 60 minutes until the juices run clear.'] }, 0);
    assert.notEqual(c.profile, 'bread');
    assert.equal(c.measured.id, 'poultry');
  });
});

describe('readiness verdicts', () => {
  const rice = readinessCriteria(jollof, 2);

  it('is insufficient with no evidence', () => {
    const out = assessReadiness(rice, {});
    assert.equal(out.verdict, 'insufficient_evidence');
    assert.match(out.nextQuestion, /Taste a grain/);
  });

  it('is not ready when the cook says the center is firm', () => {
    const out = assessReadiness(rice, { observations: [{ id: 'grain', option: 'firm', source: 'user', at: at(1) }] });
    assert.equal(out.verdict, 'not_ready');
    assert.ok(out.recovery.length);
  });

  it('is ready only when the cook confirms every check', () => {
    const base = [{ id: 'grain', option: 'tender', source: 'user' }, { id: 'liquid', option: 'absorbed', source: 'user' }];
    assert.equal(assessReadiness(rice, { observations: base }).verdict, 'possibly_ready', 'the scorch check is still open');
    const all = assessReadiness(rice, { observations: [...base, { id: 'stick', option: 'no', source: 'user' }], timerFinished: true });
    assert.equal(all.verdict, 'ready');
  });

  it('never goes above possibly ready on a photo alone', () => {
    const photo = [{ id: 'grain', option: 'tender', source: 'image' }, { id: 'liquid', option: 'absorbed', source: 'image' }, { id: 'stick', option: 'no', source: 'image' }];
    const out = assessReadiness(rice, { observations: photo, timerFinished: true });
    assert.equal(out.verdict, 'possibly_ready');
    assert.ok(out.missing.some((item) => item.kind === 'confirm-visual'));
  });

  it('turns to a problem when the cook reports catching or burning', () => {
    const out = assessReadiness(rice, { observations: [{ id: 'stick', option: 'yes', source: 'user' }] });
    assert.equal(out.verdict, 'problem');
  });

  it('notes that the recipe time has not passed and does not call it ready', () => {
    const base = [{ id: 'grain', option: 'tender', source: 'user' }, { id: 'liquid', option: 'absorbed', source: 'user' }, { id: 'stick', option: 'no', source: 'user' }];
    const out = assessReadiness(rice, { observations: base, elapsedSeconds: 300 });
    assert.equal(out.verdict, 'possibly_ready');
    assert.ok(out.reasons.some((line) => /less time/i.test(line)));
  });
});

describe('food safety is a number, not a look', () => {
  const chicken = readinessCriteria(chickenStew, 1);
  const look = [{ id: 'until', option: 'yes', source: 'user' }, { id: 'tender', option: 'tender', source: 'user' }];

  it('does not say chicken is ready from a golden color, a finished timer, or a photo', () => {
    for (const evidence of [
      { observations: look, timerFinished: true, elapsedSeconds: 3000 },
      { observations: [{ id: 'tender', option: 'tender', source: 'image' }], timerFinished: true },
      { timerFinished: true, elapsedSeconds: 5000 },
    ]) {
      const out = assessReadiness(chicken, evidence);
      assert.notEqual(out.verdict, 'ready');
      assert.match(out.missing[0].question, /thermometer/);
      assert.match(out.safetyNote, /74 degrees Celsius, 165 Fahrenheit/);
    }
  });

  it('is not ready under the line and ready at the line', () => {
    const under = assessReadiness(chicken, { observations: look, temperatures: [{ c: 70, at: at(1) }] });
    assert.equal(under.verdict, 'not_ready');
    assert.match(under.reasons.join(' '), /below 74/);
    const met = assessReadiness(chicken, { observations: look, temperatures: [{ c: 75, at: at(2) }] });
    assert.equal(met.verdict, 'ready');
  });

  it('uses the newest reading', () => {
    const out = assessReadiness(chicken, { observations: look, temperatures: [{ c: 80, at: at(1) }, { c: 60, at: at(2) }] });
    assert.equal(out.verdict, 'not_ready');
  });

  it('reads units and refuses impossible numbers', () => {
    assert.deepEqual(parseTemperature('165 F'), { value: 165, unit: 'F' });
    assert.deepEqual(parseTemperature('74 degrees Celsius'), { value: 74, unit: 'C' });
    assert.deepEqual(parseTemperature('about 160'), { value: 160, unit: '' });
    assert.equal(checkReading(160, '').needsUnit, true);
    assert.equal(checkReading(165, 'F').c, 73.9);
    assert.equal(checkReading(900, 'C').ok, false);
    assert.equal(checkReading(-80, 'F').ok, false);
    assert.equal(checkReading(Number.NaN, 'C').ok, false);
    // 165 F is just under 74 C, so it does not meet a 74 C rule after conversion rounding.
    const c = checkReading(165, 'F').c;
    assert.equal(assessReadiness(chicken, { observations: look, temperatures: [{ c, at: 1 }] }).verdict, 'not_ready');
    assert.equal(assessReadiness(chicken, { observations: look, temperatures: [{ c: checkReading(166, 'F').c, at: 1 }] }).verdict, 'ready');
  });

  it('answers a safety question with the number, and refuses to certify an allergen', () => {
    const out = foodSafetyAnswer('is my chicken cooked through, it looks browned', chickenStew, chickenStew.steps[1]);
    assert.equal(out.kind, 'temperature');
    assert.equal(out.requires.minC, 74);
    assert.match(out.say, /color and time do not show it is safe/);
    const allergen = foodSafetyAnswer('is this nut free?', chickenStew, '');
    assert.equal(allergen.kind, 'allergen');
    assert.match(allergen.say, /will not tell you something is allergen-free/);
    assert.equal(foodSafetyAnswer('how long to simmer', chickenStew, ''), null);
  });
});

describe('reading what the cook says', () => {
  const rice = readinessCriteria(jollof, 2);
  it('maps plain words to a check, and flips a negation', () => {
    assert.deepEqual(readObservation('the rice is still hard', rice).matches, [{ id: 'grain', option: 'firm' }]);
    assert.deepEqual(readObservation('the rice is tender', rice).matches, [{ id: 'grain', option: 'tender' }]);
    assert.deepEqual(readObservation('the rice is not tender yet', rice).matches, [{ id: 'grain', option: 'firm' }]);
    assert.deepEqual(readObservation('lots of water left', rice).matches, [{ id: 'liquid', option: 'wet' }]);
    assert.deepEqual(readObservation('looks nice', rice).matches, []);
    assert.deepEqual(readObservation('rice is soupy', rice).matches, [{ id: 'liquid', option: 'wet' }]);
  });
  it('flags a fire and a burning smell', () => {
    assert.equal(readObservation('the pan is on fire', rice).urgent, true);
    assert.equal(readObservation('it smells burnt', rice).problem, 'burning');
    assert.equal(readObservation('looks nice', rice).problem, '');
  });
});

describe('troubleshooting', () => {
  it('puts a fire first, without a joke', () => {
    const out = troubleshoot('my pan is on fire', { recipe: jollof });
    assert.equal(out.urgent, true);
    assert.match(out.say, /Never use water/);
    assert.match(out.say, /call emergency services/);
    assert.doesNotMatch(out.say, /haha|joke|funny/i);
  });

  it('asks before it fixes too much salt, then answers from the stage and the amount', () => {
    const first = troubleshoot('my stew is too salty', { recipe: chickenStew });
    assert.match(first.ask, /still in the pot or already served/);
    assert.deepEqual(first.pending, { id: 'salty' });
    const mild = troubleshoot('', { id: 'salty', recipe: chickenStew, answer: 'still in the pot and only a little' });
    assert.match(mild.say, /unsalted water/);
    assert.match(mild.say, /about 50 milliliters/);
    assert.ok(mild.steps.some((line) => /a tenth of the 480 milliliters/.test(line)));
    assert.match(mild.say, /does not take salt out|it does not remove/i);
    const done = troubleshoot('', { id: 'salty', recipe: chickenStew, answer: 'it is already served' });
    assert.equal(done.cannotFix, true);
    assert.match(done.say, /cannot be taken out/);
  });

  it('works out an amount only from amounts the recipe lists', () => {
    assert.equal(splash(jollof).ml, 50);
    assert.match(splash(jollof).why, /a tenth of the 500 milliliters/);
    const none = splash({ ingredients: [{ name: 'rice' }] });
    assert.equal(none.grounded, false);
    assert.equal(none.text, 'a spoonful at a time');
  });

  it('says plainly when a burnt dish cannot be saved', () => {
    const ask = troubleshoot('it is burning', { recipe: jollof });
    assert.match(ask.ask, /only stuck on the bottom/);
    const bad = troubleshoot('', { id: 'burning', recipe: jollof, answer: 'the whole pot tastes burnt' });
    assert.equal(bad.cannotFix, true);
    assert.match(bad.say, /cannot fix it/);
    const ok = troubleshoot('', { id: 'burning', recipe: jollof, answer: 'only the bottom' });
    assert.match(ok.say, /Do not scrape/);
  });

  it('adds water to hard rice only when the pot is dry', () => {
    const wet = troubleshoot('the rice is still hard', { recipe: jollof, evidence: { observations: [{ id: 'liquid', option: 'wet', at: 1 }] } });
    assert.match(wet.say, /Do not add more water/);
    const dry = troubleshoot('the rice is still hard', { recipe: jollof, evidence: { observations: [{ id: 'liquid', option: 'dry', at: 1 }] } });
    assert.match(dry.say, /about 50 milliliters/);
    const unknown = troubleshoot('the rice is still hard', { recipe: jollof });
    assert.match(unknown.ask, /liquid left/);
    assert.match(troubleshoot('should I add more water?', { recipe: jollof }).ask, /still liquid in the pot/);
  });

  it('uses the starch in the recipe for a watery stew and never suggests raw flour', () => {
    const out = troubleshoot('my stew is watery', { recipe: { ingredients: [{ name: 'potatoes' }, { name: 'beef' }] } });
    assert.match(out.say, /potatoes/);
    assert.doesNotMatch(out.steps.join(' '), /add (?:some )?flour/i);
  });

  it('tells the truth about dry meat and does not call juiciness safety', () => {
    const out = troubleshoot('my chicken came out dry', { recipe: chickenStew });
    assert.equal(detectProblem('my chicken came out dry'), 'dry-meat');
    assert.match(out.say, /not tell you it is safe/);
  });

  it('returns nothing for talk that is not a problem', () => {
    assert.equal(troubleshoot('what is the next step', {}), null);
    assert.equal(detectProblem('set a timer for ten minutes'), '');
  });
});
