import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { createServer as createHttpServer } from 'node:http';
import { deduct, mergeDrafts } from '../../src/lib/pantry.js';
import { fileURLToPath } from 'node:url';
import { cleanSession, createCookSessions, SESSION_LIMITS } from '../cook-sessions.js';
import { openDatabase } from '../database.js';

describe('cook sessions: what is kept', () => {
  const now = Date.parse('2026-11-15T12:00:00Z');
  it('keeps the AI Chef evidence as coded answers and drops free text, photos, and impossible readings', () => {
    const out = cleanSession({
      recipeId: 'jollof', mode: 'coach', guidancePaused: true,
      observations: [{ id: 'grain', option: 'firm', step: 2, at: 5, source: 'image' }, { id: "x';--", option: 'firm' }, { id: 'liquid', option: 'a'.repeat(80) }, { id: 'stick', option: 'no', step: 2, at: 6, text: 'my secret words', photo: 'AAAA' }],
      temperatures: [{ c: 74.26, step: 3, at: 9 }, { c: 900 }, { c: 'hot' }, { c: -90 }],
      substitutions: ['butter -> oil', { from: 'stock', to: 'water' }, 7],
      adjustments: ['x'.repeat(400)],
      warnings: [{ id: 'grease-fire', step: 1, at: 3 }, { id: 'bad id!', step: 1 }],
      history: [{ type: 'observe', step: 2, at: 5 }, { type: 'transcript', step: 1 }],
      transcript: 'free text', photo: 'data:image/png;base64,AAA',
    }, { now });
    assert.equal(out.ok, true);
    const { session } = out;
    assert.equal(session.mode, 'coach');
    assert.equal(session.guidancePaused, true);
    assert.deepEqual(session.observations.map((o) => `${o.id}=${o.option}:${o.source}`), ['grain=firm:image', 'stick=no:user']);
    assert.deepEqual(session.temperatures, [{ c: 74.3, step: 3, at: 9 }]);
    assert.deepEqual(session.substitutions, ['butter -> oil', 'stock -> water']);
    assert.equal(session.adjustments[0].length, 120);
    assert.deepEqual(session.warnings, [{ id: 'grease-fire', step: 1, at: 3 }]);
    assert.deepEqual(session.history, [{ type: 'observe', step: 2, at: 5 }]);
    assert.doesNotMatch(JSON.stringify(session), /secret words|AAAA|free text|photo|transcript/);
  });

  it('falls back to guided for an unknown mode and caps how much evidence one session holds', () => {
    assert.equal(cleanSession({ recipeId: 'a', mode: 'chatty' }, { now }).session.mode, 'guided');
    const many = cleanSession({ recipeId: 'a', observations: Array.from({ length: 200 }, (_, i) => ({ id: 'grain', option: 'firm', at: i + 1 })), temperatures: Array.from({ length: 50 }, () => ({ c: 70 })), history: Array.from({ length: 300 }, () => ({ type: 'next' })) }, { now }).session;
    assert.equal(many.observations.length, SESSION_LIMITS.observations);
    assert.equal(many.temperatures.length, SESSION_LIMITS.temperatures);
    assert.equal(many.history.length, SESSION_LIMITS.history);
  });

  it('keeps only the listed fields and drops everything else', () => {
    const out = cleanSession({ recipeId: 'jollof', title: 'Jollof', step: 3, completedSteps: [0, 1, 1, 2, 'x', -4, 999], servings: 6, prepared: ['Rice', 'Rice', ''], timers: [{ id: 't1', label: 'rice', endsAt: now + 60000, running: true, secret: 'x' }, { label: 'no id' }], preferences: { units: 'metric', detail: 'short', evil: 1 },
      pantry: [{ name: 'Rice' }], audio: 'AAAA', transcript: 'hello', life: { allergies: ['peanut'] }, photo: 'data:image/png;base64,AAA' }, { now });
    assert.equal(out.ok, true);
    const text = JSON.stringify(out.session);
    assert.doesNotMatch(text, /pantry|audio|transcript|allerg|photo|secret|evil/);
    assert.deepEqual(out.session.completedSteps, [0, 1, 2]);
    assert.deepEqual(out.session.prepared, ['Rice']);
    assert.equal(out.session.timers.length, 1);
    assert.equal(out.session.step, 3);
    assert.deepEqual(out.session.preferences, { units: 'metric', detail: 'short' });
    assert.equal(out.session.updatedAt, now);
  });
  it('refuses a bad id, a non-object and a mismatched recipe, and shrinks oversized lists', () => {
    assert.equal(cleanSession({ recipeId: "a'; drop table x;--" }).ok, false);
    assert.equal(cleanSession(null).ok, false);
    assert.equal(cleanSession([1]).ok, false);
    assert.equal(cleanSession({ recipeId: 'a' }, { recipeId: 'b' }).ok, false);
    const big = cleanSession({ recipeId: 'a', prepared: Array.from({ length: 500 }, (_, i) => 'x'.repeat(50) + i), title: 'y'.repeat(5000) });
    if (big.ok) assert.ok(big.session.prepared.length <= SESSION_LIMITS.prepared && big.session.title.length <= 120);
    else assert.match(big.error, /too large/);
  });
});

