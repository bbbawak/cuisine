import assert from 'assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAccounts, loginAccount, registerAccount, loadAccounts, saveAccounts } from '../accounts.js';
import { createSession, createStudio, invitePerson, mediaGrant, profileFor, saveProfile, searchProfiles } from '../studio.js';

describe('accounts', () => {
  it('preserves every account when the store grows past 500 records', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'cuisine-accounts-'));
    try {
      const file = path.join(directory, 'accounts.json');
      const accounts = Array.from({ length: 501 }, (_, index) => ({ id: `account-${index}` }));
      saveAccounts(file, { accounts });
      assert.deepEqual(loadAccounts(file).accounts, accounts);
      saveAccounts(file, { accounts: [...accounts, { id: 'newest' }] });
      assert.equal(loadAccounts(file).accounts.length, 502);
      assert.deepEqual(fs.readdirSync(directory), ['accounts.json']);
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });

  it('creates an account people can find and keeps the password private', () => {
    const accounts = createAccounts();
    const studio = createStudio();
    const account = registerAccount(accounts, { name: 'Ada', username: 'AdaCooks', password: 'beans-saturday' });
    saveProfile(studio, { personId: account.id, name: account.name, username: account.username, bio: 'I cook beans.', isPrivate: false });
    assert.equal(account.username, 'adacooks');
    assert.equal(account.password, undefined);
    assert.equal(JSON.stringify(account).includes('beans'), false);
    assert.deepEqual(searchProfiles(studio, 'ada').map((item) => item.username), ['adacooks']);
    const hidden = { id: 'nia', name: 'Nia', username: 'niacooks', password: 'not-shown' };
    const found = searchProfiles(createStudio(), '@NiaCooks', '', [hidden]);
    assert.deepEqual(found.map((item) => item.username), ['niacooks']);
    assert.equal(profileFor(createStudio(), '@niacooks', '', [hidden]).username, 'niacooks');
    assert.throws(() => profileFor(createStudio(), 'henryhey', '', [hidden]), /No account uses that username/);
    assert.equal(JSON.stringify(found).includes('not-shown'), false);
    const crowd = createStudio();
    for (let index = 0; index < 40; index += 1) saveProfile(crowd, { personId: `cook-${index}`, name: `Cook ${index}`, username: `cook${String(index).padStart(2, '0')}`, bio: '', isPrivate: false });
    assert.equal(searchProfiles(crowd, 'cook39')[0].username, 'cook39');
    assert.equal(loginAccount(accounts, { username: 'adacooks', password: 'beans-saturday' }).id, account.id);
    assert.throws(() => loginAccount(accounts, { username: 'adacooks', password: 'wrong-pass' }), /does not match/);
    assert.throws(() => registerAccount(accounts, { name: 'Ada', username: 'adacooks', password: 'another-one' }), /already used/);
    assert.throws(() => registerAccount(accounts, { name: 'Bo', username: 'bob', password: 'short' }), /8 to 72/);
  });

  it('invites an account by username onto a live camera stage', () => {
    const studio = createStudio();
    saveProfile(studio, { personId: 'ada', name: 'Ada', username: 'adacooks', bio: '', isPrivate: false });
    const session = createSession(studio, {
      title: 'Cook Jollof Rice Together',
      hostName: 'Ama',
      hostId: 'host-1',
      recipeId: 'jollof',
      adult: true,
      conduct: true,
      goLive: true,
    });
    invitePerson(studio, session.code, 'host-1', '@adacooks', 'cohost');
    assert.equal(session.invites[0].name, 'Ada');
    assert.equal(studio.notices[0].personId, 'ada');
    const grant = mediaGrant(studio, session.code, { personId: 'host-1' });
    assert.equal(grant.publish, true);
    assert.equal(grant.name, 'Ama');
    assert.equal(mediaGrant(studio, session.code, { watch: true, watchId: 'crowd' }).publish, false);
  });
});
