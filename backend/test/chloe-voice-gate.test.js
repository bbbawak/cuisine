import assert from 'node:assert/strict';
import {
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
  it('rejects unfinished and background transcripts — stay silent', () => {
    assert.equal(shouldAcceptVoiceTurn('I mean, because').ok, false);
    assert.equal(shouldAcceptVoiceTurn('I mean, because').hold, true);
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
