import { requestJson } from '@/lib/http';
import { getApiUrl } from '@/utils/api';

let current: HTMLAudioElement | null = null;
let playbackGeneration = -1;
let generation = 0;
let unlocked = false;
let shared: HTMLAudioElement | null = null;

/** True while ElevenLabs audio or browser speech is in flight. */
export function isEnglishVoiceActive() {
  if (typeof window !== 'undefined' && window.speechSynthesis?.speaking) return true;
  return Boolean(current && !current.paused);
}

/** Bump the speak generation so in-flight TTS abandons without starting a new clip. */
export function interruptEnglishVoice() {
  stopEnglishVoice();
}

/** Tiny silent MP3 — play during a tap so later Chloe audio is allowed. */
const SILENT_MP3 =
  // 0.15 s of real silence (ffmpeg, 22 kHz mono). The earlier clip was not valid MP3: it never unlocked audio,
  // and its late error event made the next ElevenLabs clip look broken, so Chloe fell back to the device voice.
  'data:audio/mpeg;base64,SUQzBAAAAAAAIlRTU0UAAAAOAAADTGF2ZjYxLjcuMTAwAAAAAAAAAAAAAAD/83DAAAAAAAAAAAAASW5mbwAAAA8AAAAIAAAD+gBHR0dHR0dHR0dHR0diYmJiYmJiYmJiYmJ8fHx8fHx8fHx8fHx8lpaWlpaWlpaWlpaWsbGxsbGxsbGxsbGxscvLy8vLy8vLy8vLy+Xl5eXl5eXl5eXl5eX///////////////8AAAAATGF2YzYxLjE5AAAAAAAAAAAAAAAAJALUAAAAAAAAA/rLK5WzAAAAAAAAAAAAAAAAAP/zQMQAAAADSAAAAABMQU1FMy4xMDBVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NCxFsAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NAxKQAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80LEowAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/80DEpAAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQsSjAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zQMSkAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NCxKMAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV';

export function stopEnglishVoice() {
  generation += 1;
  if (current) {
    try {
      current.pause();
      current.removeAttribute('src');
      current.load?.();
    } catch { /* gone */ }
    current = null;
  }
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    try { window.speechSynthesis.cancel(); } catch { /* gone */ }
  }
}

/**
 * Call from a user gesture (open Chloe, Sound on, mic, send) so browsers allow playback
 * after the ElevenLabs request returns.
 */
export function unlockEnglishVoice() {
  if (typeof window === 'undefined') return;
  try {
    window.speechSynthesis?.resume?.();
  } catch { /* ignore */ }
  try {
    if (!shared) shared = new Audio();
    shared.src = SILENT_MP3;
    const play = shared.play();
    if (play && typeof play.then === 'function') {
      play.then(() => {
        try { shared?.pause(); } catch { /* ignore */ }
        unlocked = true;
      }).catch(() => {
        unlocked = true;
      });
    } else {
      unlocked = true;
    }
  } catch {
    unlocked = true;
  }
}

function pickEnglishVoice() {
  if (typeof window === 'undefined' || !window.speechSynthesis) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  return voices.find((voice) => /^en(-|_)/i.test(voice.lang) && /google|samantha|karen|moira|female/i.test(voice.name))
    || voices.find((voice) => /^en(-|_)/i.test(voice.lang))
    || null;
}

function browserEnglish(text: string, rate: number, token: number) {
  return new Promise<void>((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
      resolve();
      return;
    }
    if (token !== generation) { resolve(); return; }
    const synth = window.speechSynthesis;
    try { synth.cancel(); } catch { /* ignore */ }
    try { synth.resume(); } catch { /* ignore */ }
    let settled = false;
    let started = false;
    let voicesTimer: ReturnType<typeof setTimeout> | undefined;
    let capTimer: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(voicesTimer);
      clearTimeout(capTimer);
      try { synth.removeEventListener('voiceschanged', onVoices); } catch { /* ignore */ }
      resolve();
    };

    const start = () => {
      if (settled || started) return;
      if (token !== generation) { finish(); return; }
      started = true;
      clearTimeout(voicesTimer);
      try { synth.removeEventListener('voiceschanged', onVoices); } catch { /* ignore */ }
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-US';
      utterance.rate = Math.min(1.05, Math.max(0.9, rate));
      const voice = pickEnglishVoice();
      if (voice) utterance.voice = voice;
      utterance.onend = finish;
      utterance.onerror = finish;
      // Some browsers never fire onend, which leaves Chloe stuck on “Speaking”.
      const cap = Math.min(22000, Math.max(1400, text.split(/\s+/).filter(Boolean).length * 460 + 700));
      capTimer = setTimeout(finish, cap);
      try {
        synth.speak(utterance);
        setTimeout(() => { if (token === generation) { try { synth.resume(); } catch { /* ignore */ } } }, 40);
      } catch {
        finish();
      }
    };

    const onVoices = () => start();
    if (synth.getVoices?.()?.length) {
      start();
      return;
    }
    try { synth.addEventListener('voiceschanged', onVoices); } catch { /* ignore */ }
    voicesTimer = setTimeout(start, 300);
  });
}

