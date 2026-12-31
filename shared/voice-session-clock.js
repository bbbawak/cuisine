// Voice-session rules that can be checked without a microphone.
// A connected clock is not evidence that a physical mic kept capturing.

export const VOICE_CAPTURE_MINUTES = [10, 20, 30];

export function playbackInterruptEvents() {
  return [
    { type: 'response.cancel' },
    { type: 'output_audio_buffer.clear' },
  ];
}

/**
 * Commands for one heard phrase. Speech start has no words yet, so it never
 * cuts playback. A rejected phrase leaves the current answer playing. An
 * admitted interruption cuts in once the transcript is in.
 */
export function commandsAfterTranscript({
  admitted = false,
  responseStartedForSpeech = false,
  earlierPlayback = false,
  providerCut = false,
} = {}) {
  if (admitted) return playbackInterruptEvents();
  if (responseStartedForSpeech && !earlierPlayback) return playbackInterruptEvents();
  // WebRTC drops audio already in the server buffer when speech starts, before
  // the words arrive. A rejected phrase speaks that answer again.
  if (providerCut && earlierPlayback) return [{ type: 'response.create', resume: true }];
  return [];
}

/**
 * Replay a voice-session event list. The browser transport only forwards
 * provider events; it never clears the audio buffer. With provider interrupt
 * enabled, speech_started clears playback before the transcript exists.
 */
export function traceVoicePlayback(events, {
  interruptResponse = false,
  createResponse = false,
  webrtcClearsBuffer = false,
  admit = () => false,
} = {}) {
  const trace = [];
  let playing = false;
  let responding = false;
  let earlierPlayback = false;
  let responseStartedForSpeech = false;
  let awaitingTranscript = false;
  let providerClearedBeforeTranscript = false;
  let clientCommands = [];
  for (const event of events) {
    const type = String(event?.type || '');
    if (type === 'input_audio_buffer.speech_started') {
      awaitingTranscript = true;
      responseStartedForSpeech = false;
      earlierPlayback = playing || responding;
      trace.push({ type, source: 'provider' });
      if (earlierPlayback && (interruptResponse || webrtcClearsBuffer)) {
        trace.push({ type: 'output_audio_buffer.cleared', source: 'provider' });
        if (interruptResponse) trace.push({ type: 'response.done', source: 'provider', status: 'cancelled' });
        providerClearedBeforeTranscript = true;
        playing = false;
        if (interruptResponse) responding = false;
      }
      continue;
    }
    if (type === 'input_audio_buffer.speech_stopped') {
      trace.push({ type, source: 'provider' });
      if (createResponse && !responding) {
        trace.push({ type: 'response.created', source: 'provider' });
        responding = true;
        responseStartedForSpeech = true;
      }
      continue;
    }
    trace.push({ type, source: event.source || 'provider', transcript: event.transcript || '' });
    if (type === 'response.created') {
      responding = true;
      if (awaitingTranscript) responseStartedForSpeech = true;
    } else if (type === 'output_audio_buffer.started') {
      playing = true;
    } else if (type === 'output_audio_buffer.cleared' || type === 'output_audio_buffer.stopped') {
      if (awaitingTranscript && !clientCommands.length) providerClearedBeforeTranscript = true;
      playing = false;
    } else if (type === 'response.done' || type === 'response.cancelled' || type === 'response.canceled') {
      responding = false;
    } else if (type === 'conversation.item.input_audio_transcription.completed') {
      const admitted = admit(String(event.transcript || ''));
      clientCommands = commandsAfterTranscript({
        admitted,
        responseStartedForSpeech,
        earlierPlayback,
        providerCut: providerClearedBeforeTranscript,
      });
      for (const command of clientCommands) trace.push({ ...command, source: 'client' });
      awaitingTranscript = false;
      responseStartedForSpeech = false;
    }
  }
  const clientCleared = clientCommands.some((command) => command.type === 'output_audio_buffer.clear');
  return {
    trace,
    browserCleared: false,
    providerClearedBeforeTranscript,
    clientCommands,
    playbackLeftIntact: !providerClearedBeforeTranscript && !clientCleared,
  };
}

export function acceptTranscript(seen, id, text) {
  const said = String(text || '').trim();
  if (!said) return { accept: false, reason: 'empty' };
  if (id && seen?.has?.(id)) return { accept: false, reason: 'duplicate' };
  return { accept: true, reason: 'new' };
}

/**
 * Chloe speaks English, French or Haitian Creole, all in Latin script. The speech model
 * sometimes writes a short mumble or room noise in another script ("Угу, ок..") even when
 * pinned to English. A short transcript with no Latin letters is noise, not a request,
 * except a Senegalese dish name the model spelled in Cyrillic, which Chloe asks about.
 */
export function foreignScriptNoise(text, { cuisine = '' } = {}) {
  const said = String(text || '').trim();
  if (!said || /\p{Script=Latin}/u.test(said)) return false;
  if (!/\p{L}/u.test(said)) return false;
  if (said.split(/\s+/).length > 4) return false;
  if (/\p{Script=Cyrillic}/u.test(said) && /senegal/i.test(String(cuisine))) return false;
  return true;
}

/**
 * The transcriber sometimes formats a spoken ZIP code as money or a thousands number
 * ("near $30,303?"). After a location word, turn a five-digit amount back into a ZIP.
 */
export function normalizeSpokenZip(text) {
  return String(text || '').replace(
    /\b(near|in|around|at|zip(?: code)?|code|is)(\s+)\$?(\d{2}),?(\d{3})(?:\.00)?(?![\d,])/gi,
    (_, word, space, a, b) => `${word}${space}${a}${b}`,
  );
}

/** Our client does not close capture because eight minutes elapsed. */
export function voiceCaptureStillOpen({ trackEnded = false, connectionState = 'connected' } = {}) {
  if (trackEnded) return false;
  if (connectionState === 'failed' || connectionState === 'disconnected' || connectionState === 'closed') return false;
  return connectionState === 'connected';
}
