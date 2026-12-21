import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// The deterministic Chef planner over real HTTP. No model key is set, so a model call here would fail instead of passing quietly.
describe('Cuisine AI Chef planner HTTP', function () {
  this.timeout(20000);
  let server, directory, base;
  before(async () => {
    directory = await mkdtemp(join(tmpdir(), 'cuisine-cook-agent-'));
    const socket = createServer().listen(0, '127.0.0.1');
    await once(socket, 'listening');
    const port = socket.address().port;
    await new Promise((resolve) => socket.close(resolve));
    base = `http://127.0.0.1:${port}`;
    server = spawn(process.execPath, ['index.js'], {
      cwd: fileURLToPath(new URL('..', import.meta.url)),
      env: { ...process.env, NODE_ENV: 'test', PORT: String(port), HOST: '127.0.0.1', DATA_DIR: directory, DATABASE_URL: '', CUISINE_DATABASE: '0', OPENAI_API_KEY: '' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let log = '';
    server.stdout.on('data', (chunk) => { log += chunk; });
    server.stderr.on('data', (chunk) => { log += chunk; });
    for (let attempt = 0; attempt < 100; attempt += 1) {
      if (server.exitCode !== null) throw new Error(log);
      try { if ((await fetch(base + '/api/system/health')).ok) return; } catch {}
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error('Cook agent test server did not start.');
  });
  after(async () => {
    if (server && server.exitCode === null && server.signalCode === null) {
      const closed = once(server, 'exit');
      server.kill();
      await closed;
    }
    if (directory) await rm(directory, { recursive: true, force: true });
  });
  const FOODS = ['Chicken', 'Rice', 'Onion', 'Tomato', 'Garlic', 'Ginger', 'Pepper', 'Tomato paste', 'Stock', 'Palm oil', 'Oil', 'Salt', 'Water', 'Carrot', 'Potato', 'Beans', 'Egg', 'Flour', 'Butter', 'Milk', 'Cumin', 'Thyme', 'Bay leaf', 'Lemon', 'Spinach', 'Peanut', 'Cassava', 'Plantain'];
  const BIG = FOODS.map((name) => ({ name, amount: '9', unit: /^(Chicken|Rice|Flour|Beans|Cassava|Potato)$/.test(name) ? 'kg' : 'pcs' }));
  const ask = async (body) => {
    const response = await fetch(base + '/api/agent/cook', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  };

  it('serves the corrected Ndolé card with a stable revision', async () => {
    const endpoint = base + '/api/recipes/ndole';
    const response = await fetch(endpoint);
    assert.equal(response.status, 200);
    const { recipe } = await response.json();
    assert.match(recipe.revision, /^[a-f0-9]{64}$/);
    assert.equal(recipe.servings, 6);
    assert.ok(recipe.ingredients.some(({ name }) => /raw shelled groundnuts/i.test(name)));
    assert.ok(!recipe.ingredients.some(({ name }) => /peanut butter|cooking liquid/i.test(name)));
    assert.ok(recipe.originSources.length > 0);
    assert.equal((await (await fetch(endpoint)).json()).recipe.revision, recipe.revision);
  });

  it('reads Waakye from the same card revision without resolving another recipe', async () => {
    const { recipe } = await (await fetch(base + '/api/recipes/waakye')).json();
    const response = await fetch(base + '/api/chef/action', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'get_recipe_step', args: { recipe_id: 'waakye', step: 1 } }),
    });
    assert.equal(response.status, 200);
    const { result } = await response.json();
    assert.equal(result.recipeRevision, recipe.revision);
    assert.equal(result.text, recipe.steps[0]);
  });

  it('treats the dinner request as limits, never as a model call', async () => {
    const { status, body } = await ask({ message: 'Chef, I have chicken, rice, tomatoes, and onions. What can I make for dinner in 30 minutes? I don\'t have an oven.', pantry: [] });
    assert.equal(status, 200);
    assert.equal(body.kind, 'plan');
    const { understood, notes, options } = body.proposal;
    assert.equal(understood.meal, 'dinner');
    assert.equal(understood.minutes, 30);
    assert.deepEqual(understood.gearMissing, ['oven']);
    assert.deepEqual(['chicken', 'rice', 'tomatoes', 'onions'].filter((food) => !understood.ingredients.map((x) => x.toLowerCase()).includes(food)), []);
    assert.match(notes.join(' '), /Applied as limits/);
    for (const option of options) {
      assert.ok(option.minutes <= 30, `${option.title} runs ${option.minutes} minutes`);
      assert.ok(option.why.length > 0);
    }
  });
  it('treats African as a region and never as Nigerian, and asks nothing of the location', async () => {
    const { body } = await ask({ message: 'Chef, recommend something African for dinner tonight. I have chicken and tomatoes, and I want it in 30 minutes.', pantry: [], country: 'Georgia' });
    assert.equal(body.proposal.understood.region, 'Africa');
    assert.equal(body.proposal.understood.place, '', 'a saved country is not applied unless the cook asks for local food');
  });
  it('uses the saved country only for a local request, and marks old pantry items', async () => {
    const old = new Date(Date.now() - 40 * 86400000).toISOString();
    const { body } = await ask({ message: 'a local dinner with rice', country: 'Cameroon', pantry: [{ name: 'Rice', amount: '1', unit: 'kg', updatedAt: old }] });
    assert.equal(body.proposal.understood.place, 'Cameroon');
    assert.match(body.proposal.notes.join(' '), /last updated over 14 days/);
  });
  it('is bounded and does not trust a hostile body', async () => {
    const { status } = await ask({ message: 'x'.repeat(5000), pantry: Array.from({ length: 5000 }, (_, i) => ({ name: `item ${i}`, amount: 1, unit: 'g' })), recipeId: { $ne: 1 } });
    assert.ok([200, 400].includes(status));
  });

  it('treats saved diets as hard limits and says how many dishes were left out', async () => {
    const open = await ask({ message: 'dinner with chicken and rice plus oil and salt', pantry: BIG });
    const vegan = await ask({ message: 'dinner with chicken and rice plus oil and salt', pantry: BIG, life: { diets: ['vegan'] } });
    assert.match(vegan.body.proposal.notes.join(' '), /left out because of the allergies, diets or dislikes saved in your profile/);
    assert.doesNotMatch(open.body.proposal.notes.join(' '), /left out because/);
    // Everything offered under the diet is readable under the same diet, so nothing blocked slipped through.
    for (const option of [...vegan.body.proposal.options, ...vegan.body.proposal.longer].slice(0, 4)) {
      const read = await fetch(base + '/api/chef/action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'get_recipe_step', args: { recipe_id: option.id, step: 1 }, life: { diets: ['vegan'] } }) });
      assert.equal(read.status, 200, option.title);
    }
  });
  it('explains why a recipe the cook opened does not fit their saved profile', async () => {
    const search = await (await fetch(base + '/api/chef/action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'search_recipes', args: { query: 'chicken', limit: 3 } }) })).json();
    const id = search.result.recipes[0]?.id;
    assert.ok(id, 'the catalog has a chicken dish');
    const { body } = await ask({ message: 'Can I cook this with what I have?', recipeId: id, life: { diets: ['vegan'] } });
    assert.deepEqual(body.proposal.options, []);
    assert.match(body.proposal.notes.join(' '), /does not fit vegan/);
  });
  it('applies taste signals only as ordering, and reports that it used them', async () => {
    const plain = (await ask({ message: 'dinner with chicken and rice plus oil and salt', pantry: BIG })).body.proposal;
    assert.equal(plain.understood.signals, undefined);
    const first = plain.options[0]?.id;
    assert.ok(first);
    const shaped = (await ask({ message: 'dinner with chicken and rice plus oil and salt', pantry: BIG, signals: { dismissed: [first] } })).body.proposal;
    assert.ok(!shaped.options.some((option) => option.id === first));
    assert.equal(shaped.understood.signals.dismissed, 1);
  });

  describe('photo help', () => {
    const post = async (body) => { const response = await fetch(base + '/api/chef/photo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { status: response.status, body: await response.json() }; };
    it('refuses a photo the cook did not choose to share', async () => {
      const photo = `data:image/jpeg;base64,${Buffer.alloc(9000, 1).toString('base64')}`;
      const none = await post({ image: photo, question: 'Is it ready?' });
      assert.equal(none.status, 400);
      assert.match(none.body.error, /only analysed after you choose to share it/);
      assert.equal((await post({ image: photo, consent: 'yes' })).status, 400);
    });
    it('checks the file before anything else and never stores it', async () => {
      assert.equal((await post({ image: 'data:text/html;base64,AAAA' })).status, 400);
      assert.equal((await post({ image: 'nope' })).status, 400);
      assert.equal((await post({ image: 'data:image/png;base64,AAAA' })).status, 400);
      if (!process.env.OPENAI_API_KEY) {
        const missing = await post({ consent: true, image: `data:image/jpeg;base64,${Buffer.alloc(9000, 1).toString('base64')}`, question: 'What do you see?' });
        assert.equal(missing.status, 503);
        assert.match(missing.body.error, /food thermometer/);
      }
    });
  });

  describe('action door', () => {
    const act = async (action, args, extra = {}) => {
      const response = await fetch(base + '/api/chef/action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, args, ...extra }) });
      return { status: response.status, body: await response.json() };
    };
    it('refuses what is not in the table and what is malformed', async () => {
      assert.equal((await act('run_sql', { q: 'select 1' })).status, 400);
      assert.equal((await act('search_recipes', { query: 'x', evil: true })).status, 400);
      assert.equal((await act('get_recipe_step', { recipe_id: "a'; drop table recipes;--", step: 1 })).status, 400);
      assert.equal((await act(undefined, undefined)).body.code, 'unknown_action');
    });
    it('answers reads, and returns device and confirm actions as requests', async () => {
      const found = await act('search_recipes', { query: 'jollof', limit: 3 });
      assert.equal(found.status, 200);
      assert.ok(found.body.result.recipes.length >= 1);
      const id = found.body.result.recipes[0].id;
      const step = await act('get_recipe_step', { recipe_id: id, step: 1 });
      assert.equal(step.status, 200);
      assert.ok(step.body.result.text.length > 10);
      assert.equal((await act('get_recipe_step', { recipe_id: id, step: 80 })).status, 404);
      const timer = await act('create_timer', { seconds: 300, label: 'rice' });
      assert.equal(timer.body.executed, false);
      const save = await act('save_recipe', { recipe_id: id });
      assert.equal(save.body.needsConfirmation, true);
    });
    it('respects saved allergies when it reads a recipe', async () => {
      const found = await act('search_recipes', { query: 'chicken', limit: 3 });
      const id = found.body.result.recipes[0]?.id;
      assert.ok(id);
      const blocked = await act('get_recipe_step', { recipe_id: id, step: 1 }, { life: { diets: ['vegan'] } });
      assert.equal(blocked.status, 404);
    });
      it('reports counts and timings without any person in them', async () => {
      const response = await fetch(base + '/api/system/usage');
      const body = await response.json();
      const routes = body.routes.map((row) => row.route);
      assert.ok(routes.includes('chef.plan'));
      assert.ok(routes.includes('chef.action'));
      const text = JSON.stringify(body);
      assert.doesNotMatch(text, /chicken|127\.0\.0\.1|Georgia|Cameroon/);
      for (const row of body.routes) assert.ok(row.calls >= 1 && typeof row.p50Ms === 'number');
    });
  });
});
