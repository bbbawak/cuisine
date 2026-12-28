#!/usr/bin/env node
// Talks to Chloe Mode in a real browser with a scripted microphone and voice, and checks what she does.
// Free: /api/agent and /api/voice/tts are answered by local stubs, so no model or voice service is called.
//
//   BASE=http://127.0.0.1:19019 node scripts/chloe-voice-check.cjs        all scenarios
//   BASE=... node scripts/chloe-voice-check.cjs 6                          one scenario by number
//   VERBOSE=1 ...                                                          print every mic and voice event
//   EXE=/path/to/chrome ...                                                use a specific Chromium build
//   HEADLESS=0 ...                                                         use a visible browser when headless Chrome is unavailable
//
// What it cannot tell you: how well real speech recognition hears accents or noise, how loud real speaker
// echo is on a given phone, or how good the model's answers are. Those need a real device and the live model.
// Drives Chloe Mode in a real browser with a scripted microphone and voice. No paid calls:
// /api/agent and /api/voice/tts are answered by stubs that record what Chloe sent.
const path = require('node:path');
const { chromium } = require(path.join(__dirname, '../e2e/node_modules/playwright'));
const BASE = process.env.BASE || 'http://127.0.0.1:19019';

const INIT = () => {
  const log = (type, data) => { window.__events.push({ t: Math.round(performance.now()), type, ...data }); };
  try { localStorage.setItem('chefbuddy.onboarded', '1'); } catch {}
  window.__events = [];
  window.__echo = false; // when true, Chloe's speech leaks back into the mic like real speakers
  let active = null;
  class FakeRecognition {
    constructor() { this.results = []; this.lang = ''; this.continuous = false; this.interimResults = false; }
    start() {
      if (active && active !== this) { log('mic.error', { why: 'second recognizer started while one is live' }); }
      active = this; this.live = true; log('mic.start', {});
    }
    stop() { this._end('stop'); }
    abort() { this._end('abort'); }
    _end(how) {
      if (!this.live) return; this.live = false; if (active === this) active = null; log('mic.end', { how });
      setTimeout(() => this.onend && this.onend({}), 5);
    }
    _emit(text, isFinal) {
      // Chrome continuous mode: event.results lists every result of this session so far.
      const last = this.results[this.results.length - 1];
      const entry = Object.assign([{ transcript: text, confidence: 0.9 }], { isFinal });
      if (last && !last.isFinal) this.results[this.results.length - 1] = entry; else this.results.push(entry);
      const resultIndex = this.results.length - 1;
      this.onresult && this.onresult({ results: this.results, resultIndex });
    }
  }
  window.SpeechRecognition = FakeRecognition; window.webkitSpeechRecognition = FakeRecognition;
  window.__mic = {
    live: () => Boolean(active && active.live),
    say: async (text, { interim = true, gapMs = 120 } = {}) => {
      if (!active) { log('user.unheard', { text }); return false; }
      log('user.say', { text });
      const words = text.split(' ');
      if (interim) for (let i = 1; i < words.length; i += 2) { active._emit(words.slice(0, i).join(' '), false); await new Promise((r) => setTimeout(r, gapMs)); }
      if (!active) { log('user.cut', { text }); return false; }
      active._emit(text, true); return true;
    },
    error: (kind) => { if (active) { const a = active; a.onerror && a.onerror({ error: kind }); a._end('error'); } },
    endSession: () => { if (active) active._end('browser-timeout'); },
  };
  const synth = {
    speaking: false, pending: false, paused: false, _cur: null,
    getVoices: () => [{ lang: 'en-US', name: 'Samantha', default: true }],
    addEventListener() {}, removeEventListener() {}, resume() {}, pause() {},
    speak(u) {
      if (this._cur) { const c = this._cur; this._cur = null; c.onend && c.onend({}); }
      this._cur = u; this.speaking = true; log('tts.start', { text: u.text });
      const ms = Math.min(4000, 40 + u.text.length * 18);
      if (window.__echo && active) setTimeout(() => window.__mic.say(u.text, { interim: true, gapMs: 30 }), 150);
      u._timer = setTimeout(() => { if (this._cur !== u) return; this._cur = null; this.speaking = false; log('tts.end', { text: u.text }); u.onend && u.onend({}); }, ms);
    },
    cancel() { if (this._cur) { const c = this._cur; clearTimeout(c._timer); this._cur = null; this.speaking = false; log('tts.cancel', { text: c.text }); c.onend && c.onend({}); } },
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  window.SpeechSynthesisUtterance = function (text) { this.text = text; };
};

async function run(scenarios) {
  const browser = await chromium.launch({ headless: process.env.HEADLESS !== '0', ...(process.env.EXE ? { executablePath: process.env.EXE } : {}), args: ['--autoplay-policy=user-gesture-required'] });
  const results = [];
  for (const sc of scenarios) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const agentCalls = [];
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.message || e)));
    await page.addInitScript(INIT);
    await page.route('**/api/voice/tts', (route) => sc.tts ? sc.tts(route) : route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"off","reason":"not_configured"}' }));
    await page.route('**/api/agent', async (route) => {
      const body = JSON.parse(route.request().postData() || '{}');
      agentCalls.push({ message: body.message, pantry: (body.pantry || []).length, hasLife: 'life' in body, history: (body.history || []).map((h) => `${h.role}: ${h.content.slice(0, 50)}`) });
      await new Promise((r) => setTimeout(r, sc.agentDelay || 300));
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ reply: `AGENT#${agentCalls.length} reply with ${(body.history || []).length} history lines. Here is a longer explanation so the reply takes a few seconds to say out loud, like a real answer would.` }) });
    });
    await page.goto(BASE + '/home', { waitUntil: 'networkidle' });
    const wait = (ms) => page.waitForTimeout(ms);
    const ctx = {
      page, wait, agentCalls,
      open: async () => { await page.getByRole('button', { name: 'Ask Chloe' }).first().click(); },
      say: (text, o) => page.evaluate(([t, opt]) => window.__mic.say(t, opt), [text, o || {}]),
      micLive: () => page.evaluate(() => window.__mic.live()),
      echo: (on) => page.evaluate((v) => { window.__echo = v; }, on),
      micError: (k) => page.evaluate((v) => window.__mic.error(v), k),
      endSession: () => page.evaluate(() => window.__mic.endSession()),
      waitMic: async (ms = 8000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await ctx.micLive()) return true; await wait(100); } return false; },
      ready: async () => {
        await ctx.open();
        const end = Date.now() + 15000;
        while (Date.now() < end) { const done = await page.evaluate(() => window.__events.some((e) => e.type === 'tts.end' || e.type === 'tts.cancel')); if (done) break; await wait(100); }
        await ctx.waitMic(); await wait(200);
      },
      waitSpeaking: async (ms = 8000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await page.evaluate(() => window.speechSynthesis.speaking)) return true; await wait(50); } return false; },
      settle: async () => { await wait(2600); await ctx.waitQuiet(15000); await ctx.waitMic(4000); await wait(200); },
      waitQuiet: async (ms = 10000) => { const end = Date.now() + ms; while (Date.now() < end) { if (!(await page.evaluate(() => window.speechSynthesis.speaking))) return true; await wait(100); } return false; },
      lines: () => page.evaluate(() => {
        const box = document.querySelector('[aria-label="Conversation"]');
        return box ? box.innerText.split('\n').map((s) => s.trim()).filter(Boolean) : [];
      }),
    };
    let verdict;
    try { verdict = await sc.run(ctx); } catch (e) { verdict = { ok: false, why: 'harness: ' + e.message }; }
    const events = await page.evaluate(() => window.__events);
    results.push({ name: sc.name, ...verdict, errors, events, agentCalls, lines: await ctx.lines().catch(() => []) });
    await page.close();
  }
  await browser.close();
  return results;
}



