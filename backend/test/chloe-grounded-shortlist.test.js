import assert from 'node:assert/strict';
import { timedIngredientsAsk, constrainedCards, mentionedCards, shortlistIndex, shortlistSelection } from '../../shared/chloe-grounded-shortlist.js';
import { phase3Ask, phase3Second } from '../../shared/chloe-phase3.js';

describe('Grounded Chloe recipe shortlists', () => {
  const pasta = {id:'pasta',title:'Tomato Pasta',minutes:20,usesFromPantry:['pasta','tomatoes']};
  const salad = {id:'salad',title:'Greek Salad',minutes:15,usesFromPantry:['tomatoes']};
  const slow = {...pasta,id:'slow',minutes:30};
  it('matches all stated ingredients and the exact time limit', () => {
    const ask = timedIngredientsAsk('What can I cook in 20 minutes with pasta and tomatoes?');
    assert.deepEqual(ask,{minutes:20,foods:['pasta','tomatoes']});
    assert.deepEqual(constrainedCards([salad,slow,pasta,pasta],ask),[pasta]);
    assert.equal(timedIngredientsAsk('What can I cook in 20 minutes with pasta and no peanuts?'),null);
  });
  it('never displays unmentioned search cards and follows the spoken ordering', () => {
    const other = {id:'soup',title:'Tomato Soup'};
    assert.deepEqual(mentionedCards('Try Tomato Soup, then Tomato Pasta.',[pasta,salad,other]),[other,pasta]);
    assert.deepEqual(mentionedCards('Try a different pasta dish.',[salad]),[]);
  });
  it('chooses the verified first, second or third option without starting cooking', () => {
    assert.equal(shortlistIndex('Show me the first pasta recipe, please.'),0);
    assert.equal(shortlistIndex('Show me the second one'),1);
    assert.equal(shortlistIndex('Open the third dish'),2);
    assert.equal(shortlistIndex('Set the second timer'),null);
    const prior={options:[pasta,salad]};
    assert.equal(shortlistSelection(prior,0).id,'pasta');
    assert.equal(shortlistSelection(prior,2),null);
    assert.equal(phase3Ask('Show me the first pasta recipe, please.',prior).index,0);
    assert.equal(phase3Second(prior,0).recipeId,'pasta');
    assert.equal(phase3Second(prior,2).recipeId,undefined);
  });
});
