import assert from 'node:assert/strict';
import { sharedGroceryHandlers } from '../shared-grocery-routes.js';

describe('collaborative grocery lists', () => {
  it('requires sign-in, joins by invitation, preserves concurrent changes and blocks unauthorized users', async () => {
    const docs = new Map();
    const db = { consumeLimit: async () => true, query: async (sql, args) => {
      const [key, who, revision, update] = args;
      if (sql.startsWith('insert')) { docs.set(key, JSON.parse(who)); return { rows: [] }; }
      if (sql.includes("key like")) return { rows: [...docs.values()].filter(doc => doc.members.includes(key)).map(payload => ({ payload: structuredClone(payload) })) };
      const doc = docs.get(key);
      if (!doc) return { rows: [] };
      if (sql.startsWith('select')) return { rows: doc.members.includes(who) ? [{ payload: structuredClone(doc) }] : [] };
      if (sql.includes("'{members}'")) {
        if (!doc.accepting || doc.members.includes(who) || doc.members.length >= 20) return { rows: [] };
        doc.members.push(who);
      } else if (sql.includes("'{accepting}'")) {
        if (doc.owner !== who) return { rows: [] };
        doc.accepting = false;
      } else {
        if (!doc.members.includes(who) || doc.revision !== revision) return { rows: [] };
        Object.assign(doc, JSON.parse(update));
      }
      return { rows: [{ payload: structuredClone(doc) }] };
    }};
    const handlers = sharedGroceryHandlers(() => db, { token: () => 'a'.repeat(48) });
    async function call(method, actor, body = {}, id = '') {
      const result = { code: 200 };
      await handlers[method]({ actor: actor ? { id: actor } : null, body, params: { id } }, {
        set() {}, status(code) { result.code = code; return this; }, json(body) { result.body = body; return this; }
      });
      return result;
    }
    const row = { id: 'tomato', name: 'Tomato', amount: '500 g', done: false };
    assert.equal((await call('create', null, { title: 'Dinner', items: [row] })).code, 401);
    const created = await call('create', 'owner', { title: 'Dinner', items: [row] });
    assert.equal(created.code, 201);
    const { id } = created.body.list;
    assert.equal(created.body.list.members, undefined);
    assert.equal((await call('read', 'guest')).body.lists.length, 0);
    assert.equal((await call('save', 'guest', { revision: 1, items: [] }, id)).code, 404);
    assert.equal((await call('join', 'guest', { code: created.body.inviteCode })).body.list.memberCount, 2);
    assert.equal((await call('save', 'guest', { revision: 1, items: [{ ...row, done: true }] }, id)).body.list.revision, 2);
    assert.equal((await call('save', 'owner', { revision: 1, items: [] }, id)).code, 409);
    assert.equal((await call('read', 'owner')).body.lists[0].items[0].done, true);
    assert.equal((await call('close', 'guest', {}, id)).code, 404);
    assert.equal((await call('close', 'owner', {}, id)).code, 200);
    assert.equal((await call('join', 'stranger', { code: created.body.inviteCode })).code, 404);
    assert.equal((await call('read', 'stranger')).body.lists.length, 0);
  });
});
