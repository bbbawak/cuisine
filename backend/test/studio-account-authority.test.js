import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { fitTimedLines, timelineSeconds } from '../../shared/studio-facts.js';
import assert from 'node:assert/strict';
import {createStudio,createSession,saveProfile,invitePerson,joinSession,acceptInvite,declineInvite,blockPerson,mediaGrant,present,inbox} from '../studio.js';
const adult={adult:true,conduct:true};
function setup(visibility='invite'){
 const store=createStudio();
 for(const [id,name,username] of [['a','Same name','qa_a'],['f','Same name','qa_f']])saveProfile(store,{personId:id,name,username,bio:'',isPrivate:false});
 const session=createSession(store,{hostId:'host',hostName:'Host',title:'QA room',recipeId:'miso',...adult,visibility,goLive:true});
 return {store,session};
}
describe('live room account authority',()=>{
 it('binds moderator invitations to the selected account, not duplicate display names',()=>{const {store,session}=setup();invitePerson(store,session.code,'host','@qa_a','moderator');assert.equal(session.invites[0].personId,'a');assert.throws(()=>joinSession(store,session.code,{personId:'f',name:'Same name',...adult}),/not open|invite only/);assert.throws(()=>acceptInvite(store,session.code,{personId:'f',name:'Same name',...adult}),/no invitation/i);assert.throws(()=>declineInvite(store,session.code,{personId:'f',name:'Same name',...adult}),/no invitation/i);assert.equal(inbox(store,{personId:'f',name:'Same name'}).invites.length,0);const owner=joinSession(store,session.code,{personId:'a',name:'Renamed A',...adult});assert.equal(owner.role,'moderator');assert.equal(owner.moderate,true);});
 it('rejects ambiguous names and requires old name-only invitations to be reissued',()=>{const {store,session}=setup();assert.throws(()=>invitePerson(store,session.code,'host','Same name','cohost'),/username|account/i);session.invites.push({name:'Same name',role:'moderator',status:'invited'});assert.throws(()=>acceptInvite(store,session.code,{personId:'a',name:'Same name',...adult}),/no invitation/i);assert.throws(()=>present(store,session.code,{personId:'f',name:'Same name'}),/not open/);});
 it('keeps a blocked account out after a name change and denies watcher grants',()=>{const {store,session}=setup('public');joinSession(store,session.code,{personId:'f',name:'Same name',...adult});blockPerson(store,session.code,'host','Same name');assert.throws(()=>joinSession(store,session.code,{personId:'f',name:'Changed name',...adult}),/blocked/);assert.throws(()=>mediaGrant(store,session.code,{watch:true,watchId:'f'}),/cannot join/);assert.throws(()=>present(store,session.code,{personId:'f',name:'Changed name'}),/not open/);});
 it('cannot consume an invitation when the invitee has been blocked',()=>{const {store,session}=setup('public');invitePerson(store,session.code,'host','@qa_a','cohost');joinSession(store,session.code,{personId:'a',name:'Same name',...adult});blockPerson(store,session.code,'host','Same name');session.invites[0].status='invited';assert.throws(()=>acceptInvite(store,session.code,{personId:'a',name:'Changed',...adult}),/blocked/);});
 it('does not let a viewer block the host or grant moderator access',()=>{const {store,session}=setup('public');joinSession(store,session.code,{personId:'f',name:'Viewer',...adult});assert.throws(()=>blockPerson(store,session.code,'f','Host'),/Only a host/);assert.throws(()=>invitePerson(store,session.code,'f','@qa_a','moderator'),/Only the host/);});
 it('does not inherit another account’s follower-room access through a shared name',()=>{const {store,session}=setup('followers');store.follows.push({followerId:'a',followerName:'Same name',hostId:'host',hostName:'Host',status:'accepted'});assert.throws(()=>joinSession(store,session.code,{personId:'f',name:'Same name',...adult}),/followers|not open/);assert.throws(()=>mediaGrant(store,session.code,{personId:'f',name:'Same name',watch:true,watchId:'f'}),/not public/);assert.throws(()=>present(store,session.code,{personId:'f',name:'Same name'}),/not open/);assert.equal(joinSession(store,session.code,{personId:'a',name:'Renamed A',...adult}).id,'a');});
 it('fails closed on name-only follower relationships for a private room',()=>{const {store,session}=setup('followers');store.follows.push({followerId:'a',followerName:'Same name',hostName:'Host',status:'accepted'});assert.throws(()=>joinSession(store,session.code,{personId:'a',name:'Same name',...adult}),/followers|not open/);});
 it('blocks exactly the selected account when display names are shared',()=>{const {store,session}=setup('public');joinSession(store,session.code,{personId:'a',name:'Same name',...adult});joinSession(store,session.code,{personId:'f',name:'Same name',...adult});assert.throws(()=>blockPerson(store,session.code,'host','Same name'),/one account/);blockPerson(store,session.code,'host','Same name','f');assert.throws(()=>mediaGrant(store,session.code,{personId:'f'}),/cannot join/);assert.equal(mediaGrant(store,session.code,{personId:'a'}).subscribe,true);});

 it('does not let a host accidentally replace their own host role through an invitation',()=>{const {store,session}=setup('public');assert.throws(()=>invitePerson(store,session.code,'host','Host','cohost'),/already host/);assert.equal(session.people.find(item=>item.id==='host').role,'host');});

});

