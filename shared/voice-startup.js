// Browsers may leave a microphone permission request, or ICE gathering, pending.
// Stop waiting on cancellation or a deadline, and release a resource that arrives late.
/**
 * @template T
 * @param {Promise<T>} pending
 * @param {AbortSignal} signal
 * @param {(value: T) => void} [release]
 * @param {number} [timeoutMs]
 * @returns {Promise<T>}
 */
export function awaitVoiceStartup(pending, signal, release = () => {}, timeoutMs = 0) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const stop = () => {
      settled = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
    };
    const onAbort = () => {
      if (settled) return;
      stop();
      reject(Object.assign(new Error('Voice setup was cancelled.'), { name: 'AbortError' }));
    };
    const onTimeout = () => {
      if (settled) return;
      stop();
      reject(Object.assign(new Error('Voice setup timed out.'), { name: 'TimeoutError' }));
    };
    const timer = timeoutMs > 0 ? setTimeout(onTimeout, timeoutMs) : undefined;
    signal.addEventListener('abort', onAbort, { once: true });
    if (signal.aborted) onAbort();
    Promise.resolve(pending).then(value => {
      if (settled) {
        try { release(value); } catch { /* the setup was already cancelled */ }
        return;
      }
      stop();
      resolve(value);
    }, error => {
      if (settled) return;
      stop();
      reject(error);
    });
  });
}

// The realtime call is one offer/answer. Send the description after local candidates exist,
// and do not wait forever on a network that never finishes gathering.
/**
 * @param {{ iceGatheringState?: string, localDescription?: { sdp?: string } | null, currentLocalDescription?: { sdp?: string } | null, addEventListener?: Function, removeEventListener?: Function, onicegatheringstatechange?: ((event: Event) => void) | null }} peer
 * @param {AbortSignal} signal
 * @param {number} [timeoutMs]
 * @returns {Promise<string>}
 */
export function localOfferSdp(peer, signal, timeoutMs = 2000) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const sdp = () => String(peer.localDescription?.sdp || peer.currentLocalDescription?.sdp || '');
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (typeof peer.removeEventListener === 'function') peer.removeEventListener('icegatheringstatechange', check);
      if (peer.onicegatheringstatechange === check) peer.onicegatheringstatechange = null;
      signal.removeEventListener('abort', onAbort);
      if (error) reject(error);
      else resolve(value);
    };
    const check = () => {
      if (peer.iceGatheringState === 'complete' && sdp()) finish(null, sdp());
    };
    const onAbort = () => finish(Object.assign(new Error('Voice setup was cancelled.'), { name: 'AbortError' }));
    const timer = setTimeout(() => {
      const value = sdp();
      if (value) finish(null, value);
      else finish(Object.assign(new Error('Voice setup timed out.'), { name: 'TimeoutError' }));
    }, timeoutMs);
    if (typeof peer.addEventListener === 'function') peer.addEventListener('icegatheringstatechange', check);
    else peer.onicegatheringstatechange = check;
    signal.addEventListener('abort', onAbort, { once: true });
    if (signal.aborted) onAbort();
    else check();
  });
}

// A browser may keep WebRTC connected after the operating system silences the microphone.
export function watchMicrophoneTrack(track, onUnavailable, graceMs = 5000) {
  let timer;
  let active = true;
  const cancel = () => clearTimeout(timer);
  const unavailable = () => {
    if (!active) return;
    dispose();
    onUnavailable();
  };
  const muted = () => {
    cancel();
    timer = setTimeout(() => {
      if (track.muted && track.enabled) unavailable();
    }, graceMs);
  };
  function dispose() {
    active = false;
    cancel();
    track.removeEventListener('mute', muted);
    track.removeEventListener('unmute', cancel);
    track.removeEventListener('ended', unavailable);
  }
  track.addEventListener('mute', muted);
  track.addEventListener('unmute', cancel);
  track.addEventListener('ended', unavailable);
  if (track.readyState === 'ended') unavailable();
  else if (track.muted) muted();
  return dispose;
}
