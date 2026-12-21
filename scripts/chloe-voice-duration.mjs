// Drives the real Chloe microphone path with a WAV played as the browser capture device.
// It records track state, transcripts, and whether playback audio is actually moving.
import playwright from '../e2e/node_modules/playwright/index.js';

const { chromium } = playwright;
import { writeFileSync } from 'node:fs';

const base = process.env.BASE || 'http://127.0.0.1:19006';
const wav = process.env.WAV;
const minutes = Number(process.env.MINUTES || 9);
const out = process.env.OUT || 'docs/chloe-voice-duration.json';
if (!wav) throw new Error('WAV is required');

const browser = await chromium.launch({
  channel: 'chrome',
  args: [
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    `--use-file-for-fake-audio-capture=${wav}`,
    '--autoplay-policy=no-user-gesture-required',
  ],
});
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
await page.addInitScript(() => {
  const log = [];
  window.__captureLog = log;
  const mark = (event, extra = {}) => log.push({ t: Date.now(), event, ...extra });
  const devices = navigator.mediaDevices;
  if (devices?.getUserMedia) {
    const original = devices.getUserMedia.bind(devices);
    devices.getUserMedia = async (constraints) => {
      const stream = await original(constraints);
      for (const track of stream.getAudioTracks()) {
        const sample = (event) => mark(event, { muted: track.muted, ready: track.readyState, enabled: track.enabled, label: track.label });
        track.addEventListener('mute', () => sample('track-mute'));
        track.addEventListener('unmute', () => sample('track-unmute'));
        track.addEventListener('ended', () => sample('track-ended'));
        sample('track-started');
        setInterval(() => sample('track-sample'), 15000);
      }
      return stream;
    };
  }
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function patchedPlay(...args) {
    mark('media-play', { paused: this.paused, time: this.currentTime });
    this.addEventListener('playing', () => mark('media-playing', { time: this.currentTime }), { once: true });
    this.addEventListener('pause', () => mark('media-pause', { time: this.currentTime }));
    return play.apply(this, args);
  };
});
await page.goto(`${base}/home/assistant`, { waitUntil: 'domcontentloaded' });
await page.evaluate(() => localStorage.setItem('chefbuddy.onboarded', '1'));
await page.reload({ waitUntil: 'domcontentloaded' });
const mic = page.getByRole('button', { name: 'Microphone' });
await mic.waitFor({ timeout: 30000 });
const started = Date.now();
await mic.click();
const samples = [];
const deadline = started + minutes * 60 * 1000;
let connected = false;
while (Date.now() < deadline) {
  const snap = await page.evaluate(() => ({
    capture: window.__captureLog || [],
    voice: window.__chloeVoice || null,
    text: document.body?.innerText?.slice(0, 4000) || '',
    audio: [...document.querySelectorAll('audio')].map((node) => ({ paused: node.paused, time: node.currentTime, src: Boolean(node.srcObject || node.currentSrc) })),
  }));
  samples.push({ at: Date.now() - started, capture: snap.capture.length, audio: snap.audio, voice: snap.voice?.engine || '', events: (snap.voice?.events || []).map((item) => item.event) });
  const events = (snap.voice?.events || []).map((item) => item.event);
  if (events.includes('realtime-ready') || events.includes('mic-captured')) connected = true;
  if (events.includes('realtime-connect-failed') && !connected && Date.now() - started > 20000) break;
  await page.waitForTimeout(5000);
}
const finalSnap = await page.evaluate(() => ({
  capture: window.__captureLog || [],
  voice: window.__chloeVoice || null,
  text: document.body?.innerText || '',
  audio: [...document.querySelectorAll('audio')].map((node) => ({ paused: node.paused, time: node.currentTime })),
}));
const report = {
  base,
  minutes,
  connected,
  elapsedMs: Date.now() - started,
  capture: finalSnap.capture,
  voiceEvents: finalSnap.voice?.events || [],
  audio: finalSnap.audio,
  text: finalSnap.text.slice(0, 5000),
  samples: samples.filter((_, index) => index % 3 === 0),
};
writeFileSync(out, JSON.stringify(report, null, 2));
await browser.close();
console.log(JSON.stringify({ connected, elapsedMs: report.elapsedMs, capture: report.capture.length, events: report.voiceEvents.map((item) => item.event) }));
