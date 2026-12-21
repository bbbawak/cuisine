// Exercises real HTTP routes against a disposable data directory. Never uses the user's stores.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'cuisine-platform-'));
const port = Number(process.env.CUISINE_TEST_PORT) || 5580;
const api = `http://localhost:${port}/api`;
const child = spawn(process.execPath, [path.join(root, 'backend/index.js')], { cwd: root, env: { ...process.env, DATA_DIR: data, PORT: String(port), NODE_ENV: 'e2e', OPENAI_API_KEY: '', VERCEL: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
let log = '';
child.stdout.on('data', (chunk) => { log = (log + chunk).slice(-4000); });
child.stderr.on('data', (chunk) => { log = (log + chunk).slice(-4000); });
async function call(url, body, method) {
  const response = await fetch(api + url, { method: method || (body ? 'POST' : 'GET'), headers: { 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(30000) });
  const result = await response.json();
  assert.ok(response.ok, `${url}: ${response.status} ${result.error || ''}`);
  return result;
}
(async () => {
  try {
    let ready = false;
    for (let attempt = 0; attempt < 600; attempt++) {
      if (child.exitCode !== null) throw new Error(log);
      try { await call('/catalog/search'); ready = true; break; } catch { await new Promise((resolve) => setTimeout(resolve, 100)); }
    }
    assert.ok(ready, 'isolated API starts');
    const catalog = await call('/catalog/search?limit=50');
    assert.ok(catalog.total > 20);
    for (const recipe of catalog.recipes) assert.equal((await call(`/recipes/${recipe.id}`)).recipe.id, recipe.id);
    // About 380 recipes use tomatoes since December 2026; the ingredient search must reach Jollof on some page.
    let tomatoJollof = false;
    for (let offset = 0; offset < 600 && !tomatoJollof; offset += 50) {
      const page = await call(`/catalog/search?q=tomatoes&limit=50&offset=${offset}`);
      tomatoJollof = page.recipes.some((recipe) => recipe.id === 'jollof');
      if (!page.recipes.length) break;
    }
    assert.ok(tomatoJollof, 'a tomato search reaches Jollof');
    let italianAglio = false;
    for (let offset = 0; offset < 600 && !italianAglio; offset += 50) {
      const page = await call(`/catalog/search?q=Italian&limit=50&offset=${offset}`);
      italianAglio = page.recipes.some((recipe) => recipe.id === 'aglio');
      if (!page.recipes.length) break;
    }
    assert.ok(italianAglio, 'an Italian search reaches Aglio e Olio');
    // A misspelling either opens Jollof directly (auto-corrected) or offers it as a suggestion.
    const misspelt = await call('/catalog/search?q=jolloff');
    assert.ok((misspelt.corrected === 'jollof' && misspelt.recipes.some((recipe) => recipe.id === 'jollof')) || misspelt.suggestions.includes('Jollof'));
    // Every directory entry leads somewhere: written recipes open as a filter; a country with only named
    // dishes says so (recipes: 0, dishes > 0) and the app opens its dish page instead of an empty filter.
    for (const entry of (await call('/catalog/cuisines?limit=50')).entries) {
      if (entry.recipes === 0 && !(entry.recipeIds || []).length) { assert.ok(entry.dishes > 0, `directory dishes: ${entry.name}`); continue; }
      assert.ok((await call(`/catalog/search?cuisine=${encodeURIComponent(entry.name)}`)).total > 0, `directory link: ${entry.name}`);
    }
    const owner = (await call('/accounts/register', { name: 'Platform Owner', username: 'platformowner', password: 'local-test-123' })).account;
    const friend = (await call('/accounts/register', { name: 'Platform Friend', username: 'platformfriend', password: 'local-test-123' })).account;
    const login = await call('/accounts/login', { username: owner.username, password: 'local-test-123' });
    assert.equal(login.account.id, owner.id);
    const recipeDraft = { personId: owner.id, name: owner.name, title: 'A published kitchen recipe', cuisine: 'New household tradition', cuisines: ['Coastal kitchen', 'Japanese'], countries: ['Japan'], regions: ['Asia'], aliases: ['家庭のスープ'], diet: ['vegan'], meals: ['dinner'], difficulty: 'Easy', prepMinutes: 5, cookMinutes: 10, ingredients: [{ name: 'carrot', amount: '1', unit: '' }], steps: ['Simmer the sliced carrot in water until it is tender, about ten minutes.'], privacy: 'public' };
    const creatorRecipe = (await call('/library/recipes', recipeDraft)).recipe;
    const privateRecipe = (await call('/library/recipes', { ...recipeDraft, title: 'Private recipe', privacy: 'private' })).recipe;
    const followersRecipe = (await call('/library/recipes', { ...recipeDraft, title: 'Followers recipe', privacy: 'followers' })).recipe;
    const publicCatalog = await call('/recipes');
    assert.ok(publicCatalog.recipes.some((item) => item.id === creatorRecipe.id && item.source === 'community' && item.author === owner.name));
    assert.equal(publicCatalog.recipes.some((item) => [privateRecipe.id, followersRecipe.id].includes(item.id)), false);
    assert.equal((await call(`/recipes/${creatorRecipe.id}`)).recipe.id, creatorRecipe.id);
    for (const q of ['家庭のスープ', 'Coastal kitchen', owner.name]) assert.ok((await call(`/catalog/search?q=${encodeURIComponent(q)}`)).recipes.some((item) => item.id === creatorRecipe.id));
    const combined = await call('/catalog/search?q=carrot&cuisine=Coastal%20kitchen&time=30&diet=vegetarian&difficulty=Easy&meal=dinner');
    assert.deepEqual(combined.recipes.map((item) => item.id), [creatorRecipe.id]);
    assert.equal((await call('/catalog/search?cuisine=Coastal%20kitchen&time=10')).total, 0);
    assert.ok((await call('/catalog/cuisines?q=Coastal')).entries.some((entry) => entry.name === 'Coastal kitchen'));
    const first = await call('/catalog/search?limit=12'); const second = await call('/catalog/search?limit=12&offset=12');
    assert.equal(first.recipes.length, 12); assert.equal(first.hasMore, true);
    assert.equal(second.recipes.some((item) => first.recipes.some((before) => before.id === item.id)), false);
    const directory = await call('/catalog/cuisines?limit=3&kind=cuisines');
    assert.equal(directory.entries.length, 3); assert.ok(directory.entries.every((entry) => entry.kind === 'cuisines'));
    await call('/library/recipes', { ...recipeDraft, id: creatorRecipe.id, privacy: 'private' });
    assert.equal((await call('/catalog/search?cuisine=Coastal%20kitchen')).total, 0);
    const post = (await call('/feed', { personId: owner.id, text: 'Testing a linked recipe journey', recipeId: 'jollof', recipeTitle: 'Spoofed title', audience: 'public' })).post;
    assert.equal(post.recipeTitle, 'Jollof Rice');
    assert.ok((await call(`/feed?personId=${friend.id}&lane=foryou`)).posts.some((item) => item.id === post.id));
    assert.equal((await call(`/feed/${post.id}/like`, { personId: friend.id })).post.likes, 1);
    assert.equal((await call(`/feed/${post.id}/comments`, { personId: friend.id, text: 'I will try this recipe.' })).post.comments.length, 1);
    const secret = (await call('/feed', { personId: owner.id, text: 'A private kitchen note', audience: 'private' })).post;
    assert.equal((await call(`/feed?personId=${friend.id}&lane=foryou`)).posts.some((item) => item.id === secret.id), false);
    const group = (await call('/groups', { personId: owner.id, name: 'Platform Kitchen', about: 'Cooking together', isPrivate: true })).group;
    assert.equal((await call(`/groups/${group.id}/join`, { personId: friend.id })).status, 'pending');
    await call(`/groups/${group.id}/review`, { personId: owner.id, memberId: friend.id, accept: true });
    assert.ok((await call(`/groups/${group.id}/members?personId=${owner.id}`)).members.some((item) => item.personId === friend.id));
    await call(`/feed/${post.id}/report`, { personId: friend.id });
    assert.equal((await call(`/feed?personId=${friend.id}&lane=foryou`)).posts.some((item) => item.id === post.id), false);
    await call(`/feed/${post.id}`, { personId: owner.id }, 'DELETE');
    assert.equal((await call(`/feed?personId=${owner.id}&lane=foryou`)).posts.some((item) => item.id === post.id), false);
    console.log(`PASS: ${catalog.total} recipe links; public creator publication, Unicode aliases, attribution, combined filters, server pagination, directory, privacy changes; populated/ingredient/country/typo search; account login; public/private posts; canonical recipe links; likes; comments; private-group approval; report; delete.`);
  } finally {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = new Promise(resolve => child.once('exit', resolve));
      child.kill('SIGTERM');
      await exited;
      child.stdout.destroy(); child.stderr.destroy();
    }
    fs.rmSync(data, { recursive: true, force: true });
  }
})().catch((error) => { console.error(error.message); process.exitCode = 1; });
