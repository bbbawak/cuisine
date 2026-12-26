import assert from 'node:assert/strict';
import {
  admitChloeAudio,
  isChloeBackchannel,
  groceryFollowUp,
  canDispatchRecipeLookup,
  isLikelyTtsEcho,
  mergeVoiceFragments,
  shouldAcceptVoiceTurn,
  shouldBargeInOnSpeech,
  stripTtsEcho,
} from '../../shared/chloe-voice-gate.js';
import { interpretChefChatTurn } from '../../shared/chef-turn.js';
import { categoryIdeasLine } from '../../shared/chef-voice.js';

describe('Chloe voice gate (hands-free listening)', () => {
  it('admits a contextual request to save the measured grocery list', () => {
    assert.equal(admitChloeAudio('Save that to my grocery list', { active: true, hasPendingGrocery: true }), true);
  });

  it('admits a request to switch from the microphone to typing', () => {
    assert.equal(admitChloeAudio('Let me type instead.', { active: true, playbackRecent: true }), true);
  });

  it('admits a Phase 2 correction and a misheard dish name during playback', () => {
    assert.equal(admitChloeAudio('I meant Senegalese, not Italian.', { active: true, playbackRecent: true, spoken: 'Still Nigeria. A different dish is Abacha.' }), true);
    assert.equal(admitChloeAudio('Chebujen.', { active: true, playbackRecent: true }), true);
    assert.equal(admitChloeAudio('Севюджен', { active: true, playbackRecent: true }), true);
    assert.equal(admitChloeAudio('Çeviyücen', { active: true, playbackRecent: true }), true);
    assert.equal(admitChloeAudio('Something else.', { active: true, playbackRecent: true, spoken: 'I’d go with egg fried rice if you want something quick.' }), true);
    assert.equal(admitChloeAudio("I'm see something else.", { active: true, playbackRecent: true, spoken: 'Percy Spencer invented the microwave oven in 1945, while working at Raytheon.' }), true);
    assert.equal(admitChloeAudio('Percy Spencer invented the microwave oven in 1945, while working at Raytheon. Something else.', {
      active: true,
      playbackRecent: true,
      spoken: 'Percy Spencer invented the microwave oven in 1945, while working at Raytheon.',
    }), true);
    assert.equal(admitChloeAudio('Percy Spencer invented the microwave oven in 1945, while working at Raytheon.', {
      active: true,
      playbackRecent: true,
      spoken: 'Percy Spencer invented the microwave oven in 1945, while working at Raytheon.',
    }), false);
    assert.equal(admitChloeAudio('No meat.', { active: true, playbackRecent: true }), true);
    assert.equal(admitChloeAudio('No mead.', { active: true, playbackRecent: true }), true);
    assert.equal(admitChloeAudio('ChatGPT', { active: true, playbackRecent: true, spoken: 'I’d make Abacha for 2. Do you want something quick or something you can prep ahead?' }), false);
    assert.equal(admitChloeAudio('The cook may say these Senegalese dish names: Thieboudienne, Chebujen, Thieboujen, Tiep bou dien.', { active: true, playbackRecent: true }), false);
    assert.equal(admitChloeAudio('A cook may say these Senegal dish names: Thieboudienne, Chebujen, Thieboujen, Tiep bou dienn.', { active: true, playbackRecent: false }), false);
  });

  it('admits a long direct cooking question with restarts and filters nearby conversation', () => {
    const request = 'Can you help me with this soup because, you know, I mean, I already added the broth, and like, I was thinking I should simmer it a bit longer before adding the spinach?';
    assert.equal(admitChloeAudio(request, { active: true }), true);
    assert.equal(admitChloeAudio(request, { active: true, spoken: request, playbackRecent: true }), false);
    assert.equal(admitChloeAudio('Can you tell her about the soup because, you know, I mean, the game was on, and like, I was thinking we would call her after the kids got home from their practice and everyone had settled down for the evening?', { active: true }), false);
  });

  it('does not treat assent or an unexplained weekday as a brunch decision', () => {
    const choice = 'Would you prefer pancakes or an omelette?';
    for (const said of ['OK.', 'Yes.', 'Yeah.', 'Thursday.']) assert.equal(isChloeBackchannel(said, choice), true);
    assert.equal(isChloeBackchannel('Thursday.', 'Which day should I use?'), false);
    assert.equal(isChloeBackchannel('Yes.', 'Should I save this list?', true), false);
    assert.equal(isChloeBackchannel('Yeah.', 'Want me to walk you through it?'), false);
    assert.equal(admitChloeAudio('Ah, yes, I have some rice and spinach.', { active: true, spoken: choice }), true);
  });

  it('accepts natural planning and cooking follow-ups without a wake word', () => {
    const planning = { active: true, spoken: 'The second one is lentil soup. Do you want both meals for four?' };
    for (const turn of ['The second one', 'Just two', 'For two', 'Tuesday and Thursday', 'Actually, Friday instead', 'No onions', 'Yes']) {
      assert.equal(admitChloeAudio(turn, planning), true, turn);
    }
    const cooking = { active: true, spoken: 'Stir until it looks thick and the onions are soft.' };
    assert.equal(admitChloeAudio('It looks thick now', cooking), true);
    assert.equal(admitChloeAudio(cooking.spoken, cooking), false);
    assert.equal(admitChloeAudio('Honey, can you turn down the heat?', cooking), false);
    assert.equal(admitChloeAudio('Did you see the game last night?', cooking), false);
  });

  it('keeps spoken confirmations, serving answers, and corrections in the open conversation', () => {
    const servings = { active: true, spoken: 'How many people are you cooking for?' };
    for (const turn of ['Two', 'Uh, four', 'Yeah, just two']) {
      assert.equal(admitChloeAudio(turn, servings), true, turn);
    }
    const cooking = { active: true, spoken: 'Did you get a chance to mash it?' };
    for (const turn of ['Yeah', 'Yep', 'Well, I did it', 'I’m out of eggs', 'Um, I have a blender', 'Okay, can you walk me through it?']) {
      assert.equal(admitChloeAudio(turn, cooking), true, turn);
    }
    for (const turn of ['Um', 'Yeah, did you see the game last night?', 'Well, honey, can you grab that?', cooking.spoken]) {
      assert.equal(admitChloeAudio(turn, cooking), false, turn);
    }
    assert.equal(admitChloeAudio('Yeah', { active: true, spoken: 'Stir it gently.' }), false);
    assert.equal(admitChloeAudio('Two', cooking), false);
  });

  it('allows a cook to repeat an option after playback without letting speaker bleed through', () => {
    const spoken = 'Open the recipe for Eru.';
    assert.equal(admitChloeAudio(spoken, { active: true, spoken, playbackRecent: true }), false);
    assert.equal(admitChloeAudio(spoken, { active: true, spoken, playbackRecent: false }), true);
    assert.equal(admitChloeAudio('Two', {
      active: true, spoken: 'How many servings?', playbackRecent: false,
    }), true);
  });

  it('accepts short answers to the question Chloe just asked', () => {
    for (const [spoken, answer] of [
      ['How much time do you have?', 'About twenty minutes.'],
      ['Are those fresh or frozen?', 'Frozen.'],
      ['Which night should I put that on?', 'I said Sunday.'],
    ]) {
      assert.equal(admitChloeAudio(answer, { active: true, spoken, playbackRecent: false }), true, answer);
    }
    assert.equal(admitChloeAudio('Frozen.', { active: true, spoken: 'Anything else?' }), false);
    assert.equal(admitChloeAudio('Honey, about twenty minutes.', { active: true, spoken: 'How much time do you have?' }), false);
  });

  it('rejects unfinished and background transcripts — stay silent', () => {
    assert.equal(shouldAcceptVoiceTurn('I mean, because').ok, false);
    assert.equal(shouldAcceptVoiceTurn('I mean, because').hold, true);
    assert.equal(shouldAcceptVoiceTurn('The soup is simmering so', { active: true }).ok, true);
    assert.equal(shouldAcceptVoiceTurn('The soup is simmering so').ok, false);
    assert.equal(shouldAcceptVoiceTurn('Breaking news about Nvidia CEO Jensen Huang may have been compromised').ok, false);
    assert.equal(shouldAcceptVoiceTurn('um').ok, false);
    assert.equal(shouldAcceptVoiceTurn('').ok, false);
    assert.equal(shouldAcceptVoiceTurn('chips and flavors for the whole family this weekend on sale', { active: true, priorMode: 'ideas' }).ok, false);
  });

  it('accepts mic checks, meal advice, and corn cravings', () => {
    assert.equal(shouldAcceptVoiceTurn('Hey Chloe can you hear me').ok, true);
    assert.equal(shouldAcceptVoiceTurn('What do you think I can eat').ok, true);
    assert.equal(shouldAcceptVoiceTurn('I want to eat corn Chef').ok, true);
  });

  it('only dispatches recipe lookup with clear retrieval intent', () => {
    assert.equal(canDispatchRecipeLookup('Open a recipe for Mexican street corn', {
      kind: 'recipe', dish: 'Mexican street corn', original: 'Open a recipe for Mexican street corn',
    }), true);
    assert.equal(canDispatchRecipeLookup('How do I make Eru?', {
      kind: 'recipe', dish: 'Eru', original: 'How do I make Eru?',
    }), true);
    assert.equal(canDispatchRecipeLookup('When did you learn that Nvidia CEO Jensen Huang may have been compromised', {
      kind: 'recipe', dish: 'When did you learn that Nvidia CEO Jensen Huang may have been compromised',
    }), false);
    assert.equal(canDispatchRecipeLookup('chips and flavors for the whole family this weekend on sale', {
      kind: 'recipe', dish: 'chips and flavors',
    }), false);
  });

  it('routes Nvidia / hear / eat / corn / street corn correctly end to end', () => {
    assert.equal(interpretChefChatTurn('When did you learn that Nvidia CEO Jensen Huang may have been compromised').kind, 'chat');
    assert.notEqual(interpretChefChatTurn('When did you learn that Nvidia CEO Jensen Huang may have been compromised').kind, 'recipe');
    assert.equal(interpretChefChatTurn('What do you think I can eat').mode, 'ideas');
    const corn = interpretChefChatTurn('I want to eat corn Chef');
    assert.notEqual(corn.kind, 'recipe');
    assert.ok(corn.kind === 'decide' || corn.kind === 'chat');
    const open = interpretChefChatTurn('Open a recipe for Mexican street corn');
    assert.equal(open.kind, 'recipe');
    assert.match(String(open.dish || ''), /mexican street corn/i);
    assert.doesNotMatch(String(open.dish || ''), /^open/i);
    const ideas = interpretChefChatTurn('What can I eat');
    const second = interpretChefChatTurn('Show me the second one', { previous: ideas });
    assert.equal(second.kind, 'recipe');
    assert.match(String(second.dish || ''), /lentil/i);
  });

  it('merges short speech fragments', () => {
    assert.equal(mergeVoiceFragments('I want to eat', 'corn Chef'), 'I want to eat corn Chef');
  });

  it('cuts in on real speech, not TTS echo or filler', () => {
    const spoken = 'Yep, I can hear you. What do you want to cook?';
    const session = { priorMode: 'ideas', ideas: ['Egg Fried Rice', 'Red Lentil Soup', 'Black Bean Quesadillas'] };
    assert.equal(isLikelyTtsEcho('Yep I can hear you', spoken), true);
    assert.equal(shouldBargeInOnSpeech('Yep I can hear you', spoken, session), false);
    assert.equal(shouldBargeInOnSpeech('um', spoken, session), false);
    assert.equal(shouldBargeInOnSpeech('wait', spoken, session), true);
    assert.equal(shouldBargeInOnSpeech('Hey Chloe', spoken, session), true);
    assert.equal(shouldBargeInOnSpeech('What can I eat instead', spoken, session), true);
    assert.equal(shouldBargeInOnSpeech('corn', spoken, session), true);
    assert.equal(shouldBargeInOnSpeech('the second one', spoken, session), true);
  });

  it('stays silent on side conversation; answers related cut-ins', () => {
    const session = { priorMode: 'ideas', spoken: 'Egg fried rice, red lentil soup, or black bean quesadillas.', ideas: ['Egg Fried Rice', 'Red Lentil Soup', 'Black Bean Quesadillas'] };
    assert.equal(shouldAcceptVoiceTurn('Did you see the game last night', session).ok, false);
    assert.equal(shouldAcceptVoiceTurn('Tell mom I will pick up the kids', session).ok, false);
    assert.equal(shouldBargeInOnSpeech('Did you see the game last night', session.spoken, session), false);
    assert.equal(shouldAcceptVoiceTurn('Show me the second one', session).ok, true);
    assert.equal(shouldAcceptVoiceTurn('Something with lentil', session).ok, true);
    assert.equal(shouldAcceptVoiceTurn('Hey Chloe what about corn', session).ok, true);
    assert.equal(shouldBargeInOnSpeech('hey mom are you ready', session.spoken, session), false);
  });

  it('strips Chloe TTS bleed so her words never become a You turn', () => {
    const prompt = 'Tell me a dish you want to cook, or say what is in your fridge.';
    assert.equal(stripTtsEcho(prompt, prompt), '');
    assert.match(stripTtsEcho(`${prompt} I want to eat some Italian soup`, prompt), /italian soup/i);
    assert.doesNotMatch(stripTtsEcho(`${prompt} I want to eat some Italian soup`, prompt), /tell me a dish/i);
    const community = 'Community actions need a signed-in account. I won’t invent friends or pretend a message was sent.';
    assert.equal(stripTtsEcho(community, community), '');
    assert.match(
      stripTtsEcho(`${community} I want an Italian soup`, community),
      /i want an italian soup/i,
    );
    assert.match(stripTtsEcho("Hi I'm Chloe How you doing", "Hi, I'm Chloe. Ask me what to cook."), /how you doing/i);
  });

  it('routes clean Italian soup asks to pasta e fagioli without account', () => {
    const turn = interpretChefChatTurn('I want an Italian soup');
    assert.equal(turn.kind, 'recommend_category');
    assert.equal(turn.mode, 'category');
    assert.match(String(turn.pick || ''), /pasta e fagioli/i);
    assert.ok((turn.ideas || []).some((name) => /minestrone/i.test(name)));
    const line = categoryIdeasLine({
      category: turn.categoryLabel || turn.category,
      countryName: turn.constraints?.countryName || 'Italian',
      pick: turn.pick,
      ideas: turn.ideas,
    });
    assert.match(line, /pasta e fagioli/i);
    assert.match(line, /minestrone/i);
    assert.notEqual(interpretChefChatTurn('Tell me a dish you want to cook').kind, 'account');
    const second = interpretChefChatTurn('Open the second one', { previous: turn });
    assert.equal(second.kind, 'recipe');
    assert.match(String(second.dish || ''), /minestrone/i);
  });

  it('accepts short planning and shopping follow-ups without a wake word', () => {
    const context = { active: true, spoken: 'How many servings, and where would you like to shop?' };
    for (const turn of ['For eight', 'DoorDash', 'Instacart', 'Save the missing items', 'A little smaller']) {
      assert.equal(admitChloeAudio(turn, context), true, turn);
    }
    assert.equal(admitChloeAudio('Honey can you open DoorDash', context), false);
  });

  it('admits a short greeting with speech-to-text punctuation without treating it as a dish', () => {
    for (const greeting of ['hey', 'Hey…', 'Hey, Chloe', 'Hi!']) {
      assert.equal(admitChloeAudio(greeting, { active: true, spoken: 'You can mash the squash in the pot.' }), true, greeting);
      assert.equal(canDispatchRecipeLookup(greeting, { kind: 'recipe', dish: 'hey' }), false);
    }
    assert.equal(admitChloeAudio('Hey mom', { active: true }), false);
  });

  it('recognizes grocery approval and serving corrections without interpreting them as dish names', () => {
    assert.deepEqual(groceryFollowUp('Add what I’m missing'), { kind: 'save' });
    // The former Actions label is now typed or spoken; it must not be read as a dish name.
    assert.deepEqual(groceryFollowUp('Save missing ingredients'), { kind: 'save' });
    assert.deepEqual(groceryFollowUp('Save the missing ingredients'), { kind: 'save' });
    assert.deepEqual(groceryFollowUp('Actually, make it for six.'), { kind: 'servings', servings: 6 });
    assert.deepEqual(groceryFollowUp('Change it to 12 servings'), { kind: 'servings', servings: 12 });
    assert.deepEqual(groceryFollowUp('I already have onions'), { kind: 'exclude', ingredient: 'onions' });
    assert.equal(groceryFollowUp('Do not add the missing ingredients'), null);
    assert.equal(groceryFollowUp('Can you hear me?'), null);
    assert.equal(groceryFollowUp('Make it for 25'), null);
    const readiness = interpretChefChatTurn('Do you think I have everything to cook that soup?');
    assert.notEqual(readiness.kind, 'recipe');
    assert.equal(canDispatchRecipeLookup('Can you hear me?', { kind: 'recipe', dish: 'Can you hear me' }), false);
  });

  it('keeps a cook interrupt and a bare wait while Chloe is open', () => {
    const session = { active: true, priorMode: 'speak' };
    assert.equal(shouldAcceptVoiceTurn('Wait', session).ok, true);
    assert.equal(shouldAcceptVoiceTurn('Okay', session).ok, true);
    assert.equal(shouldAcceptVoiceTurn("Wait, my onion's already soft", session).ok, true);
    const spoken = 'Soften the diced onion in a little oil over medium heat until it turns translucent.';
    assert.match(stripTtsEcho(`${spoken} Wait, my onion's already soft`, spoken), /onion/i);
    assert.equal(shouldAcceptVoiceTurn('Wait').ok, false);
  });
});
