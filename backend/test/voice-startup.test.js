import assert from 'node:assert/strict';
import { awaitVoiceStartup, localOfferSdp } from '../../shared/voice-startup.js';

describe('Chloe microphone startup', () => {
  it('cancels while the browser permission prompt is still waiting and stops a late track', async () => {
    const controller = new AbortController();
    let grant;
    let stopped = 0;
    const microphone = new Promise(resolve => { grant = resolve; });
    const started = awaitVoiceStartup(microphone, controller.signal, track => track.stop());
    controller.abort();
    await assert.rejects(started, { name: 'AbortError' });
    grant({ stop: () => { stopped++; } });
    await Promise.resolve();
    assert.equal(stopped, 1);
  });

  it('stops waiting when microphone permission never returns and releases a late track', async () => {
    const { signal } = new AbortController();
    let grant;
    let stopped = 0;
    const started = awaitVoiceStartup(new Promise(resolve => { grant = resolve; }), signal, track => track.stop(), 20);
    await assert.rejects(started, { name: 'TimeoutError' });
    grant({ stop: () => { stopped++; } });
    await Promise.resolve();
    assert.equal(stopped, 1);
  });

  it('returns a captured device and preserves a browser permission error', async () => {
    const { signal } = new AbortController();
    const track = { id: 'test-mic' };
    assert.equal(await awaitVoiceStartup(Promise.resolve(track), signal), track);
    await assert.rejects(awaitVoiceStartup(Promise.reject(Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' })), signal), { name: 'NotAllowedError' });
  });

  it('sends the local offer once candidates are gathered and still sends a partial offer on a slow network', async () => {
    const { signal } = new AbortController();
    const peer = {
      iceGatheringState: 'gathering',
      localDescription: { sdp: 'v=0\r\noffer' },
      addEventListener(type, listener) { this.listener = listener; },
      removeEventListener() { this.listener = null; },
    };
    const pending = localOfferSdp(peer, signal, 1000);
    peer.iceGatheringState = 'complete';
    peer.localDescription = { sdp: 'v=0\r\noffer\r\na=candidate:1' };
    peer.listener();
    assert.equal(await pending, 'v=0\r\noffer\r\na=candidate:1');

    const slow = { iceGatheringState: 'gathering', localDescription: { sdp: 'v=0\r\npartial' }, addEventListener() {}, removeEventListener() {} };
    assert.equal(await localOfferSdp(slow, signal, 15), 'v=0\r\npartial');
  });

  it('cancels offer gathering without an SDP', async () => {
    const controller = new AbortController();
    const peer = { iceGatheringState: 'new', localDescription: null, addEventListener() {}, removeEventListener() {} };
    const pending = localOfferSdp(peer, controller.signal, 1000);
    controller.abort();
    await assert.rejects(pending, { name: 'AbortError' });
  });
});