const said = (ev) => ev.filter((e) => e.type === 'tts.start').map((e) => e.text);
const count = (arr, re) => arr.filter((x) => re.test(x)).length;

const scenarios = [
  { name: '1 opens, greets, then listens', run: async (c) => {
    await c.open(); await c.wait(400);
    const quiet = await c.waitQuiet(); const mic = await c.waitMic(4000);
    const ev = await c.page.evaluate(() => window.__events);
    return { ok: quiet && mic && said(ev).length === 1, why: `greeting=${JSON.stringify(said(ev))} micAfter=${mic}` };
  } },
  { name: '2 one question gets exactly one answer, then the mic reopens', run: async (c) => {
    await c.ready();
    await c.say('can you give me a recipe for jollof rice');
    await c.wait(2500); await c.waitQuiet(); const mic = await c.waitMic(4000);
    const ev = await c.page.evaluate(() => window.__events); const s = said(ev).slice(1);
    return { ok: s.length === 1 && mic, why: `answers=${JSON.stringify(s)} micAfter=${mic}` };
  } },
  { name: '3 follow-ups carry the conversation (history sent to the model)', run: async (c) => {
    await c.ready();
    await c.say('I want to cook jollof rice tonight'); await c.wait(2500); await c.waitQuiet(); await c.waitMic();
    await c.say('how long does it take'); await c.wait(2500); await c.waitQuiet(); await c.waitMic();
    await c.say('can I use brown rice instead'); await c.wait(2500); await c.waitQuiet();
    const h = c.agentCalls.map((a) => a.history.length);
    return { ok: c.agentCalls.length >= 2 && h[h.length - 1] >= 4, why: `agent calls=${c.agentCalls.length} history sizes=${JSON.stringify(h)} last=${JSON.stringify(c.agentCalls[c.agentCalls.length - 1])}` };
  } },
  { name: '4 her own voice leaking into the mic is ignored', run: async (c) => {
    await c.echo(true); await c.open(); await c.wait(300);
    await c.waitQuiet(); await c.wait(1800);
    const ev = await c.page.evaluate(() => window.__events);
    const users = (await c.lines()).length;
    return { ok: said(ev).length === 1 && c.agentCalls.length === 0 && count(ev.map((e) => e.type), /tts.cancel/) === 0, why: `spoken=${JSON.stringify(said(ev))} cancels=${count(ev.map((e) => e.type), /tts.cancel/)} agent=${c.agentCalls.length} lines=${users}` };
  } },
  { name: '5 echo during a long answer does not cut her off or start a new turn', run: async (c) => {
    await c.ready();
    await c.echo(true);
    await c.say('what is the best way to cook egusi soup'); await c.wait(1200); await c.waitQuiet(12000); await c.wait(1500);
    const ev = await c.page.evaluate(() => window.__events);
    return { ok: c.agentCalls.length === 1 && count(ev.map((e) => e.type), /tts.cancel/) === 0, why: `agent=${c.agentCalls.length} msgs=${JSON.stringify(c.agentCalls.map((a) => a.message))} cancels=${count(ev.map((e) => e.type), /tts.cancel/)} said=${JSON.stringify(said(ev))}` };
  } },
  { name: '6 the cook interrupts her and she stops and answers the new thing', run: async (c) => {
    await c.ready();
    await c.say('tell me about jollof rice');
    const speaking = await c.waitSpeaking(); await c.wait(400);
    await c.say('wait actually make it vegetarian');
    await c.wait(2500); await c.waitQuiet();
    const ev = await c.page.evaluate(() => window.__events);
    const cancels = count(ev.map((e) => e.type), /tts.cancel/);
    return { ok: speaking && cancels >= 1 && c.agentCalls.some((a) => /vegetarian/.test(a.message)), why: `speakingWhenInterrupted=${speaking} cancels=${cancels} agent=${JSON.stringify(c.agentCalls.map((a) => a.message))}` };
  } },
  { name: '7 a thinking pause mid-sentence is one turn, not two', run: async (c) => {
    await c.ready();
    await c.say('I want to make something with chicken and'); await c.wait(700);
    await c.say('rice for four people'); await c.wait(2800); await c.waitQuiet();
    return { ok: c.agentCalls.length === 1 && /chicken/.test(c.agentCalls[0]?.message || '') && /four/.test(c.agentCalls[0]?.message || ''), why: `agent=${JSON.stringify(c.agentCalls.map((a) => a.message))}` };
  } },
  { name: '8 two sentences in one mic session are not duplicated', run: async (c) => {
    await c.ready();
    await c.say('I have chicken', { interim: false }); await c.wait(300);
    await c.say('and some tomatoes', { interim: false }); await c.wait(2800); await c.waitQuiet();
    const m = c.agentCalls[0]?.message || '';
    return { ok: c.agentCalls.length === 1 && (m.match(/chicken/g) || []).length === 1, why: `agent=${JSON.stringify(c.agentCalls.map((a) => a.message))}` };
  } },
  { name: '9 side talk in the room is ignored', run: async (c) => {
    await c.ready();
    await c.say('honey can you grab the kids from school'); await c.wait(2800);
    const ev = await c.page.evaluate(() => window.__events);
    return { ok: said(ev).length === 1 && c.agentCalls.length === 0, why: `said=${JSON.stringify(said(ev).slice(1))} agent=${c.agentCalls.length}` };
  } },
  { name: '10 mic survives no-speech errors and browser session ends', run: async (c) => {
    await c.ready();
    await c.micError('no-speech'); const a = await c.waitMic(3000);
    await c.endSession(); const b = await c.waitMic(3000);
    await c.say('what can I cook with eggs'); await c.wait(2500); await c.waitQuiet();
    const ev = await c.page.evaluate(() => window.__events);
    return { ok: a && b && said(ev).length >= 2, why: `afterError=${a} afterEnd=${b} said=${JSON.stringify(said(ev).slice(1))}` };
  } },
  { name: '11 "what should I cook" is answered by the model with my pantry, not a fixed list', run: async (c) => {
    await c.ready();
    await c.say('what should I cook tonight'); await c.settle();
    await c.say('something quicker please'); await c.settle();
    const ev = await c.page.evaluate(() => window.__events); const s = said(ev).slice(1);
    const fixed = s.some((x) => /egg fried rice/i.test(x));
    return { ok: c.agentCalls.length === 2 && !fixed && c.agentCalls.every((a) => a.hasLife), why: `agent=${JSON.stringify(c.agentCalls.map((a) => ({ m: a.message, pantry: a.pantry, life: a.hasLife, history: a.history.length })))} fixedList=${fixed}` };
  } },
  { name: '13 after the allergy question she answers what I first asked', run: async (c) => {
    await c.ready();
    await c.say('can you give me a recipe for jollof rice'); await c.settle();
    await c.say('no allergies'); await c.settle();
    const ev = await c.page.evaluate(() => window.__events); const s = said(ev).slice(1);
    const back = c.agentCalls.some((a) => /jollof/i.test(a.message) || a.history.some((h) => /jollof/i.test(h)));
    return { ok: back && !/keep out\?$/.test(s[s.length - 1] || ''), why: `said=${JSON.stringify(s)} agent=${JSON.stringify(c.agentCalls)}` };
  } },
  { name: '12 "stop" pauses her and she stays quiet', run: async (c) => {
    await c.ready();
    await c.say('tell me about ndole'); await c.waitSpeaking(); await c.wait(400);
    await c.say('stop'); await c.wait(2500); await c.waitQuiet(); await c.wait(1500);
    const mic = await c.micLive();
    const ev = await c.page.evaluate(() => window.__events);
    return { ok: !mic, why: `micStillOpen=${mic} said=${JSON.stringify(said(ev).slice(1))} agent=${JSON.stringify(c.agentCalls.map((a) => a.message))}` };
  } },
  { name: '14 after "stop", "Chloe continue" brings her back', run: async (c) => {
    await c.ready();
    await c.say('tell me about ndole'); await c.waitSpeaking(); await c.wait(400);
    await c.say('stop'); await c.settle(); await c.wait(800);
    const paused = !(await c.micLive());
    await c.page.getByRole('button', { name: /Resume listening|Talk with Chloe/ }).first().click();
    const back = await c.waitMic(4000);
    await c.say('Chloe continue'); await c.settle();
    await c.say('how long does ndole take'); await c.settle();
    return { ok: paused && back && c.agentCalls.some((a) => /how long/.test(a.message)), why: `paused=${paused} micBack=${back} agent=${JSON.stringify(c.agentCalls.map((a) => a.message))}` };
  } },
  { name: '15 with echo on, a real interruption still stops her', run: async (c) => {
    await c.ready(); await c.echo(true);
    await c.say('tell me about jollof rice'); await c.waitSpeaking(); await c.wait(700);
    await c.say('wait make it vegetarian'); await c.settle(); await c.wait(600);
    const ev = await c.page.evaluate(() => window.__events);
    return { ok: count(ev.map((e) => e.type), /tts.cancel/) >= 1 && c.agentCalls.some((a) => /vegetarian/.test(a.message)) && c.agentCalls.length === 2, why: `cancels=${count(ev.map((e) => e.type), /tts.cancel/)} agent=${JSON.stringify(c.agentCalls.map((a) => a.message))}` };
  } },
  { name: '16 when ElevenLabs refuses the key, she says why she sounds different', tts: (route) => route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"x","reason":"rejected"}' }), run: async (c) => {
    await c.ready();
    const note = await c.page.getByText(/Using the device voice: ElevenLabs rejected the key/).first().isVisible().catch(() => false);
    return { ok: note, why: `note shown=${note}` };
  } },
  { name: '17 when ElevenLabs answers, she plays it and the device voice is not used', tts: (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ audioBase64: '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', voice: 'elevenlabs' }) }), run: async (c) => {
    await c.open(); await c.wait(7000);
    const ev = await c.page.evaluate(() => window.__events);
    const robot = ev.filter((e) => e.type === 'tts.start').length;
    const note = await c.page.getByText(/Using the device voice/).first().isVisible().catch(() => false);
    return { ok: robot === 0 && !note, why: `device voice used ${robot} times, note=${note}` };
  } },
];

run(process.argv[2] ? scenarios.filter((s) => s.name.startsWith(process.argv[2] + ' ')) : scenarios).then((results) => {
  for (const r of results) {
    console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}\n      ${r.why}`);
    if (r.errors.length) console.log('      page errors:', r.errors.slice(0, 3));
    if (process.env.VERBOSE) { console.log('      lines:', JSON.stringify(r.lines)); console.log('      events:', r.events.map((e) => `${e.t} ${e.type} ${e.text ? JSON.stringify(e.text.slice(0, 60)) : e.how || e.why || ''}`).join('\n        ')); }
  }
  console.log(`\n${results.filter((r) => r.ok).length} of ${results.length} passed`);
});