describe('cook sessions: the table', function () {
  this.timeout(60000);
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'cuisine-cook-sessions-'));
  let database;
  let store;
  let clock = Date.parse('2026-11-15T12:00:00Z');
  before(async () => {
    process.env.DATA_DIR = directory;
    database = await openDatabase({ directory, importDirectory: directory });
    store = createCookSessions(database, { now: () => clock });
  });
  after(async () => { await database?.close(); fs.rmSync(directory, { recursive: true, force: true }); });

  it('creates once, then updates only from the version the device last saw', async () => {
    const first = await store.put('acct-a', 'jollof', { recipeId: 'jollof', step: 1 }, 0);
    assert.equal(first.status, 200);
    assert.equal(first.session.version, 1);
    const second = await store.put('acct-a', 'jollof', { recipeId: 'jollof', step: 2 }, 1);
    assert.equal(second.session.version, 2);
    assert.equal(second.session.sessionId, first.session.sessionId, 'the same session continues');
    assert.equal(second.session.startedAt, first.session.startedAt);
    const stale = await store.put('acct-a', 'jollof', { recipeId: 'jollof', step: 0 }, 1);
    assert.equal(stale.status, 409);
    assert.equal(stale.current.step, 2, 'the newer cook is returned and nothing is overwritten');
    const again = await store.put('acct-a', 'jollof', { recipeId: 'jollof', step: 0 }, 0);
    assert.equal(again.status, 409, 'a second device cannot start a second session for the same dish');
    assert.equal((await store.get('acct-a', 'jollof')).step, 2);
    assert.equal((await store.put('acct-a', 'jollof', { recipeId: 'jollof' }, 'x')).status, 400);
  });
  it("keeps one cook's sessions from another cook", async () => {
    await store.put('acct-b', 'soup', { recipeId: 'soup', step: 4 }, 0);
    assert.equal(await store.get('acct-a', 'soup'), null);
    assert.deepEqual((await store.list('acct-a')).map((row) => row.recipeId), ['jollof']);
    assert.equal((await store.remove('acct-a', 'soup')).removed, false);
    assert.equal((await store.get('acct-b', 'soup')).step, 4);
  });
  it('lets simultaneous first saves produce exactly one session', async () => {
    const results = await Promise.all([1, 2, 3].map((step) => store.put('acct-c', 'race', { recipeId: 'race', step }, 0)));
    assert.equal(results.filter((row) => row.status === 200).length, 1);
    assert.equal(results.filter((row) => row.status === 409).length, 2);
  });
  it('keeps at most ten per cook, dropping the one nobody has touched longest', async () => {
    for (let i = 0; i < SESSION_LIMITS.perAccount + 2; i += 1) { clock += 1000; await store.put('acct-d', `dish-${i}`, { recipeId: `dish-${i}` }, 0); }
    const kept = (await store.list('acct-d')).map((row) => row.recipeId);
    assert.equal(kept.length, SESSION_LIMITS.perAccount);
    assert.ok(!kept.includes('dish-0') && !kept.includes('dish-1'));
    assert.ok(kept.includes('dish-11'));
  });
  it('purges what nobody touched for thirty days, and removes on request', async () => {
    clock += 31 * 86400000;
    assert.deepEqual(await store.list('acct-d'), []);
    assert.equal(await store.get('acct-a', 'jollof'), null);
    await store.put('acct-e', 'tea', { recipeId: 'tea' }, 0);
    assert.equal((await store.remove('acct-e', 'tea')).removed, true);
    assert.equal(await store.get('acct-e', 'tea'), null);
  });
});