describe('Studio draft account switching', () => {
  // Run the actual screen restore with deterministic IndexedDB completion.
  const screen = fs.readFileSync(new URL('../../src/features/studio/CookingVideoScreen.tsx', import.meta.url), 'utf8');
  const restore = screen.slice(screen.indexOf('  async function loadDraft()'), screen.indexOf('  async function sendClip('));
  const compiled = ts.transpileModule(`${restore}\nmodule.exports = loadDraft;`, {
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
  }).outputText;

  async function restoreWhileSwitching(nextOwner, savedSnapshot = {}) {
    const writes = [];
    const restored = {};
    let objectUrl = 0;
    const you = { current: { id: 'alice' } };
    let storedOwner = { id: 'alice', username: 'alice' };
    const saved = { clips: [{ id: 'alice-private-clip', file: {}, url: '' }], labels: [], recipe: { id: 'alice-private-recipe' }, ...savedSnapshot };
    const context = {
      module: { exports: null }, Platform: { OS: 'web' }, you,
      studioYou: async () => storedOwner,
      clipsRef: { current: [{ url: 'blob:current' }] },
      URL: { revokeObjectURL: () => writes.push('revoke'), createObjectURL: () => `blob:restored-${++objectUrl}` },
      EMPTY_CRAFT: {}, STUDIO_TEMPLATES: ['Quick Recipe'],
      chefApi: { recipe: async () => ({ recipe: saved.recipe }) },
      draftDb: async () => ({
        close() {},
        transaction: () => ({
          objectStore: () => ({ get: () => {
            const request = { result: saved, onsuccess: null, onerror: null };
            queueMicrotask(() => {
              storedOwner = nextOwner;
              request.onsuccess();
            });
            return request;
          } }),
        }),
      }),
    };
    for (const key of ['setStatus', 'setClips', 'setMealTags', 'setCuisineTag', 'setCookingMinutes', 'setQuestions', 'setLabels', 'setCraft', 'setSkipped', 'setRecipe', 'setCaption', 'setTemplate', 'setAudience', 'setStage', 'setPreviousClips', 'setPreviousAnnotations']) {
      context[key] = value => { writes.push(key); restored[key] = value; };
    }
    vm.runInNewContext(compiled, context);
    await context.module.exports();
    return { writes, restored };
  }

  it('does not restore a previous account’s draft after an account change during the read', async () => {
    assert.deepEqual((await restoreWhileSwitching({ id: 'bob', username: 'bob' })).writes, ['setPreviousClips', 'setPreviousAnnotations', 'setStatus']);
  });

  it('does not restore a draft after logout changes the stored guest identity', async () => {
    assert.deepEqual((await restoreWhileSwitching({ id: 'guest-after-logout', username: '' })).writes, ['setPreviousClips', 'setPreviousAnnotations', 'setStatus']);
  });

  it('loads legacy clip undo with fresh URLs and no invented annotations', async () => {
    const file = { source: 'legacy-blob' };
    const { restored } = await restoreWhileSwitching({ id: 'alice', username: 'alice' }, {
      undo: [{ id: 'legacy', file, url: 'blob:expired' }],
    });
    assert.equal(restored.setPreviousAnnotations, null);
    assert.equal(restored.setPreviousClips[0].file, file);
    assert.match(restored.setPreviousClips[0].url, /^blob:restored-/);
    assert.notEqual(restored.setPreviousClips[0].url, 'blob:expired');
  });

  it('restores persisted annotation undo together with its source clips', async () => {
    const snapshot = { labels: [{ text: 'Sauce', start: 8, end: 10 }], captions: [{ text: 'Keep stirring', start: 8, end: 10 }] };
    const { restored } = await restoreWhileSwitching({ id: 'alice', username: 'alice' }, {
      undo: [{ id: 'legacy', file: {}, url: 'blob:expired' }], undoAnnotations: snapshot,
    });
    assert.equal(restored.setPreviousAnnotations.labels, snapshot.labels);
    assert.equal(restored.setPreviousAnnotations.captions, snapshot.captions);
  });

  it('still restores the current owner’s draft', async () => {
    const { writes } = await restoreWhileSwitching({ id: 'alice', username: 'alice' });
    assert.ok(writes.includes('setClips'));
    assert.ok(writes.includes('setRecipe'));
    assert.ok(writes.includes('setStage'));
  });
});

