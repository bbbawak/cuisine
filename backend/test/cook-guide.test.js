import assert from 'node:assert/strict';
import { admitChloeAudio } from '../../shared/chloe-voice-gate.js';
import { voiceSessionConfig } from '../voice-realtime.js';
import { advanceCookGuide, guideReplyAgrees, restoreCookGuide } from '../../shared/cook-guide.js';
import { runAgent, makeAgentTools } from '../agent.js';
import { pantryReadiness } from '../../shared/pantry-match.js';

const turns = [
  'Help me make butenu squash soup',
  'No oven',
  'It’s frozen and already cubed',
  'The onion is already soft',
  'What now?',
];

function replay(lines) {
  let previous = null;
  return lines.map((line) => {
    const step = advanceCookGuide(line, previous);
    assert.ok(step, line);
    previous = step.turn;
    return step;
  });
}

describe('Chloe cook-along', () => {
  it('adapts butternut squash soup from speech, constraints, and work already done', () => {
    const [start, oven, frozen, onion, now] = replay(turns);
    assert.equal(start.turn.dish, 'Butternut squash soup');
    assert.match(start.say, /four bowls/i);
    assert.match(start.say, /one medium butternut squash/i);
    assert.match(start.say, /three cups of stock/i);
    assert.match(start.say, /whole or already cubed/i);
    assert.equal(start.turn.cook.step, 'ask_form');
    assert.deepEqual(start.used, []);

    assert.equal(oven.turn.cook.equipment, 'stovetop');
    assert.match(oven.say, /stovetop/i);
    assert.match(oven.say, /whole, or already cubed/i);
    assert.doesNotMatch(oven.say, /peel/i);

    assert.equal(frozen.turn.cook.squashForm, 'frozen_cubed');
    assert.equal(frozen.turn.cook.equipment, 'stovetop');
    assert.match(frozen.say, /saves you the chopping/i);
    assert.match(frozen.say, /translucent/i);
    assert.doesNotMatch(frozen.say, /peel|oven|roast/i);

    assert.equal(onion.turn.cook.onion, 'soft');
    assert.match(onion.say, /add the frozen squash/i);
    assert.match(onion.say, /three cups of stock/i);
    assert.doesNotMatch(onion.say, /peel|soften the diced onion|oven/i);

    assert.match(now.say, /gentle simmer/i);
    assert.match(now.say, /mashes easily/i);
    assert.equal(now.turn.cook.equipment, 'stovetop');
    assert.equal(now.turn.cook.squashForm, 'frozen_cubed');
    assert.doesNotMatch(now.say, /peel|soften the diced onion/i);
  });

  it('opens the recipe only when asked', () => {
    const started = advanceCookGuide('Help me make butternut squash soup', null);
    const opened = advanceCookGuide('Open the recipe', started.turn);
    assert.equal(opened.openHref, '/home/recipe/butternut-squash-soup');
    assert.deepEqual(opened.used, ['open_recipe']);
    assert.equal(opened.turn.cook.dish, 'Butternut squash soup');
  });

  it('rejects a model outline that restarts prep', () => {
    const frozen = replay(turns.slice(0, 3))[2];
    assert.equal(guideReplyAgrees('Peel, cube, soften, simmer, blend.', frozen.turn.cook), false);
    assert.equal(guideReplyAgrees(frozen.say, frozen.turn.cook), true);
  });

  it('keeps the same step when the model is slow or contradicts the cook', async () => {
    const tools = makeAgentTools({
      searchRecipes: async () => { throw new Error('recipe search should not run'); },
      getRecipe: async () => { throw new Error('recipe read should not run'); },
      pantryReadiness,
      findCooks: async () => [],
      pantry: [],
    });
    const slow = { chat: { completions: { create: () => new Promise(() => {}) } } };
    const started = Date.now();
    const first = await runAgent({ openai: slow, model: 'm', message: turns[0], tools, budgetMs: 5000 });
    assert.ok(Date.now() - started < 2000);
    assert.match(first.reply, /whole or already cubed/i);
    assert.deepEqual(first.used, []);
    assert.deepEqual(first.recipes, []);

    let previous = first.chefTurn;
    const bad = {
      chat: {
        completions: {
          create: async () => ({ choices: [{ message: { content: 'Peel the squash, then roast it in the oven.' } }] }),
        },
      },
    };
    for (const line of turns.slice(1)) {
      const result = await runAgent({
        openai: bad,
        model: 'm',
        message: line,
        tools,
        context: { lastTurn: previous },
        budgetMs: 5000,
      });
      previous = result.chefTurn;
      assert.equal(result.chefTurn.cook.equipment, 'stovetop');
      assert.deepEqual(result.used, []);
      assert.deepEqual(result.actions, []);
    }
    assert.equal(previous.cook.squashForm, 'frozen_cubed');
    assert.equal(previous.cook.onion, 'soft');
    assert.match(previous.cook.step, /blend|simmer/);
    const last = await runAgent({
      openai: bad,
      model: 'm',
      message: 'The onion is already soft',
      tools,
      context: { lastTurn: replay(turns.slice(0, 3))[2].turn },
      budgetMs: 5000,
    });
    assert.equal(last.reply, 'Peel the squash, then roast it in the oven.');
    assert.equal(last.chefTurn.cook.onion, 'soft');
    assert.equal(last.chefTurn.cook.equipment, 'stovetop');
    assert.deepEqual(last.used, []);
  });

  it('cooks one bowl when they are tired and it is just them, then teaches and waits', () => {
    const lines = [
      "Chloe, I'm exhausted. Help me make butternut squash soup. It's just me.",
      "It's frozen cubes. And I already softened the onion.",
      "I don't really know what simmer means.",
      'Wait, I need to grab something.',
      "Okay, I'm back. It's gently bubbling.",
      "It's soft, but I don't have a blender.",
    ];
    const steps = replay(lines);
    assert.equal(steps[0].turn.cook.servings, 1);
    assert.match(steps[0].say, /one pot/i);
    assert.match(steps[0].say, /cup and a half/i);
    assert.match(steps[0].say, /whole or already cut up/i);
    assert.doesNotMatch(steps[0].say, /four bowls/i);

    assert.equal(steps[1].turn.cook.squashForm, 'frozen_cubed');
    assert.equal(steps[1].turn.cook.onion, 'soft');
    assert.match(steps[1].say, /already done the prep/i);
    assert.match(steps[1].say, /add the frozen squash and stock/i);
    assert.match(steps[1].say, /gentle simmer/i);
    assert.doesNotMatch(steps[1].say, /peel|three cups|four bowls/i);

    assert.match(steps[2].say, /small bubbles/i);
    assert.equal(steps[2].turn.cook.step, 'simmer');
    assert.doesNotMatch(steps[2].say, /add the frozen squash/i);

    assert.equal(steps[3].turn.cook.paused, true);
    assert.equal(steps[3].turn.cook.step, 'simmer');
    assert.match(steps[3].say, /I'll wait/i);

    assert.equal(steps[4].turn.cook.paused, false);
    assert.match(steps[4].say, /ten minutes/i);
    assert.match(steps[4].say, /mash it against the side/i);
    assert.equal(steps[4].turn.cook.step, 'rest');

    assert.equal(steps[5].turn.cook.blender, 'none');
    assert.match(steps[5].say, /potato masher/i);
    assert.match(steps[5].say, /chunky/i);
    assert.doesNotMatch(steps[5].say, /blend until/i);

    const extra = advanceCookGuide('Actually, make enough for tomorrow too.', steps[5].turn);
    assert.equal(extra.turn.cook.servings, 2);
    assert.equal(extra.turn.cook.step, 'mash');
    assert.equal(extra.turn.cook.blender, 'none');
    assert.match(advanceCookGuide('hey', JSON.parse(JSON.stringify(extra.turn))).say, /potato masher/i);

    const transcript = JSON.parse(JSON.stringify(lines.flatMap((text, index) => [
      { role: 'user', text }, { role: 'assistant', text: steps[index].say },
    ])));
    for (let index = 0; index < lines.length; index += 1) {
      assert.equal(admitChloeAudio(lines[index], { active: true, spoken: steps[index - 1]?.say }), true, lines[index]);
    }
    const restored = restoreCookGuide(null, transcript);
    const resumed = advanceCookGuide('hey', restored);
    assert.equal(resumed.turn.cook.step, 'mash');
    assert.equal(resumed.turn.cook.servings, 1);
    assert.equal(resumed.turn.cook.blender, 'none');
    assert.equal(resumed.turn.cook.squashForm, 'frozen_cubed');
    assert.equal(resumed.turn.cook.onion, 'soft');
    assert.match(resumed.say, /still on butternut squash soup.*potato masher/i);
    const watery = advanceCookGuide('It is too watery.', resumed.turn);
    assert.equal(watery.turn.cook.step, 'mash');
    assert.equal(watery.turn.cook.blender, 'none');
    assert.match(watery.say, /lid off.*coats the back of a spoon/i);
    assert.doesNotMatch(watery.say, /splash of stock/i);

    const config = voiceSessionConfig(null, 0, { mode: 'chloe', cook: restored.cook, context: { gateAudio: true, history: transcript } });
    assert.equal(config.audio.input.turn_detection.create_response, false);
    assert.equal(config.audio.input.turn_detection.interrupt_response, false);
    assert.match(config.instructions, /never replay an opening/i);
    assert.doesNotMatch(config.instructions, /Opening cue/);
  });

  it('explains, repeats, and writes the whole recipe as three different replies', () => {
    const simmer = replay([
      "Chloe, I'm exhausted. Help me make butternut squash soup. It's just me.",
      "It's frozen cubes. And I already softened the onion.",
    ])[1];
    const explained = advanceCookGuide('Explain simmer', simmer.turn);
    const repeated = advanceCookGuide('Say that again', simmer.turn);
    const whole = advanceCookGuide('Give me the whole recipe', simmer.turn);
    assert.match(explained.say, /small bubbles/i);
    assert.match(repeated.say, /add the frozen squash and stock/i);
    assert.match(whole.say, /half a small onion/i);
    assert.notEqual(explained.say, repeated.say);
    assert.notEqual(explained.say, whole.say);
    assert.notEqual(repeated.say, whole.say);
    assert.equal(explained.turn.cook.step, 'simmer');
    assert.equal(repeated.turn.cook.step, 'simmer');
  });

  it('keeps the step when they interrupt to say the onion is already soft', () => {
    const soften = replay(turns.slice(0, 3))[2];
    const cut = advanceCookGuide("Wait, my onion's already soft", soften.turn);
    assert.match(cut.say, /add the frozen squash/i);
    assert.equal(cut.turn.cook.onion, 'soft');
    assert.equal(cut.turn.cook.equipment, 'stovetop');
    assert.doesNotMatch(cut.say, /peel|soften the diced onion/i);
  });

  it('moves one step ahead when they already did the current action', () => {
    const soften = replay(turns.slice(0, 3))[2];
    const next = advanceCookGuide('Wait. I already did that. What comes next?', soften.turn);
    assert.match(next.say, /add the frozen squash/i);
    assert.equal(next.turn.cook.onion, 'soft');
    assert.doesNotMatch(next.say, /I'll wait/i);
  });

  it('answers the other kitchen jobs without a community or recipe tool', async () => {
    const eggs = advanceCookGuide("I'm tired, it's just me, and I have tortillas and eggs.", null);
    assert.match(eggs.say, /one pan/i);
    assert.match(eggs.say, /two eggs/i);
    assert.match(eggs.say, /tortilla/i);

    const dough = advanceCookGuide('My bread dough is sticking to everything.', null);
    assert.match(dough.say, /oil/i);
    assert.match(dough.say, /wet dough/i);

    const rush = advanceCookGuide('I have thirty-nine minutes, no oven, and people are coming over.', null);
    assert.match(rush.say, /thirty-nine minutes/i);
    assert.match(rush.say, /pasta/i);
    assert.match(rush.say, /start the water/i);
    assert.doesNotMatch(rush.say, /roast/i);

    const eru = advanceCookGuide("I've never made Eru. Walk me through it slowly.", null);
    assert.match(eru.say, /waterleaf/i);
    assert.match(eru.say, /washed/i);
    assert.match(eru.say, /not the bitterleaf and peanut stew/i);
    assert.equal(guideReplyAgrees(eru.say, eru.turn.cook), true);
    assert.equal(guideReplyAgrees('Use bitterleaf and add a cup of stock.', eru.turn.cook), false);
    assert.equal(advanceCookGuide('How do I make Eru?', null), null);

    const cabbage = advanceCookGuide('What else can I do with the cabbage before I waste it?', null);
    assert.match(cabbage.say, /saut/i);
    assert.match(cabbage.say, /slaw/i);
    const slaw = advanceCookGuide('The slaw.', cabbage.turn);
    assert.match(slaw.say, /shred the cabbage/i);
    assert.equal(slaw.turn.cook.pick, 'crunchy slaw');

    const house = advanceCookGuide("Tell the household dinner's at five.", null);
    assert.match(house.say, /who should I tell/i);
    assert.match(house.say, /nothing is sent/i);
    assert.deepEqual(house.used, []);

    const tools = makeAgentTools({
      searchRecipes: async () => { throw new Error('recipe search should not run'); },
      getRecipe: async () => { throw new Error('recipe read should not run'); },
      pantryReadiness,
      findCooks: async () => [],
      pantry: [],
    });
    const slow = { chat: { completions: { create: () => new Promise(() => {}) } } };
    const sent = await runAgent({
      openai: slow,
      model: 'm',
      message: "Tell the household dinner's at five.",
      tools,
      budgetMs: 5000,
    });
    assert.match(sent.reply, /nothing is sent/i);
    assert.deepEqual(sent.used, []);
    assert.deepEqual(sent.actions, []);
  });
});
