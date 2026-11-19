import { requestJson } from '@/lib/http';
import { getApiUrl } from '@/utils/api';

let current: HTMLAudioElement | null = null;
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
  'data:audio/mpeg;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4Ljc2LjEwMAAAAAAAAAAAAAAA//tQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWGluZwAAAA8AAAACAAABhgC7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7//////////////////////////////////////////////////////////////////8AAAAATGF2YzU4LjEzAAAAAAAAAAAAAAAAJAAAAAAAAAAAAYYoRwmHAAAAAAD/+1DEAAAGAAGn9AAAIwgJOTAAATEFNRTMuMTAwBK8AAAAAAAAAABUgJAJAQyVJQVFM//sQxAaAAGwAKe0AABEMISb0wAExBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV';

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

function browserEnglish(text: string, rate: number) {
  return new Promise<void>((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
      resolve();
      return;
    }
    const synth = window.speechSynthesis;
    try { synth.cancel(); } catch { /* ignore */ }
    try { synth.resume(); } catch { /* ignore */ }

    const start = () => {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-US';
      utterance.rate = Math.min(1.05, Math.max(0.9, rate));
      const voice = pickEnglishVoice();
      if (voice) utterance.voice = voice;
      utterance.onend = () => resolve();
      utterance.onerror = () => resolve();
      try {
        synth.speak(utterance);
        setTimeout(() => { try { synth.resume(); } catch { /* ignore */ } }, 40);
      } catch {
        resolve();
      }
    };

    if (synth.getVoices?.()?.length) {
      start();
      return;
    }
    const onVoices = () => {
      try { synth.removeEventListener('voiceschanged', onVoices); } catch { /* ignore */ }
      start();
    };
    try { synth.addEventListener('voiceschanged', onVoices); } catch { /* ignore */ }
    setTimeout(() => {
      try { synth.removeEventListener('voiceschanged', onVoices); } catch { /* ignore */ }
      start();
    }, 300);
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
    audio.src = `data:audio/mpeg;base64,${audioBase64}`;
    audio.playbackRate = Math.min(1.05, Math.max(0.92, rate));

    const done = () => {
      clearInterval(watch);
      if (current === audio) current = null;
      resolve();
    };
    const fail = () => {
      clearInterval(watch);
      if (current === audio) current = null;
      reject(new Error('play-failed'));
    };

    audio.onended = done;
    audio.onerror = fail;

    const watch = setInterval(() => {
      if (token !== generation) {
        clearInterval(watch);
        try { audio.pause(); } catch { /* gone */ }
        if (current === audio) current = null;
        resolve();
      }
    }, 120);

    const attempt = audio.play();
    if (attempt && typeof attempt.then === 'function') {
      attempt.catch(() => fail());
    }
  });
}

/**
 * Cuisine Chef English voice.
 * Prefers ElevenLabs. Falls back to the browser voice when network TTS fails or autoplay blocks audio.
 */
export function speakEnglish(text: string, rate = 1) {
  const spoken = String(text || '').trim().slice(0, 2500);
  if (!spoken) return Promise.resolve();
  stopEnglishVoice();
  const token = generation;
  if (!unlocked) unlockEnglishVoice();

  return requestJson<{ audioBase64?: string; voice?: string }>(
    `${getApiUrl()}/api/voice/tts`,
    { method: 'POST', body: JSON.stringify({ text: spoken }) },
    'English voice is unavailable.',
    25000,
  ).then(async (body) => {
    if (token !== generation) return;
    if (!body?.audioBase64) {
      await browserEnglish(spoken, rate);
      return;
    }
    try {
      await playBase64(body.audioBase64, rate, token);
    } catch {
      if (token !== generation) return;
      await browserEnglish(spoken, rate);
    }
  }).catch(async () => {
    if (token !== generation) return;
    await browserEnglish(spoken, rate);
  });
}
