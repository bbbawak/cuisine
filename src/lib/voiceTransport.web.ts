import { awaitVoiceStartup, localOfferSdp, watchMicrophoneTrack } from '../../shared/voice-startup';
import { VoiceOptions, VoiceTransport } from './voiceTypes';

export async function createVoiceTransport(options: VoiceOptions): Promise<VoiceTransport> {
  let stream: MediaStream | undefined;
  let pc: RTCPeerConnection | undefined;
  let audio: HTMLAudioElement | undefined;
  let audioContext: AudioContext | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  let channel: RTCDataChannel | undefined;
  let closed = false;
  const trackObservers: (() => void)[] = [];
  let disconnectTimer: ReturnType<typeof setTimeout> | undefined;

  const close = () => {
    if (closed) return;
    closed = true;
    clearTimeout(disconnectTimer);
    options.signal.removeEventListener('abort', close);
    if (timer) clearInterval(timer);
    trackObservers.forEach(dispose => dispose());
    stream?.getTracks().forEach(track => track.stop());
    channel?.close();
    pc?.close();
    if (audio) {
      audio.pause();
      audio.srcObject = null;
      audio.remove();
    }
    void audioContext?.close().catch(() => undefined);
    options.onLevel(0);
  };
  options.signal.addEventListener('abort', close, { once: true });

  try {
    if (options.signal.aborted) throw Object.assign(new Error('Voice setup was cancelled.'), { name: 'AbortError' });
    if (!navigator.mediaDevices?.getUserMedia) throw Error('Open Cuisine on HTTPS or localhost to use the microphone.');
    options.onEvent({ type: 'microphone.requesting' });
    const capture = navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      .catch(error => {
        const name = String((error as { name?: string })?.name || '');
        if (name !== 'OverconstrainedError' && name !== 'ConstraintError') throw error;
        return navigator.mediaDevices.getUserMedia({ audio: true });
      });
    stream = await awaitVoiceStartup(capture, options.signal, (late: MediaStream) => late.getTracks().forEach(track => track.stop()), 30000);
    if (options.signal.aborted) {
      stream.getTracks().forEach(track => track.stop());
      throw Object.assign(new Error('Voice setup was cancelled.'), { name: 'AbortError' });
    }
    // Keep the input disabled while waiting for the remote connection.
    if (options.initiallyMuted) stream.getAudioTracks().forEach(track => { track.enabled = false; });
    options.onEvent({ type: 'microphone.ready' });

    // Ask for permission before spending a network round trip on a session secret.
    // A denied or cancelled microphone never requests a provider session.
    const token = typeof options.token === 'function'
      ? await awaitVoiceStartup(options.token(), options.signal, () => undefined, 16000)
      : options.token;

    if (typeof AudioContext !== 'undefined') {
      try {
        audioContext = new AudioContext();
        void audioContext.resume().catch(() => undefined);
        const analyser = audioContext.createAnalyser();
        analyser.fftSize = 256;
        audioContext.createMediaStreamSource(stream).connect(analyser);
        const samples = new Uint8Array(analyser.frequencyBinCount);
        const exact = new Float32Array(analyser.fftSize);
        // A live microphone always carries some noise. Exact digital zeros for 8 s of
        // enabled, running capture mean the browser picked a dead or virtual input.
        let silentTicks = 0;
        let silentReported = false;
        timer = setInterval(() => {
          analyser.getByteTimeDomainData(samples);
          const level = Math.sqrt(samples.reduce((sum, value) => sum + ((value - 128) / 128) ** 2, 0) / samples.length);
          options.onLevel(Math.min(1, level * 5));
          const track = stream?.getAudioTracks()[0];
          if (!track?.enabled || audioContext?.state !== 'running') return;
          analyser.getFloatTimeDomainData(exact);
          let peak = 0;
          for (const value of exact) peak = Math.max(peak, Math.abs(value));
          if (peak > 1e-6) {
            silentTicks = 0;
            if (silentReported) {
              silentReported = false;
              options.onEvent({ type: 'microphone.sound' });
            }
          } else if (++silentTicks === 80 && !silentReported) {
            silentReported = true;
            options.onEvent({ type: 'microphone.silent', device: track.label || '' });
          }
        }, 100);
      } catch {
        // The level indicator is optional; audio capture can still proceed.
      }
    }

    audio = document.createElement('audio');
    audio.autoplay = true;
    audio.setAttribute('playsinline', '');
    audio.hidden = true;
    document.body.appendChild(audio);
    const peer = pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
    peer.ontrack = event => {
      if (audio && !closed) {
        audio.srcObject = event.streams[0] || new MediaStream([event.track]);
        void audio.play().catch(() => options.onEvent({ type: 'playback.blocked' }));
      }
    };
    stream.getAudioTracks().forEach(track => {
      track.enabled = !options.initiallyMuted;
      trackObservers.push(watchMicrophoneTrack(track, () => {
        if (!closed) {
          options.onEvent({ type: 'microphone.interrupted' });
          options.onState('disconnected');
        }
      }));
      peer.addTrack(track, stream!);
    });
    const events = channel = peer.createDataChannel('oai-events');
    events.onmessage = event => {
      try { options.onEvent(JSON.parse(event.data)); } catch { /* malformed data message */ }
    };
    peer.onconnectionstatechange = () => {
      if (closed) return;
      clearTimeout(disconnectTimer);
      if (peer.connectionState === 'failed') options.onState('failed');
      if (peer.connectionState === 'closed') options.onState('disconnected');
      if (peer.connectionState === 'disconnected') {
        disconnectTimer = setTimeout(() => {
          if (!closed && peer.connectionState === 'disconnected') options.onState('disconnected');
        }, 3000);
      }
    };

    const offer = await peer.createOffer();
    await awaitVoiceStartup(peer.setLocalDescription(offer), options.signal, () => undefined, 4000);
    const sdp = await localOfferSdp(peer, options.signal, 2000);
    options.onEvent({ type: 'realtime.negotiating' });
    const response = await awaitVoiceStartup(fetch('https://api.openai.com/v1/realtime/calls', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/sdp' },
      body: sdp,
      signal: options.signal,
    }), options.signal, () => undefined, 15000);
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw Object.assign(Error('The live voice connection could not be established.'), { status: response.status, detail });
    }
    const answer = await awaitVoiceStartup(response.text(), options.signal, () => undefined, 4000);
    await awaitVoiceStartup(peer.setRemoteDescription({ type: 'answer', sdp: answer }), options.signal, () => undefined, 4000);

    await new Promise<void>((resolve, reject) => {
      const finish = (error?: Error) => {
        clearTimeout(timeout);
        events.removeEventListener('open', ready);
        events.removeEventListener('close', failed);
        events.removeEventListener('error', failed);
        peer.removeEventListener('connectionstatechange', checkPeer);
        options.signal.removeEventListener('abort', failed);
        if (error) reject(error);
        else resolve();
      };
      const ready = () => finish();
      const failed = () => finish(Error('Live voice did not finish connecting.'));
      const checkPeer = () => {
        if (peer.connectionState === 'failed' || peer.connectionState === 'closed') failed();
      };
      const timeout = setTimeout(failed, 8000);
      events.addEventListener('open', ready);
      events.addEventListener('close', failed);
      events.addEventListener('error', failed);
      peer.addEventListener('connectionstatechange', checkPeer);
      options.signal.addEventListener('abort', failed, { once: true });
      if (options.signal.aborted || events.readyState === 'closed') failed();
      else if (events.readyState === 'open') ready();
      else checkPeer();
    });
    events.onclose = () => { if (!closed) options.onState('disconnected'); };
    events.onerror = () => { if (!closed) options.onState('failed'); };
    options.onState('connected');
    return {
      close,
      resumeAudio: async () => {
        if (audio?.srcObject) await audio.play();
        void audioContext?.resume().catch(() => undefined);
      },
      mute: muted => {
        stream?.getAudioTracks().forEach(track => { track.enabled = !muted; });
        if (muted && channel?.readyState === 'open') channel.send(JSON.stringify({ type: 'input_audio_buffer.clear' }));
      },
      send: event => { if (channel?.readyState === 'open') channel.send(JSON.stringify(event)); },
    };
  } catch (error) {
    close();
    throw error;
  }
}
