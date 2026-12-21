import assert from 'assert';
import { coverageDecision } from '../../shared/food-evidence.js';
import { openAIWebSearchEnabled, readOpenAIWebResearch, researchDish } from '../openai-web-research.js';

function reply({ searched = true, text = '', notes = [], status = 'completed' } = {}) {
  return {
    output: [
      searched ? { type: 'web_search_call', status } : { type: 'message', content: [] },
      { type: 'message', content: [{ type: 'output_text', text, annotations: notes.map((note) => ({ type: 'url_citation', url: note.url, title: note.title })) }] },
    ],
  };
}

describe('food evidence', () => {
  it('keeps a stored recipe and does not ask for research', () => {
    const decision = coverageDecision({ query: 'Githeri', dishes: [{ name: 'Githeri', aliases: ['Nyoyo'] }], recipes: [{ id: 'githeri', steps: ['Simmer the maize and beans.'] }] });
    assert.equal(decision.state, 'identified_with_recipe_evidence');
    assert.equal(decision.research, false);
  });

  it('does not treat a different dish as the one that was asked for', () => {
    const decision = coverageDecision({ query: 'Tenue militaire', dishes: [{ name: 'Ndole' }] });
    assert.equal(decision.state, 'not_verified');
    assert.equal(decision.dish, null);
    assert.deepEqual(decision.related, ['Ndole']);
    assert.equal(decision.research, true);
  });

  it('rejects a web reply that did not search', () => {
    const read = readOpenAIWebResearch(reply({ searched: false, text: '{"name":"Ekwang","sameDish":true,"summary":"A dish.","countries":["Cameroon"]}', notes: [{ url: 'https://example.com/ekwang', title: 'Ekwang' }] }), 'Ekwang');
    assert.equal(read.state, 'not_verified');
    assert.equal(read.webSearch, false);
    assert.equal(read.sources.length, 0);
  });

  it('rejects a citation for a different dish', () => {
    const read = readOpenAIWebResearch(reply({ text: '{"name":"Jollof","sameDish":true,"summary":"Rice.","countries":["Nigeria"]}', notes: [{ url: 'https://example.com/jollof', title: 'Jollof rice' }] }), 'Tenue militaire');
    assert.equal(read.state, 'not_verified');
    assert.equal(read.sources.length, 0);
  });

  it('keeps a citation that names the dish and does not store a recipe', () => {
    const read = readOpenAIWebResearch(reply({ text: '{"name":"Ekwang","sameDish":true,"summary":"Grated cocoyam wrapped in leaves.","countries":["Cameroon"],"steps":["Do not keep this."]}', notes: [{ url: 'https://example.com/ekwang', title: 'Ekwang, a Cameroon dish' }] }), 'Ekwang');
    assert.equal(read.state, 'identified_insufficient_recipe_evidence');
    assert.equal(read.sources[0].claims.description, 'Grated cocoyam wrapped in leaves.');
    assert.equal(read.sources[0].claims.steps, undefined);
    assert.equal(read.sources[0].claims.ingredients.length, 0);
  });

  it('checks saved URLs first and uses broad search when the saved citation does not match', async () => {
    const lead = 'https://example.com/indexed-ekwang';
    const other = 'https://example.org/ekwang';
    const makeReply = url => reply({ text: '{"name":"Ekwang","sameDish":true}', notes: [{ url, title: 'Ekwang' }] });
    for (const first of [lead, other]) {
      const calls = [];
      const openai = { responses: { create: async request => {
        calls.push(request.input);
        return makeReply(calls.length === 1 ? first : other);
      } } };
      const found = await researchDish(openai, 'Ekwang', [lead]);
      assert.ok(calls[0].includes(lead));
      assert.equal(calls.length, first === lead ? 1 : 2);
      assert.equal(found.sources[0].url, first);
    }
  });

  it('leaves OpenAI web search off unless it is explicitly enabled', () => {
    const previous = process.env.CUISINE_OPENAI_WEB_SEARCH;
    delete process.env.CUISINE_OPENAI_WEB_SEARCH;
    assert.equal(openAIWebSearchEnabled(), false);
    if (previous === undefined) delete process.env.CUISINE_OPENAI_WEB_SEARCH;
    else process.env.CUISINE_OPENAI_WEB_SEARCH = previous;
  });
});