describe('cook sessions over HTTP', function () {
  this.timeout(120000);
  let server;
  let directory;
  let base;
  const call = async (method, route, token, body) => {
    const response = await fetch(base + route, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { status: response.status, body: await response.json().catch(() => ({})) };
  };
  const signUp = async (tag) => {
    const out = await call('POST', '/api/accounts/register', null, { name: `Cook ${tag}`, username: `cook${tag}${Date.now().toString(36)}`, password: 'kitchen-test-123' });
    assert.equal(out.status < 300, true, JSON.stringify(out.body));
    return out.body.token || out.body.sessionToken || out.body.session?.token;
  };
  let pantryProvider;
  let photoPrompt;
  before(async () => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'cuisine-cook-sessions-http-'));
    const socket = createServer().listen(0, '127.0.0.1');
    await once(socket, 'listening');
    const port = socket.address().port;
    await new Promise((resolve) => socket.close(resolve));
    base = `http://127.0.0.1:${port}`;
    pantryProvider = createHttpServer(async (req, res) => {
      let body = '';
      for await (const chunk of req) body += chunk;
      const content = JSON.parse(body).messages[0].content;
      if (content[0].text.includes('Act as a technique coach')) {
        photoPrompt = content[0].text;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ reply: 'The larger onion pieces could use another pass.', safety: 'uncertain' }) } }] }));
        return;
      }
      const isReceipt = /receipt/i.test(content[0].text);
      const items = isReceipt
        ? [{ name: 'Frozen chicken thighs', quantity: '1/2', unit: 'lb' }, { name: 'Milk' }, { name: 'Sales tax' }, { name: 'Paper towels' }]
        : [{ name: 'Spinach' }, { name: 'Tomatoes' }];
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ items }) } }] }));
    }).listen(0, '127.0.0.1');
    await once(pantryProvider, 'listening');
    server = spawn(process.execPath, ['index.js'], { cwd: fileURLToPath(new URL('..', import.meta.url)), env: { ...process.env, NODE_ENV: 'test', PORT: String(port), HOST: '127.0.0.1', DATA_DIR: directory, CUISINE_DB_DIR: path.join(directory, 'db'), DATABASE_URL: '', CUISINE_DATABASE: '1', CUISINE_STARTUP_SYNC: 'skip', INSTACART_API_KEY: '', OPENAI_API_KEY: 'fixture-key', OPENAI_BASE_URL: `http://127.0.0.1:${pantryProvider.address().port}/v1` }, stdio: ['ignore', 'pipe', 'pipe'] });
    let log = '';
    server.stdout.on('data', (chunk) => { log += chunk; });
    server.stderr.on('data', (chunk) => { log += chunk; });
    for (let attempt = 0; attempt < 900; attempt += 1) {
      if (server.exitCode !== null) throw new Error(log);
      try { if ((await fetch(base + '/api/system/health')).ok) return; } catch { /* still starting */ }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error('Cook session test server did not start.\n' + log.slice(-800));
  });
  after(async () => {
    if (server && server.exitCode === null && server.signalCode === null) { const closed = once(server, 'exit'); server.kill(); await closed; }
    if (pantryProvider) await new Promise(resolve => pantryProvider.close(resolve));
    fs.rmSync(directory, { recursive: true, force: true });
  });

  it('lets guests reach pantry photo validation without a sign-in gate', async () => {
    const response = await call('POST', '/api/pantry/read', null, { kind: 'receipt', image: '' });
    assert.equal(response.status, 400, JSON.stringify(response.body));
    assert.match(response.body.error, /photo/i);
  });

  it('lets a guest review scans and deduct only the confirmed amount used', async () => {
    const image = 'data:image/jpeg;base64,' + fs.readFileSync(new URL('../../web/photos/hol-honey-cornbread.jpg', import.meta.url)).toString('base64');
    const receipt = await call('POST', '/api/pantry/read', null, { kind: 'receipt', image });
    assert.equal(receipt.status, 200, JSON.stringify(receipt.body));
    assert.deepEqual(receipt.body.items.map(item => [item.name, item.quantity, item.location]), [
      ['Frozen chicken thighs', '0.5', 'freezer'], ['Milk', '', 'fridge'],
    ]);
    const photo = await call('POST', '/api/pantry/read', null, { kind: 'food', image });
    assert.equal(photo.status, 200, JSON.stringify(photo.body));
    assert.deepEqual(photo.body.items.map(item => item.name), ['Spinach', 'Tomatoes']);
    const stock = mergeDrafts([], [...receipt.body.items, ...photo.body.items]).items;
    const used = deduct(stock, [{ name: 'Frozen chicken thighs', quantity: '4', unit: 'oz' }]).items;
    assert.equal(used.find(item => item.name.toLowerCase() === 'frozen chicken thighs')?.amount, '0.25');
    assert.equal(used.find(item => item.name === 'Milk').amount, '');
  });

  it('requires adult confirmation and consent before processing a Chloe photo', async () => {
    for (const body of [{ adultConfirmed: true }, { consent: true }, { adultConfirmed: 'true', consent: true }]) {
      const response = await call('POST', '/api/chloe/look', null, body);
      assert.equal(response.status, 400);
      assert.match(response.body.error, /18 or older/);
    }
  });

  it('lets a guest request a still-photo check with their current cooking context', async () => {
    const cookingContext = JSON.stringify({ currentStep: 'Dice the onion evenly' });
    const response = await call('POST', '/api/chloe/look', null, {
      image: 'data:image/jpeg;base64,AAAA', ask: 'Are these pieces too big?', cookingContext, adultConfirmed: true, consent: true,
    });
    assert.equal(response.status, 200, JSON.stringify(response.body));
    assert.equal(response.body.mode, 'still-photo');
    assert.match(photoPrompt, /Dice the onion evenly/);
    assert.match(photoPrompt, /Are these pieces too big/);
    assert.match(response.body.reply, /another pass/);
  });

  it('lets a guest reach the Instacart handoff configuration check', async () => {
    const response = await call('POST', '/api/shopping/instacart', null, { items: [{ name: 'Rice' }] });
    assert.equal(response.status, 503);
    assert.match(response.body.error, /transfer to Instacart/i);
  });

  it('allows a guest to use Chloe recipe reads while rejecting device writes', async () => {
    const read = await call('POST', '/api/chef/action', null, { action: 'search_recipes', args: { query: 'rice' } });
    assert.equal(read.status, 200, JSON.stringify(read.body));
    const write = await call('POST', '/api/chef/action', null, { action: 'update_shopping_list', args: { recipe_id: 'jollof' } });
    assert.equal(write.status, 401);
  });

  it('serves the same Eru ingredients through the card and guest Chloe pantry tool', async () => {
    const { body } = await call('GET', '/api/recipes/eru');
    const { recipe } = body;
    assert.equal(recipe.servings, 6);
    assert.equal(recipe.quality.status, 'pass', JSON.stringify(recipe.quality));
    assert.equal(recipe.ingredients.find(item => item.name === 'Waterleaf').amount, '1000');
    const compare = await call('POST', '/api/chef/action', null, {
      action: 'compare_recipe_ingredients', args: { recipe_id: 'eru', servings: 3 },
      pantry: [{ name: 'Beef', amount: '500', unit: 'g' }],
    });
    assert.equal(compare.status, 200, JSON.stringify(compare.body));
    assert.match(JSON.stringify(compare.body.result), /Waterleaf.*500/);
    assert.doesNotMatch(JSON.stringify(compare.body.result.missing), /"name":"Water"/);
  });

  it('delivers a reviewed dinner message exactly once to the selected test inbox', async () => {
    const host = await signUp('host');
    const recipient = await signUp('jacinta');
    const draft = await call('POST', '/api/chloe/message', host, { name: 'Cook jacinta', body: 'Dinner is at five.' });
    assert.equal(draft.body.reason, 'confirm', JSON.stringify(draft.body));
    const args = { name: 'Cook jacinta', body: draft.body.preview, confirm: true, requestId: draft.body.requestId };
    const wrong = await call('POST', '/api/chloe/message', host, { ...args, expectedRecipientId: 'wrong' });
    assert.equal(wrong.status, 409);
    assert.equal((await call('GET', '/api/chloe/circle', recipient)).body.messages.length, 0);
    const first = await call('POST', '/api/chloe/message', host, { ...args, expectedRecipientId: draft.body.recipient.id });
    const retry = await call('POST', '/api/chloe/message', host, { ...args, expectedRecipientId: draft.body.recipient.id });
    assert.equal(first.body.sent, true, JSON.stringify(first.body));
    assert.equal(retry.body.messageId, first.body.messageId);
    const inbox = await call('GET', '/api/chloe/circle', recipient);
    assert.equal(inbox.body.messages.length, 1);
    assert.equal(inbox.body.messages[0].body, 'Dinner is at five.');
  });

  it('allows private direct conversations only between mutual followers and isolates account history', async () => {
    const alice=await signUp('directalice'), ben=await signUp('directben'), stranger=await signUp('directstranger');
    const aliceInbox=await call('GET','/api/community/messages',alice);
    const benInbox=await call('GET','/api/community/messages',ben);
    assert.equal(aliceInbox.status,200);
    assert.equal(benInbox.status,200);
    const aliceId=aliceInbox.body.personId, benId=benInbox.body.personId;
    const draft={toId:benId,body:'Let’s cook!',requestId:'ea2de073-c414-4f55-8da2-87bdfd1f9801'};
    assert.equal((await call('GET','/api/community/messages')).status,401);
    assert.equal((await call('POST','/api/community/messages',alice,draft)).status,403);
    const aFind=await call('GET','/api/studio/people?q=Cook%20directalice',ben);
    const bFind=await call('GET','/api/studio/people?q=Cook%20directben',alice);
    const aName=aFind.body.people.find(x=>x.name==='Cook directalice').username;
    const bName=bFind.body.people.find(x=>x.name==='Cook directben').username;
    assert.equal((await call('POST','/api/studio/follow',alice,{hostUsername:bName,on:true})).body.status,'accepted');
    assert.equal((await call('POST','/api/community/messages',alice,draft)).status,403);
    assert.equal((await call('POST','/api/studio/follow',ben,{hostUsername:aName,on:true})).body.status,'accepted');
    assert.deepEqual((await call('GET','/api/community/messages',alice)).body.contacts.map(x=>x.id),[benId]);
    assert.equal((await call('POST','/api/community/messages',alice,{...draft,personId:benId})).status,403);
    const first=await call('POST','/api/community/messages',alice,draft);
    assert.equal(first.status,200,JSON.stringify(first.body));
    assert.equal((await call('POST','/api/community/messages',alice,draft)).body.message.id,first.body.message.id);
    assert.equal((await call('GET','/api/community/messages',ben)).body.messages[0].body,draft.body);
    assert.equal((await call('GET','/api/community/messages?personId='+benId,stranger)).body.messages.length,0);
    const reply=await call('POST','/api/community/messages',ben,{toId:aliceId,body:'Absolutely.',requestId:'2d2de073-c414-4f55-8da2-87bdfd1f9801'});
    assert.equal(reply.status,200,JSON.stringify(reply.body));
    assert.equal((await call('GET','/api/community/messages',alice)).body.messages.length,2);
    assert.ok((await call('GET','/api/studio/inbox',ben)).body.notices.some(x=>x.kind==='message'&&x.text.includes(draft.body)));
    await call('POST','/api/studio/follow',ben,{hostUsername:aName,on:false});
    assert.equal((await call('POST','/api/community/messages',alice,{...draft,requestId:'7e2de073-c414-4f55-8da2-87bdfd1f9801'})).status,403);
  });

  it('requires an account', async () => {
    assert.equal((await call('GET', '/api/cook-sessions')).status, 401);
    assert.equal((await call('PUT', '/api/cook-sessions/jollof', null, { session: { recipeId: 'jollof' }, baseVersion: 0 })).status, 401);
    assert.equal((await call('DELETE', '/api/cook-sessions/jollof')).status, 401);
  });
  it('saves, resumes, conflicts, isolates and deletes', async () => {
    const ada = await signUp('ada');
    const bola = await signUp('bola');
    assert.ok(ada && bola, 'registration returns a session token');
    const saved = await call('PUT', '/api/cook-sessions/jollof', ada, { session: { recipeId: 'jollof', title: 'Jollof', step: 2, servings: 4, timers: [{ id: 't', label: 'rice', endsAt: Date.now() + 60000 }] }, baseVersion: 0 });
    assert.equal(saved.status, 200);
    assert.equal(saved.body.session.step, 2);
    const resumed = await call('GET', '/api/cook-sessions/jollof', ada);
    assert.equal(resumed.body.session.version, 1);
    const stale = await call('PUT', '/api/cook-sessions/jollof', ada, { session: { recipeId: 'jollof', step: 0 }, baseVersion: 0 });
    assert.equal(stale.status, 409);
    assert.equal((await call('GET', '/api/cook-sessions/jollof', bola)).status, 404);
    assert.deepEqual((await call('GET', '/api/cook-sessions', bola)).body.sessions, []);
    assert.equal((await call('GET', '/api/cook-sessions', ada)).body.sessions.length, 1);
    assert.equal((await call('DELETE', '/api/cook-sessions/jollof', bola)).body.removed, false);
    assert.equal((await call('DELETE', '/api/cook-sessions/jollof', ada)).body.removed, true);
    assert.equal((await call('GET', '/api/cook-sessions/jollof', ada)).status, 404);
  });
  it('drops a hostile payload instead of storing it', async () => {
    const eve = await signUp('eve');
    assert.equal((await call('PUT', '/api/cook-sessions/bad', eve, { session: 'text', baseVersion: 0 })).status, 400);
    assert.equal((await call('PUT', '/api/cook-sessions/bad', eve, { session: { recipeId: 'other' }, baseVersion: 0 })).status, 400);
    assert.equal((await call('PUT', '/api/cook-sessions/bad%27%3B--', eve, { session: { recipeId: "bad';--" }, baseVersion: 0 })).status, 400);
    const kept = await call('PUT', '/api/cook-sessions/keep', eve, { session: { recipeId: 'keep', pantry: [{ name: 'Rice' }], audio: 'AAAA', transcript: 'secret words', allergies: ['peanut'] }, baseVersion: 0 });
    assert.equal(kept.status, 200);
    assert.doesNotMatch(JSON.stringify((await call('GET', '/api/cook-sessions/keep', eve)).body), /Rice|AAAA|secret words|peanut/);
  });
  it('persists a signed-in recipe report with the revision and servings the cook saw', async () => {
    const token = await signUp('reporter');
    const card = await call('GET', '/api/recipes/ndole');
    assert.equal(card.status, 200);
    const { revision } = card.body.recipe;
    assert.match(revision, /^[a-f0-9]{64}$/);
    const report = { note: 'The sauce was too watery after simmering.', revision, servings: 3 };
    assert.equal((await call('POST', '/api/recipes/ndole/report', null, report)).status, 401);
    const response = await call('POST', '/api/recipes/ndole/report', token, report);
    assert.equal(response.status, 200, JSON.stringify(response.body));
    assert.deepEqual(response.body, { received: true, changed: false });

    const stopped = once(server, 'exit');
    server.kill();
    await stopped;
    const db = await openDatabase({ directory: path.join(directory, 'db'), importDirectory: directory });
    try {
      const result = await db.query("select note, recipe_revision, recipe_servings from cuisine_events where entity_id = $1 and type = $2", ['ndole', 'recipe.reported']);
      assert.deepEqual(result.rows, [{ note: report.note, recipe_revision: revision, recipe_servings: 3 }]);
    } finally {
      await db.close();
    }
  });

});