function playBase64(audioBase64: string, rate: number, token: number) {
  return new Promise<void>((resolve, reject) => {
    if (typeof Audio === 'undefined') {
      reject(new Error('no-audio'));
      return;
    }
    const audio = shared || new Audio();
    shared = audio;
    current = audio;
    playbackGeneration = token;
    const src = `data:audio/mpeg;base64,${audioBase64}`;
    audio.src = src;
    audio.playbackRate = Math.min(1.05, Math.max(0.92, rate));

    const done = () => {
      clearInterval(watch);
      if (current === audio && playbackGeneration === token) current = null;
      resolve();
    };
    const fail = () => {
      // An error from a clip that was replaced (the unlock clip, an interrupted reply) is not this clip's error.
      if (audio.src !== src || playbackGeneration !== token) { clearInterval(watch); resolve(); return; }
      clearInterval(watch);
      if (current === audio && playbackGeneration === token) current = null;
      reject(new Error('play-failed'));
    };

    audio.onended = done;
    audio.onerror = fail;

    const watch = setInterval(() => {
      if (token !== generation) {
        clearInterval(watch);
        if (playbackGeneration === token) {
          try { audio.pause(); } catch { /* gone */ }
          if (current === audio) current = null;
        }
        resolve();
      }
    }, 120);

    const attempt = audio.play();
    if (attempt && typeof attempt.then === 'function') {
      attempt.catch(() => fail());
    }
  });
}

/** Why the last reply used the device voice instead of ElevenLabs ('' when ElevenLabs played). */
let fallbackReason = '';
export function lastVoiceFallback() {
  return fallbackReason;
}
const FALLBACK_WORDS: Record<string, string> = {
  not_configured: 'the ElevenLabs voice is not set up on this server',
  rejected: 'ElevenLabs rejected the key (check its text-to-speech permission)',
  quota: 'the ElevenLabs character allowance is used up',
  timeout: 'ElevenLabs took too long',
  unavailable: 'ElevenLabs did not answer',
  blocked: 'the browser blocked audio playback (tap the mic once)',
  network: 'the voice request did not reach the server',
};
export function describeVoiceFallback(reason = fallbackReason) {
  return reason ? FALLBACK_WORDS[reason] || FALLBACK_WORDS.unavailable : '';
}

// Split a reply so the first sentence can play while the rest is fetched.
function voiceChunks(text: string) {
  const sentences = text.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g)?.map((part) => part.trim()).filter(Boolean) || [text];
  if (sentences.length < 2 || text.length < 140) return [text];
  let first = '';
  let index = 0;
  while (index < sentences.length && (first.length < 60 || !first) && first.length + sentences[index].length < 220) {
    first = `${first} ${sentences[index]}`.trim();
    index += 1;
  }
  const rest = sentences.slice(index).join(' ').trim();
  return rest ? [first, rest] : [first];
}

// After the hosted voice misses, speak with the device immediately instead of waiting again.
// A slow reply (cold server) only skips briefly; a missing key or used-up allowance skips longer.
let skipRemoteUntil = 0;
let remoteVoiceHeard = false;
const skipFor = (reason: string) => {
  skipRemoteUntil = Date.now() + (/^(?:not_configured|rejected|quota)$/.test(reason) ? 3 * 60 * 1000 : 20 * 1000);
};

function fetchClip(text: string) {
  if (Date.now() < skipRemoteUntil) return Promise.resolve({ audio: '', reason: 'timeout' });
  return requestJson<{ audioBase64?: string; voice?: string; reason?: string }>(
    `${getApiUrl()}/api/voice/tts`,
    { method: 'POST', body: JSON.stringify({ text }) },
    'English voice is unavailable.',
    // A slow voice service must not leave her silent, but the first clip of a visit can wait for a
    // waking server (measured 4.6 s cold, 0.35 s warm) instead of dropping to the robotic device voice.
    remoteVoiceHeard ? 3000 : 6500,
  ).then((body) => {
    const audio = body?.audioBase64 || '';
    const reason = audio ? '' : body?.reason || 'unavailable';
    if (audio) remoteVoiceHeard = true;
    else skipFor(reason);
    return { audio, reason };
  })
    .catch((error: { body?: { reason?: string }; status?: number; message?: string }) => {
      const reason = error?.body?.reason || (/too long/i.test(String(error?.message || '')) ? 'timeout' : error?.status ? 'unavailable' : 'network');
      skipFor(reason);
      return { audio: '', reason };
    });
}

/**
 * Cuisine Chef English voice.
 * ElevenLabs first, sentence by sentence, so she starts talking quickly. The device voice is the fallback,
 * and the reason is kept so Chloe can say why she sounds different.
 */
export function speakEnglish(text: string, rate = 1) {
  const spoken = String(text || '').trim().slice(0, 2500);
  if (!spoken) return Promise.resolve();
  stopEnglishVoice();
  const token = generation;
  if (Date.now() < skipRemoteUntil) {
    fallbackReason = fallbackReason || 'timeout';
    return browserEnglish(spoken, rate, token);
  }
  if (!unlocked) unlockEnglishVoice();
  const chunks = voiceChunks(spoken);
  const clips = chunks.map((chunk, index) => (index === 0 ? fetchClip(chunk) : null));
  return (async () => {
    for (let index = 0; index < chunks.length; index += 1) {
      if (token !== generation) return;
      const clip = await (clips[index] || fetchClip(chunks[index]));
      if (token !== generation) return;
      // Fetch the next part while this one plays.
      if (index + 1 < chunks.length && !clips[index + 1]) clips[index + 1] = fetchClip(chunks[index + 1]);
      if (token !== generation) return;
      if (!clip.audio) {
        fallbackReason = clip.reason;
        await browserEnglish(chunks.slice(index).join(' '), rate, token);
        return;
      }
      try {
        await playBase64(clip.audio, rate, token);
        fallbackReason = '';
      } catch {
        if (token !== generation) return;
        fallbackReason = 'blocked';
        await browserEnglish(chunks.slice(index).join(' '), rate, token);
        return;
      }
    }
  })();
}
