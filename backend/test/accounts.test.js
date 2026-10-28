import assert from 'assert';
import { createAccounts, loginAccount, registerAccount } from '../accounts.js';
import { createSession, createStudio, invitePerson, mediaGrant, saveProfile, searchProfiles } from '../studio.js';

describe('accounts', () => {
  it('creates an account people can find and keeps the password private', () => {
    const accounts = createAccounts();
    const studio = createStudio();
    const account = registerAccount(accounts, { name: 'Ada', username: 'AdaCooks', password: 'beans-saturday' });
    saveProfile(studio, { personId: account.id, name: account.name, username: account.username, bio: 'I cook beans.', isPrivate: false });
    assert.equal(account.username, 'adacooks');
    assert.equal(account.password, undefined);
    assert.equal(JSON.stringify(account).includes('beans'), false);
    assert.deepEqual(searchProfiles(studio, 'ada').map((item) => item.username), ['adacooks']);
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
