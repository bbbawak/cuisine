import assert from 'node:assert/strict';
import { groceryListHandlers } from '../grocery-list-routes.js';

describe('account grocery lists', () => {
  it('persists and reopens approved lists under the authenticated account only', async () => {
    const documents = new Map();
    const handlers = groceryListHandlers(() => ({
      saveDocument: async (key, value) => documents.set(key, structuredClone(value)),
      documentsLike: async prefix => [...documents].filter(([key]) => key.startsWith(prefix)).map(([, value]) => value),
    }));
    const list = {
      id: 'meal-1', title: 'Minestrone for two', recipeId: 'minestrone', recipeRevision: 'r1',
      servings: 2, savedAt: '2026-11-21T20:00:00.000Z',
      items: [{ id: 'carrot', name: 'Carrot', amount: '2 pieces', done: false }],
    };
    const call = async (handler, actor, body = {}) => {
      const result = { code: 200 };
      await handlers[handler]({ actor, body, params: { id: 'meal-1' } }, {
        status(code) { result.code = code; return this; },
        json(value) { result.body = value; },
      });
      return result;
    };
    assert.equal((await call('save', null, { list })).code, 401);
    assert.equal((await call('save', { id: 'person-one' }, { list: { ...list, id: 'other' } })).code, 400);
    assert.deepEqual((await call('save', { id: 'person-one' }, { list })).body, { saved: true, id: list.id });
    assert.deepEqual((await call('read', { id: 'person-two' })).body, { lists: [] });
    assert.deepEqual((await call('read', { id: 'person-one' })).body, { lists: [list] });
    await call('save', { id: 'person-one' }, { list: { ...list, items: [...list.items, { id: 'chicken', name: 'Chicken', amount: '', done: false }] } });
    assert.equal((await call('read', { id: 'person-one' })).body.lists[0].items.length, 2);
  });

  it('withholds success when the database write fails', async () => {
    const handlers = groceryListHandlers(() => ({
      saveDocument: async () => { throw new Error('write failed'); },
    }));
    let result;
    await handlers.save({
      actor: { id: 'person-one' }, params: { id: 'meal-1' },
      body: { list: { id: 'meal-1', title: 'Dinner', savedAt: '2026-11-21T20:00:00Z', items: [] } },
    }, { status(code) { result = code; return this; }, json(body) { assert.equal(body.saved, undefined); } });
    assert.equal(result, 503);
  });
});
