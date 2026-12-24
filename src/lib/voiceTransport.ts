import { awaitVoiceStartup, localOfferSdp } from '../../shared/voice-startup';
import { mediaDevices, RTCPeerConnection, RTCSessionDescription } from '@livekit/react-native-webrtc';
import { registerGlobals } from '@livekit/react-native';
import { acquireNativeAudio } from './nativeAudioSession';
import type { VoiceOptions, VoiceTransport } from './voiceTypes';

export async function createVoiceTransport(options: VoiceOptions): Promise<VoiceTransport> {
  registerGlobals();
  let stream: Awaited<ReturnType<typeof mediaDevices.getUserMedia>> | undefined;
  let peer: RTCPeerConnection | undefined;
  let channel: ReturnType<RTCPeerConnection['createDataChannel']> | undefined;
  let releaseAudio: (() => void) | undefined;
  let closed = false;
  let disconnectTimer: ReturnType<typeof setTimeout> | undefined;

  const close = () => {
    if (closed) return;
    closed = true;
    clearTimeout(disconnectTimer);
    options.signal.removeEventListener('abort', close);
    stream?.getTracks().forEach((track) => track.stop());
    channel?.close();
    peer?.close();
    releaseAudio?.();
    options.onLevel(0);
  };

  options.signal.addEventListener('abort', close, { once: true });
  try {
    if (options.signal.aborted) throw Error('Voice was stopped.');
    releaseAudio = await awaitVoiceStartup(acquireNativeAudio(), options.signal, (release: () => void) => release());
    if (options.signal.aborted) {
      releaseAudio();
      throw Error('Voice was stopped.');
    }
    options.onEvent({ type: 'microphone.requesting' });
    const local = stream = await awaitVoiceStartup(
      mediaDevices.getUserMedia({ audio: true, video: false }),
      options.signal,
      (late: Awaited<ReturnType<typeof mediaDevices.getUserMedia>>) => late.getTracks().forEach(track => track.stop()),
      8000,
    );
    options.onEvent({ type: 'microphone.ready' });
    if (options.signal.aborted) {
      local.getTracks().forEach((track) => track.stop());
      throw Error('Voice was stopped.');
    }

    // Ask for permission before spending a network round trip on a session secret.
    // A denied or cancelled microphone never requests a provider session.
    const token = typeof options.token === 'function'
      ? await awaitVoiceStartup(options.token(), options.signal, () => undefined, 16000)
      : options.token;

    const connection = peer = new RTCPeerConnection({});
    connection.addEventListener('connectionstatechange', () => {
      if (closed) return;
      clearTimeout(disconnectTimer);
      if (connection.connectionState === 'failed') options.onState('failed');
      if (connection.connectionState === 'closed') options.onState('disconnected');
      if (connection.connectionState === 'disconnected') {
        disconnectTimer = setTimeout(() => {
          if (!closed && connection.connectionState === 'disconnected') options.onState('disconnected');
        }, 3000);
      }
    });
    local.getAudioTracks().forEach((track) => {
      track.addEventListener('ended', () => {
        if (!closed) options.onState('disconnected');
      });
      track.enabled = !options.initiallyMuted;
      connection.addTrack(track, local);
    });
    const events = channel = connection.createDataChannel('oai-events');
    events.addEventListener('message', (event) => {
      if (closed) return;
      try {
        const parsed = JSON.parse(String(event.data));
        options.onEvent(parsed);
        if (parsed.type === 'input_audio_buffer.speech_started') options.onLevel(0.7);
        if (parsed.type === 'input_audio_buffer.speech_stopped') options.onLevel(0);
      } catch { /* malformed data message */ }
    });

    const offer = await connection.createOffer({});
    await awaitVoiceStartup(connection.setLocalDescription(offer), options.signal, () => undefined, 4000);
    const sdp = await localOfferSdp(connection, options.signal, 2000);
    options.onEvent({ type: 'realtime.negotiating' });
    const response = await fetch('https://api.openai.com/v1/realtime/calls', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/sdp' },
      body: sdp,
      signal: options.signal,
    });
    if (!response.ok) throw Object.assign(Error('Live voice could not connect.'), { status: response.status });
    await connection.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp: await response.text() }));

    await new Promise<void>((resolve, reject) => {
      const finish = (error?: Error) => {
        clearTimeout(timeout);
        events.removeEventListener('open', ready);
        events.removeEventListener('close', failed);
        events.removeEventListener('error', failed);
        options.signal.removeEventListener('abort', failed);
        if (error) reject(error);
        else resolve();
      };
      const ready = () => finish();
      const failed = () => finish(Error('Live voice did not finish connecting.'));
      const timeout = setTimeout(failed, 8000);
      events.addEventListener('open', ready);
      events.addEventListener('close', failed);
      events.addEventListener('error', failed);
      options.signal.addEventListener('abort', failed, { once: true });
      if (options.signal.aborted || events.readyState === 'closed') failed();
      else if (events.readyState === 'open') ready();
    });

    events.addEventListener('close', () => { if (!closed) options.onState('disconnected'); });
    events.addEventListener('error', () => { if (!closed) options.onState('failed'); });
    const send = (event: unknown) => {
      if (events.readyState === 'open') events.send(JSON.stringify(event));
    };
    options.onState('connected');
    return {
      close,
      send,
      mute: (muted) => {
        local.getAudioTracks().forEach((track) => { track.enabled = !muted; });
        if (muted) send({ type: 'input_audio_buffer.clear' });
      },
    };
  } catch (error) {
    close();
    throw error;
  }
}