describe('Studio clip undo annotation integrity', () => {
  it('restores labels and captions when undo restores a deleted clip', () => {
    const screen = fs.readFileSync(new URL('../../src/features/studio/CookingVideoScreen.tsx', import.meta.url), 'utf8');
    const helperStart = screen.indexOf('  function rememberClipEdit(');
    const mutationStart = helperStart >= 0 ? helperStart : screen.indexOf('  function move(');
    const mutations = screen.slice(mutationStart, screen.indexOf('  function splitSelected('));
    const inlineUndo = screen.slice(screen.indexOf('{previousClips?<Pressable')).match(/onPress=\{(\(\)=>\{.*?\})\}/)?.[1];
    const undo = helperStart >= 0 ? 'undoClipEdit' : inlineUndo;
    assert.ok(undo, 'Undo clip edit must have an executable handler');
    const compiled = ts.transpileModule(`${mutations}\nmodule.exports = { removeClip, undo: ${undo} };`, {
      compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
    }).outputText;
    const clipA = { id: 'a', start: 0, end: 5, file: { source: 'a' } };
    const clipB = { id: 'b', start: 0, end: 5, file: { source: 'b' } };
    const label = { text: 'Stir the sauce', kind: 'step', start: 8, end: 10 };
    const caption = { text: 'Keep stirring', start: 8, end: 10 };
    const context = {
      module: { exports: null }, clips: [clipA, clipB], labels: [label],
      craft: { captions: [caption] }, previousClips: null, previousAnnotations: null,
      exported: '/api/media/videos/previous.mp4',
      timelineSeconds, fitTimedLines,
    };
    for (const [setter, key] of [['setClips', 'clips'], ['setLabels', 'labels'], ['setCraft', 'craft'], ['setPreviousClips', 'previousClips'], ['setPreviousAnnotations', 'previousAnnotations'], ['setExported', 'exported']]) {
      context[setter] = value => { context[key] = typeof value === 'function' ? value(context[key]) : value; };
    }
    vm.runInNewContext(compiled, context);
    context.module.exports.removeClip('b');
    assert.equal(context.labels.length, 0);
    assert.equal(context.craft.captions.length, 0);
    context.module.exports.undo();
    assert.equal(context.clips.length, 2);
    assert.equal(context.clips[1].file, clipB.file, 'Undo preserves the original source blob reference');
    assert.equal(context.labels.length, 1, 'Undo must restore labels discarded by the clip edit');
    assert.equal(context.labels[0].text, label.text);
    assert.equal(context.craft.captions.length, 1, 'Undo must restore speech captions discarded by the clip edit');
    assert.equal(context.craft.captions[0].end, 10);
  });
});


describe('Studio mounted account privacy guard', () => {
  async function mounted(nextOwner, event = { type: 'focus' }, cleanupEarly = false) {
    const screen = fs.readFileSync(new URL('../../src/features/studio/CookingVideoScreen.tsx', import.meta.url), 'utf8');
    const start = screen.indexOf('  // A different tab can change the account');
    const source = start < 0 ? '' : screen.slice(start, screen.indexOf('  useEffect(() => { if (!params.recipe)', start));
    const listeners = new Map();
    const redirects = [];
    const you = { current: { id: 'alice' } };
    let cleanup;
    let reads = 0;
    vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText, {
      Platform: { OS: 'web' }, you,
      studioYou: async () => { reads++; return nextOwner; },
      accountChanged: (a, b) => String(a || '') !== String(b || ''),
      useEffect: callback => { cleanup = callback(); },
      setSignedIn: () => {}, router: { replace: path => redirects.push(path) },
      window: { addEventListener: (name, handler) => listeners.set(name, handler), removeEventListener: name => listeners.delete(name) },
    });
    listeners.get(event.type)?.(event);
    if (cleanupEarly) cleanup?.();
    await new Promise(resolve => setImmediate(resolve));
    return { redirects, you, reads, listeners, cleanup };
  }
  it('closes the previous owner editor when focus detects another account', async () => {
    const result = await mounted({ id: 'bob' });
    assert.deepEqual(result.redirects, ['/home']);
    assert.equal(result.you.current, null);
  });
  it('closes the previous owner editor on logout in another tab', async () => {
    assert.deepEqual((await mounted({ id: 'guest', username: '' }, { type: 'storage', key: 'chefbuddy.studioYou' })).redirects, ['/home']);
  });
  it('preserves same-account profile edits and ignores unrelated storage', async () => {
    assert.deepEqual((await mounted({ id: 'alice', name: 'New name' })).redirects, []);
    assert.equal((await mounted({ id: 'bob' }, { type: 'storage', key: 'unrelated' })).reads, 0);
  });
  it('ignores a late account read after the editor unmounts', async () => {
    const result = await mounted({ id: 'bob' }, { type: 'focus' }, true);
    assert.deepEqual(result.redirects, []);
    assert.equal(result.listeners.size, 0);
  });
});
