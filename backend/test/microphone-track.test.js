import assert from 'node:assert/strict';
import { watchMicrophoneTrack } from '../../shared/voice-startup.js';

describe('browser microphone interruptions', () => {
  async function run(events, expected) {
    const track = Object.assign(new EventTarget(), { enabled: true, muted: false });
    let calls = 0;
    const dispose = watchMicrophoneTrack(track, () => calls++, 5);
    for (const event of events) {
      if (event === 'dispose') dispose();
      else {
        track.muted = event === 'mute';
        track.dispatchEvent(new Event(event));
      }
    }
    await new Promise(resolve => setTimeout(resolve, 15));
    assert.equal(calls, expected);
    dispose();
  }
  it('signals a sustained loss even if the peer connection stays up', () => run(['mute'], 1));
  it('tolerates transient OS muting', () => run(['mute', 'unmute'], 0));
  it('stops watching after the session closes', () => run(['mute', 'dispose'], 0));
  it('reports an ended track once', () => run(['mute', 'ended', 'ended'], 1));
});
