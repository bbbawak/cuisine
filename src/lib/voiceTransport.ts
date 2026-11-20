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

  const close = () => {
    if (closed) return;
    closed = true;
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
    releaseAudio = await acquireNativeAudio();
    if (options.signal.aborted) {
      releaseAudio();
      throw Error('Voice was stopped.');
    }
    const local = stream = await mediaDevices.getUserMedia({ audio: true, video: false });
    if (options.signal.aborted) {
      local.getTracks().forEach((track) => track.stop());
      throw Error('Voice was stopped.');
    }

    const connection = peer = new RTCPeerConnection({});
    connection.addEventListener('connectionstatechange', () => {
      if (closed) return;
      if (connection.connectionState === 'failed') options.onState('failed');
      if (connection.connectionState === 'closed') options.onState('disconnected');
    });
    local.getAudioTracks().forEach((track) => {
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
    await connection.setLocalDescription(offer);
    const response = await fetch('https://api.openai.com/v1/realtime/calls', {
      method: 'POST',
      headers: { Authorization: `Bearer ${options.token}`, 'Content-Type': 'application/sdp' },
      body: offer.sdp,
      signal: options.signal,
    });
    if (!response.ok) throw Object.assign(Error('Live voice could not connect.'), { status: response.status });
    await connection.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp: await response.text() }));

    await new Promise<void>((resolve, reject) => {
      const finish = (error?: Error) => {
        clearTimeout(timeout);
        events.removeEventListener('open', ready);
        events.removeEventListener('close', failed);
        options.signal.removeEventListener('abort', failed);
        if (error) reject(error);
        else resolve();
      };
      const ready = () => finish();
      const failed = () => finish(Error('Live voice did not finish connecting.'));
      const timeout = setTimeout(failed, 8000);
      events.addEventListener('open', ready);
      events.addEventListener('close', failed);
      options.signal.addEventListener('abort', failed, { once: true });
      if (options.signal.aborted || events.readyState === 'closed') failed();
      else if (events.readyState === 'open') ready();
    });

    events.addEventListener('close', () => { if (!closed) options.onState('disconnected'); });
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
