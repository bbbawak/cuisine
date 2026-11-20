import assert from 'assert';
import {
  acceptInvite,
  addComment,
  addQuestion,
  blockPerson,
  cancelSession,
  createSession,
  createStudio,
  endSession,
  followHost,
  hideMessage,
  matchContacts,
  invitePerson,
  joinSession,
  joinStage,
  listSessions,
  mediaGrant,
  pinQuestion,
  profileFor,
  setCookShelf,
  removeFollower,
  rateSession,
  reactToComment,
  reportMessage,
  requestStage,
  reviewFollow,
  reviewStage,
  saveProfile,
  searchProfiles,
  setFollow,
  setPace,
  setStep,
  setTimer,
  toggleIngredient,
  leaveSession,
} from '../studio.js';

function host(store, extra = {}) {
  return createSession(store, {
    title: 'Cook Jollof Rice Together',
    hostName: 'Ama',
    hostId: 'host-1',
    recipeId: 'jollof',
    cuisine: 'Nigerian',
    adult: true,
    conduct: true,
    goLive: true,
    visibility: 'public',
    ...extra,
  });
}

describe('live studio', () => {
  it('lists a public session and keeps recording off', () => {
    const store = createStudio();
    const session = host(store);
    assert.equal(session.recording, false);
    assert.equal(session.status, 'live');
    const cards = listSessions(store, {});
    assert.equal(cards.length, 1);
    assert.equal(cards[0].title, 'Cook Jollof Rice Together');
    assert.equal(cards[0].recording, false);
  });

  it('refuses an invite-only session without an invitation', () => {
    const store = createStudio();
    const session = host(store, { visibility: 'invite' });
    assert.equal(listSessions(store, { name: 'Ada', personId: 'ada' }).length, 0);
    assert.throws(() => joinSession(store, session.code, { personId: 'ada', name: 'Ada', adult: true, conduct: true }), /invite only/);
    assert.throws(() => mediaGrant(store, session.code, { watch: true }), /not public/);
  });

  it('lets a follower see a followers session after they follow', () => {
    const store = createStudio();
    const session = host(store, { visibility: 'followers', goLive: false, startsAt: new Date(Date.now() + 3600000).toISOString() });
    assert.equal(listSessions(store, { name: 'Ada', personId: 'ada' }).length, 0);
    saveProfile(store, { personId: 'host-1', name: 'Ama', username: 'ama', bio: '', isPrivate: false });
    followHost(store, { followerId: 'ada', followerName: 'Ada', hostName: 'Ama' }, true);
    assert.equal(listSessions(store, { name: 'Ada', personId: 'ada' })[0].code, session.code);
  });

  it('keeps personal cooking pace apart from the host step', () => {
    const store = createStudio();
    const session = host(store);
    joinSession(store, session.code, { personId: 'ada', name: 'Ada', adult: true, conduct: true });
    setPace(store, session.code, 'ada', 2);
    assert.equal(session.step, 0);
    setStep(store, session.code, 'host-1', 1);
    assert.equal(session.step, 1);
    assert.equal(session.people.find((item) => item.id === 'ada').pace, 2);
    setFollow(store, session.code, 'ada', true);
    assert.equal(session.people.find((item) => item.id === 'ada').pace, 1);
    setStep(store, session.code, 'host-1', 3);
    assert.equal(session.people.find((item) => item.id === 'ada').pace, 3);
    toggleIngredient(store, session.code, 'ada', 'Rice');
    assert.deepEqual(session.people.find((item) => item.id === 'ada').checked, ['Rice']);
    setTimer(store, session.code, 'ada', 5, 'Rice');
    setTimer(store, session.code, 'ada', 10, 'Chicken');
    assert.equal(session.people.find((item) => item.id === 'ada').timers.length, 2);
    leaveSession(store, session.code, 'ada');
    joinSession(store, session.code, { personId: 'ada', name: 'Ada', adult: true, conduct: true });
    assert.equal(session.people.find((item) => item.id === 'ada').pace, 3);
    assert.equal(session.people.find((item) => item.id === 'ada').checked[0], 'Rice');
  });

  it('keeps a two-person camera limit when the host chooses it', () => {
    const store = createStudio();
    const session = host(store, { stageCap: 2 });
    assert.equal(session.stageCap, 2);
    joinSession(store, session.code, { personId: 'ada', name: 'Ada', adult: true, conduct: true });
    requestStage(store, session.code, 'ada');
    reviewStage(store, session.code, 'host-1', 'ada', 'approve');
    joinStage(store, session.code, 'ada');
    joinSession(store, session.code, { personId: 'boa', name: 'Boa', adult: true, conduct: true });
    requestStage(store, session.code, 'boa');
    reviewStage(store, session.code, 'host-1', 'boa', 'approve');
    assert.throws(() => joinStage(store, session.code, 'boa'), /full/);
  });

  it('pins a question, hides a comment, and blocks the author', () => {
    const store = createStudio();
    const session = host(store);
    joinSession(store, session.code, { personId: 'ada', name: 'Ada', adult: true, conduct: true });
    const question = addQuestion(store, session.code, { personId: 'ada', text: 'How long do we cook the tomato sauce?' });
    pinQuestion(store, session.code, 'host-1', question.id);
    assert.equal(session.questions[0].pinned, true);
    session.lastCommentAt = {};
    const comment = addComment(store, session.code, { personId: 'ada', text: 'Can I use vegetable stock instead?' });
    assert.throws(() => addComment(store, session.code, { personId: 'ada', text: 'Can I use vegetable stock instead?' }), /Wait a moment/);
    session.lastCommentAt = {};
    assert.throws(() => addComment(store, session.code, { personId: 'ada', text: 'call me at 415-555-1212' }), /recipe/);
    hideMessage(store, session.code, 'host-1', comment.id);
    assert.equal(comment.hidden, true);
    blockPerson(store, session.code, 'host-1', 'Ada');
    assert.throws(() => addQuestion(store, session.code, { personId: 'ada', text: 'One more question about the rice' }), /blocked/);
  });

  it('approves a camera request and removes the person from the stage', () => {
    const store = createStudio();
    const session = host(store);
    joinSession(store, session.code, { personId: 'ada', name: 'Ada', adult: true, conduct: true });
    requestStage(store, session.code, 'ada');
    assert.throws(() => joinStage(store, session.code, 'ada'), /Ask the host/);
    reviewStage(store, session.code, 'host-1', 'ada', 'approve');
    const ada = joinStage(store, session.code, 'ada');
    assert.equal(ada.onStage, true);
    assert.equal(ada.role, 'stage');
    assert.equal(mediaGrant(store, session.code, { personId: 'ada' }).publish, true);
    reviewStage(store, session.code, 'host-1', 'ada', 'remove');
    assert.equal(session.people.find((item) => item.id === 'ada').onStage, false);
    assert.equal(mediaGrant(store, session.code, { personId: 'ada' }).publish, false);
  });

  it('lets a co-host accept before appearing on camera', () => {
    const store = createStudio();
    const session = host(store);
    // Invitations belong to existing account IDs, never an unclaimed display name.
    for (const [personId, name] of [['kwame', 'Kwame'], ['ada', 'Ada']]) saveProfile(store, { personId, name, username: personId, bio: '', isPrivate: false });
    invitePerson(store, session.code, 'host-1', 'Kwame', 'cohost');
    const kwame = acceptInvite(store, session.code, { personId: 'kwame', name: 'Kwame', adult: true, conduct: true });
    invitePerson(store, session.code, 'host-1', 'Ada', 'cohost');
    const ada = joinSession(store, session.code, { personId: 'ada', name: 'Ada', adult: true, conduct: true });
    assert.equal(ada.role, 'cohost');
    assert.equal(ada.onStage, false);
    assert.equal(kwame.role, 'cohost');
    assert.equal(kwame.onStage, false);
    joinSession(store, session.code, { personId: 'ada-room', name: 'Nia', adult: true, conduct: true });
    invitePerson(store, session.code, 'host-1', 'Nia', 'cohost');
    assert.equal(session.people.find((item) => item.name === 'Nia').role, 'viewer');
    acceptInvite(store, session.code, { personId: 'ada-room', name: 'Nia', adult: true, conduct: true });
    assert.equal(session.people.find((item) => item.name === 'Nia').role, 'cohost');
    assert.equal(mediaGrant(store, session.code, { personId: 'kwame' }).publish, false);
    joinStage(store, session.code, 'kwame');
    assert.equal(mediaGrant(store, session.code, { personId: 'kwame' }).publish, true);
  });

  it('lets many people join and keeps the camera stage at four', () => {
    const store = createStudio();
    const session = host(store);
    for (let i = 0; i < 8; i += 1) {
      joinSession(store, session.code, { personId: `v${i}`, name: `Viewer ${i}`, adult: true, conduct: true });
    }
    assert.equal(session.people.length, 9);
    for (let i = 0; i < 3; i += 1) {
      requestStage(store, session.code, `v${i}`);
      reviewStage(store, session.code, 'host-1', `v${i}`, 'approve');
      joinStage(store, session.code, `v${i}`);
    }
    requestStage(store, session.code, 'v3');
    reviewStage(store, session.code, 'host-1', 'v3', 'approve');
    assert.throws(() => joinStage(store, session.code, 'v3'), /Four people can be on camera/);
    assert.equal(session.people.filter((item) => item.onStage).length, 4);
    assert.equal(mediaGrant(store, session.code, { watch: true, watchId: 'crowd' }).publish, false);
    assert.equal(session.people.length, 9);
  });

  it('keeps a draft private until the host publishes it', () => {
    const store = createStudio();
    const session = host(store, { draft: true, goLive: false });
    assert.equal(session.status, 'draft');
    assert.equal(listSessions(store, {}).length, 0);
    assert.equal(listSessions(store, { personId: 'host-1', name: 'Ama' })[0].code, session.code);
    assert.throws(() => joinSession(store, session.code, { personId: 'ada', name: 'Ada', adult: true, conduct: true }), /not published/);
  });

  it('holds a private-account follow until the chef accepts', () => {
    const store = createStudio();
    saveProfile(store, { personId: 'host-1', name: 'Ama', username: 'ama', bio: 'I cook jollof.', isPrivate: true });
    const session = host(store, { visibility: 'followers', goLive: false, startsAt: new Date(Date.now() + 3600000).toISOString() });
    followHost(store, { followerId: 'ada', followerName: 'Ada', hostName: 'Ama' }, true);
    assert.equal(listSessions(store, { name: 'Ada', personId: 'ada' }).length, 0);
    reviewFollow(store, 'host-1', 'ada', true);
    assert.equal(listSessions(store, { name: 'Ada', personId: 'ada' })[0].code, session.code);
    assert.equal(profileFor(store, 'ama', 'ada').youFollow, true);
    saveProfile(store, { personId: 'ada', name: 'Ada', username: 'ada', bio: 'I cook beans.', isPrivate: false });
    assert.deepEqual(searchProfiles(store, 'ad').map((item) => item.username), ['ada']);
    assert.equal(profileFor(store, 'ama', 'sam').youPending, false);
  });

  it('records a reaction, a report, and a rating only after the session ends', () => {
    const store = createStudio();
    const session = host(store);
    joinSession(store, session.code, { personId: 'ada', name: 'Ada', adult: true, conduct: true });
    const comment = addComment(store, session.code, { personId: 'ada', text: 'The rice smells ready.' });
    reactToComment(store, session.code, 'ada', comment.id, '👍');
    assert.equal(comment.reactions.length, 1);
    reactToComment(store, session.code, 'ada', comment.id, '👍');
    assert.equal(comment.reactions.length, 0);
    reportMessage(store, session.code, 'ada', comment.id, 'This comment is off the recipe.');
    assert.equal(session.reports.length, 1);
    assert.throws(() => rateSession(store, session.code, 'ada', 5, 'The jollof was ready.'), /after it ends/);
    endSession(store, session.code, 'host-1');
    rateSession(store, session.code, 'ada', 5, 'The jollof was ready.');
    assert.equal(session.ratings[0].stars, 5);
    cancelSession(store, session.code, 'host-1');
    assert.equal(listSessions(store, {}).length, 0);
  });

  it('tells a follower when a cook goes live or is scheduled', () => {
    const store = createStudio();
    saveProfile(store, { personId: 'host-1', name: 'Ama', username: 'ama', bio: '', isPrivate: false });
    followHost(store, { followerId: 'ada', followerName: 'Ada', hostName: 'Ama' }, true);
    const live = host(store);
    assert.match(store.notices[0].text, /Ama is live/);
    assert.equal(store.notices[0].personId, 'ada');
    assert.equal(store.notices[0].code, live.code);
    const when = new Date(Date.now() + 3600000).toISOString();
    const planned = host(store, { goLive: false, startsAt: when, visibility: 'followers' });
    assert.match(store.notices[0].text, /scheduled a cook/);
    assert.equal(store.notices[0].code, planned.code);
    const followersLive = host(store, { visibility: 'followers' });
    const watching = mediaGrant(store, followersLive.code, { personId: 'ada', name: 'Ada' });
    assert.equal(watching.publish, false);
    assert.equal(watching.subscribe, true);
    saveProfile(store, { personId: 'boa', name: 'Boa', username: 'boa', isPrivate: true });
    followHost(store, { followerId: 'koa', followerName: 'Koa', hostName: 'Boa' }, true);
    createSession(store, {
      title: 'Private beans',
      hostName: 'Boa',
      hostId: 'boa',
      recipeId: 'jollof',
      adult: true,
      conduct: true,
      goLive: true,
      visibility: 'public',
    });
    assert.equal(store.notices.some((item) => item.personId === 'koa'), false);
  });

  it('lets followers see saved recipes and collections on a shared shelf', () => {
    const store = createStudio();
    saveProfile(store, { personId: 'cook', name: 'Cook', username: 'cook' });
    setCookShelf(store, 'cook', {
      saved: [{ id: 'jollof', title: 'Jollof Rice' }],
      hearted: [{ id: 'koki', title: 'Koki' }],
      collections: [{ id: 'weeknight', name: 'Weeknight', count: 3 }],
      share: true,
    });
    followHost(store, { followerId: 'ada', followerName: 'Ada', hostUsername: 'cook' }, true);
    const followerView = profileFor(store, 'cook', 'ada');
    assert.equal(followerView.saved[0].title, 'Jollof Rice');
    assert.equal(followerView.hearted[0].id, 'koki');
    assert.equal(followerView.collections[0].name, 'Weeknight');
    const stranger = profileFor(store, 'cook', 'stranger');
    assert.equal(stranger.saved[0].title, 'Jollof Rice');
    setCookShelf(store, 'cook', { share: false, saved: [{ id: 'jollof', title: 'Jollof Rice' }] });
    assert.deepEqual(profileFor(store, 'cook', 'ada').saved, []);
    assert.equal(profileFor(store, 'cook', 'cook').shareShelf, false);
  });

  it('follows one chef by username and matches a saved phone without showing it', () => {
    const store = createStudio();
    saveProfile(store, { personId: 'a1', name: 'Ama', username: 'ama', phone: '+1 (555) 010-2030' });
    saveProfile(store, { personId: 'a2', name: 'Ama', username: 'ama2', phone: '5559998888' });
    assert.throws(() => followHost(store, { followerId: 'ada', followerName: 'Ada', hostName: 'Ama' }, true), /username/);
    const followed = followHost(store, { followerId: 'ada', followerName: 'Ada', hostUsername: 'ama' }, true);
    assert.equal(followed.status, 'accepted');
    assert.equal(searchProfiles(store, 'ama', 'ada').find((item) => item.username === 'ama').youFollow, true);
    const matches = matchContacts(store, { phones: ['15550102030'], names: ['Ama'], personId: 'ada' });
    assert.equal(matches.find((item) => item.username === 'ama').matchedBy, 'phone');
    assert.equal(matches.find((item) => item.username === 'ama2').matchedBy, 'name');
    assert.equal(JSON.stringify(matches).includes('555'), false);
    assert.equal(profileFor(store, 'ama', 'ada').phone, undefined);
    assert.equal(profileFor(store, 'ama', 'a1').phone, '5550102030');
    followHost(store, { followerId: 'ada', followerName: 'Ada', hostUsername: 'ama' }, false);
    assert.equal(searchProfiles(store, 'ama', 'ada').find((item) => item.username === 'ama').youFollow, false);
    const bare = createStudio();
    const followedAccount = followHost(bare, { followerId: 'ada', followerName: 'Ada', hostUsername: 'bishop2626' }, true, [{ id: 'bishop', name: 'Bishop', username: 'bishop2626' }]);
    assert.equal(followedAccount.status, 'accepted');
    assert.equal(followedAccount.username, 'bishop2626');
    assert.equal(profileFor(bare, 'bishop2626', 'ada').youFollow, true);
    assert.equal(profileFor(bare, 'bishop2626', 'ada').followerCount, 1);
    assert.equal(profileFor(bare, 'bishop2626', 'bishop').followers[0].name, 'Ada');
    removeFollower(bare, 'bishop', 'ada');
    assert.equal(profileFor(bare, 'bishop2626', 'bishop').followerCount, 0);
    assert.equal(matchContacts(store, { phones: ['123'], names: ['Z'] }).length, 0);
  });

  it('gives a public watcher a subscribe-only grant and ends without recording', () => {
    const store = createStudio();
    const session = host(store);
    const watch = mediaGrant(store, session.code, { watch: true, watchId: 'w1' });
    assert.equal(watch.publish, false);
    assert.equal(watch.subscribe, true);
    assert.equal(watch.name, 'Watcher');
    const joined = mediaGrant(store, session.code, { personId: 'host-1', watch: true, watchId: 'host-1' });
    assert.equal(joined.identity, 'host-1');
    assert.equal(joined.name, 'Ama');
    assert.equal(joined.publish, true);
    for (const [personId, name] of [['koa', 'Koa'], ['bo', 'Bo']]) saveProfile(store, { personId, name, username: personId, bio: '', isPrivate: false });
    invitePerson(store, session.code, 'host-1', 'Koa', 'viewer');
    assert.equal(session.invites.find((item) => item.name === 'Koa').role, 'viewer');
    assert.throws(() => invitePerson(store, session.code, 'host-1', 'Koa', 'cohost'), /invite to join/);
    invitePerson(store, session.code, 'host-1', 'Bo', 'cohost');
    assert.throws(() => invitePerson(store, session.code, 'host-1', 'Bo', 'viewer'), /co-host invite/);
    endSession(store, session.code, 'host-1');
    assert.equal(session.status, 'ended');
    assert.equal(session.recording, false);
    assert.equal(session.people.every((item) => item.onStage === false), true);
  });
});
