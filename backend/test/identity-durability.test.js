import assert from 'node:assert/strict';
import { isLiveMember, liveLobby } from '../live-access.js';
import { accountCacheKeys, accountChanged } from '../../shared/account-cache.js';
import { curatedDishes, needsCuratedSync, startupSyncAllowed, CURATED_SYNC_VERSION } from '../catalog-sync.js';

const room = {
  code: 'AB12',
  recipeId: 'jollof',
  kind: 'private',
  step: 2,
  people: [{ id: 'acct-a', name: 'Amina', role: 'host', note: 'private note' }],
  messages: [{ id: '1', name: 'Amina', text: 'The stew is for my family.' }],
  comments: [],
  invites: [{ name: 'Bola', from: 'Amina', status: 'invited' }],
};

describe('private cooking rooms', () => {
  it('shows the full room only to a person already in it', () => {
    assert.equal(isLiveMember(room, 'acct-a'), true);
    assert.equal(isLiveMember(room, 'acct-b'), false);
    assert.equal(isLiveMember(room, ''), false);
    const lobby = liveLobby(room);
    assert.equal(lobby.messages.length, 0);
    assert.equal(lobby.invites.length, 0);
    assert.equal(lobby.people[0].id, undefined);
    assert.equal(lobby.people[0].note, undefined);
    assert.equal(lobby.recipeId, 'jollof');
  });
});

describe('account switch', () => {
  it('clears the previous account cache and keeps the same account in place', () => {
    assert.equal(accountChanged('acct-a', 'acct-b'), true);
    assert.equal(accountChanged('acct-a', ''), true);
    assert.equal(accountChanged('', ''), false);
    assert.equal(accountChanged('acct-a', 'acct-a'), false);
    const keys = accountCacheKeys(['chefbuddy.pantry', 'chefbuddy.ingredientSearch.acct-a', 'chefbuddy.theme']);
    assert.ok(keys.includes('chefbuddy.pantry'));
    assert.ok(keys.includes('chefbuddy.mealPlan'));
    assert.ok(keys.includes('chefbuddy.ingredientSearch.acct-a'));
    assert.equal(keys.includes('chefbuddy.theme'), false);
  });
});

describe('curated catalog sync', () => {
  it('ships the Japan dishes and syncs only when the stored version differs', () => {
    const japan = curatedDishes().filter((dish) => (dish.countryCodes || []).includes('JP')).map((dish) => dish.name).sort();
    for (const name of ['Miso soup', 'Okonomiyaki', 'Ramen', 'Sushi']) assert.ok(japan.includes(name), name);
    assert.equal(new Set(japan).size, japan.length, 'no Japan dish listed twice');
    assert.equal(needsCuratedSync(''), true);
    assert.equal(needsCuratedSync(CURATED_SYNC_VERSION), false);
  });
  it('never lets starting the server write to a hosted database unless one reviewed run allows it', () => {
    assert.equal(startupSyncAllowed({}), true, 'the embedded local database seeds itself');
    assert.equal(startupSyncAllowed({ DATABASE_URL: 'postgres://example/db' }), false);
    assert.equal(startupSyncAllowed({ DATABASE_URL: 'postgres://example/db', VERCEL: '1' }), false);
    assert.equal(startupSyncAllowed({ DATABASE_URL: 'postgres://example/db', CUISINE_STARTUP_SYNC: 'yes' }), false, 'only the exact word allow');
    assert.equal(startupSyncAllowed({ DATABASE_URL: 'postgres://example/db', CUISINE_STARTUP_SYNC: 'allow' }), true);
  });
});
