'use strict';
// Network-free regression of the real web transport. Run: node --test scripts/voice-transport-startup.test.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const { test } = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

async function fixture(getUserMedia, controller = new AbortController()) {
  const file = path.resolve(__dirname, '../src/lib/voiceTransport.web.ts');
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const log = [];
  const exports = {};
  const nativeRequire = createRequire(file);
  const startup = await import('../shared/voice-startup.js');
  const track = Object.assign(new EventTarget(), { enabled: true, stop: () => log.push('mic.stopped') });
  const stream = { getTracks: () => [track], getAudioTracks: () => [track] };
  class Peer extends EventTarget {
    connectionState = 'connected';
    iceGatheringState = 'complete';
    createDataChannel() {
      return Object.assign(new EventTarget(), { readyState: 'open', close: () => {}, send: () => {} });
    }
    addTrack() { log.push('peer.track'); }
    async createOffer() { return { type: 'offer', sdp: 'sample-sdp' }; }
    async setLocalDescription(x) { this.localDescription = x; }
    async setRemoteDescription(x) { assert.equal(x.sdp, 'sample-answer'); }
    close() {}
  }
  vm.runInNewContext(js, {
    exports,
    require(name) { return name === '../../shared/voice-startup' ? startup : nativeRequire(name); },
    navigator: { mediaDevices: { getUserMedia: () => getUserMedia(stream) } },
    document: { createElement: () => ({ setAttribute() {}, pause() {}, remove() {} }), body: { appendChild() {} } },
    RTCPeerConnection: Peer,
    fetch: async (_url, options) => {
      log.push('sdp.negotiated');
      assert.equal(options.headers.Authorization, 'Bearer fixture');
      return { ok: true, text: async () => 'sample-answer' };
    },
    setTimeout, clearTimeout, setInterval, clearInterval,
  }, { filename: file });
  return { track, log, start(token) {
    return exports.createVoiceTransport({ token, initiallyMuted: true, signal: controller.signal,
      onLevel() {}, onEvent: ({ type }) => log.push(type), onState: state => log.push(state) });
  } };
}

test('a successful live connection gets consent before requesting a secret or negotiating', async () => {
  let resolveMic;
  const f = await fixture(stream => new Promise(resolve => { resolveMic = () => resolve(stream); }));
  const result = f.start(async () => {
    f.log.push('secret.requested');
    assert.equal(f.track.enabled, false);
    return 'fixture';
  });
  assert.deepEqual(f.log, ['microphone.requesting']);
  resolveMic();
  const connection = await result;
  assert.deepEqual(f.log, ['microphone.requesting', 'microphone.ready', 'secret.requested',
    'peer.track', 'realtime.negotiating', 'sdp.negotiated', 'connected']);
  connection.mute(false);
  assert.equal(f.track.enabled, true);
  connection.close();
  assert.equal(f.log.at(-1), 'mic.stopped');
});

test('microphone denial must not mint a token or send SDP', async () => {
  const f = await fixture(async () => { throw Object.assign(new Error('Denied'), { name: 'NotAllowedError' }); });
  await assert.rejects(f.start(async () => { assert.fail('provider credential must not be requested'); }), { name: 'NotAllowedError' });
  assert.deepEqual(f.log, ['microphone.requesting']);
});

test('cancelling while the session token is pending stops the microphone and never sends SDP', async () => {
  const controller = new AbortController();
  const f = await fixture(async stream => stream, controller);
  let requested;
  const reached = new Promise(resolve => { requested = resolve; });
  const result = f.start(() => { requested(); return new Promise(() => {}); });
  await reached;
  controller.abort();
  await assert.rejects(result, { name: 'AbortError' });
  assert.deepEqual(f.log, ['microphone.requesting', 'microphone.ready', 'mic.stopped']);
});

test('backend rejection closes the captured mic without starting a peer session', async () => {
  const f = await fixture(async stream => stream);
  await assert.rejects(f.start(async () => { throw new Error('Service unavailable'); }), /Service unavailable/);
  assert.deepEqual(f.log, ['microphone.requesting', 'microphone.ready', 'mic.stopped']);
});
