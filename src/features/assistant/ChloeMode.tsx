import AsyncStorage from '@react-native-async-storage/async-storage';
import { usePathname, useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { onAssistantRequest, setChloeModeOpen, type AssistantRequest } from '@/features/assistant/openAssistant';
import { Icon } from '@/kit/Icon';
import { useReduceMotion } from '@/kit/useReduceMotion';
import { speakEnglish, stopEnglishVoice, unlockEnglishVoice, interruptEnglishVoice } from '@/lib/englishVoice';
import { requestJson } from '@/lib/http';
import { kitchen } from '@/lib/kitchen';
import { getApiUrl } from '@/utils/api';
import { clarifyingQuestion, emptyChloeSession, mergeChloeSession, shouldOfferAllergyAsk } from '../../../shared/chloe-session.js';
import { GREETING, CHEF_NAME, categoryIdeasLine, chefLine, clarifyHearOrEatLine, isFakeHearDish, isMicCheck, isSeriousTalk, isSocialConversation, mealIdeasLine, micCheckLine, seriousLine, splitMicCheckRequest } from '../../../shared/chef-voice.js';
import {
  DECIDE_PROMPT,
  decideAskCuisineLine,
  decideAskGuestsLine,
  decideAskMealLine,
  decideAskTimeLine,
  interpretChefChatTurn,
  isUndecidedCookAsk,
} from '../../../shared/chef-turn.js';
import { canDispatchRecipeLookup, isLikelyTtsEcho, mergeVoiceFragments, shouldAcceptVoiceTurn, shouldBargeInOnSpeech, stripTtsEcho } from '../../../shared/chloe-voice-gate.js';

type VoicePhase = 'idle' | 'listening' | 'thinking' | 'speaking' | 'paused' | 'camera' | 'offline';
type Line = { id: number; role: 'user' | 'chloe'; text: string };
type SpeechListener = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  abort?: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript?: string; isFinal?: boolean }>> }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
};

const THREAD_KEY = 'cuisine.chloe.mode.thread.v1';
const SESSION_KEY = 'cuisine.chloe.mode.session.v1';
/** Atelier craft palette, forest night, lime signal, warm ivory (not purple AI). */
const NIGHT = '#070B09';
const FOREST = '#0F3D32';
const LIME = '#CBE06A';
const GOLD = '#D9BE8C';
const IVORY = '#F3F5F1';
const MUTED = 'rgba(243,245,241,0.58)';
const WAVE_HEIGHTS = [0.28, 0.48, 0.72, 0.95, 0.62, 0.88, 0.4, 0.7, 0.52, 0.82, 0.35, 0.6];

function voiceError(kind: string) {
  if (kind === 'not-allowed' || kind === 'service-not-allowed') return 'Microphone blocked, allow it in site settings, or type.';
  if (kind === 'no-speech') return 'Nothing heard, tap the mic and try again.';
  if (kind === 'network') return 'Voice is offline, type instead.';
  if (kind === 'aborted') return '';
  return 'Voice did not catch that, try again or type.';
}

/**
 * Immersive full-screen Chloe Mode, storyboard voice experience.
 * Preserves return route; does not destroy conversation on Back.
 */
export function ChloeMode() {
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<VoicePhase>('idle');
  const [lines, setLines] = useState<Line[]>([]);
  const [draft, setDraft] = useState('');
  const [interim, setInterim] = useState('');
  const [typing, setTyping] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [entering, setEntering] = useState(false);
  const sessionRef = useRef(emptyChloeSession());
  const returnRef = useRef<AssistantRequest['returnTo'] | null>(null);
  const nextId = useRef(1);
  const recognizer = useRef<{ stop: () => void; abort?: () => void } | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const keepListening = useRef(true);
  const speakEpoch = useRef(0);
  const speakingRef = useRef(false);
  const lastSpoken = useRef('');
  const voiceBuffer = useRef('');
  const voiceSettle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const answeringVoice = useRef(false);
  const pulse = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0.4)).current;
  const wave = useRef(new Animated.Value(0.35)).current;
  const fade = useRef(new Animated.Value(0)).current;
  const stageLift = useRef(new Animated.Value(18)).current;

  const stopMic = () => {
    if (voiceSettle.current) {
      clearTimeout(voiceSettle.current);
      voiceSettle.current = null;
    }
    voiceBuffer.current = '';
    try { recognizer.current?.abort?.(); recognizer.current?.stop(); } catch { /* already stopped */ }
    recognizer.current = null;
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraOn(false);
  };

  useEffect(() => {
    AsyncStorage.multiGet([THREAD_KEY, SESSION_KEY]).then((rows) => {
      try {
        const thread = rows[0]?.[1] ? JSON.parse(rows[0][1]) as Line[] : [];
        if (Array.isArray(thread) && thread.length) {
          setLines(thread.slice(-40));
          nextId.current = Math.max(1, ...thread.map((line) => line.id)) + 1;
        }
      } catch { /* fresh */ }
      try {
        if (rows[1]?.[1]) sessionRef.current = mergeChloeSession(emptyChloeSession(), JSON.parse(rows[1][1]));
      } catch { /* fresh */ }
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    setChloeModeOpen(open);
    return () => { if (open) setChloeModeOpen(false); };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    AsyncStorage.setItem(THREAD_KEY, JSON.stringify(lines.slice(-40))).catch(() => undefined);
    AsyncStorage.setItem(SESSION_KEY, JSON.stringify(sessionRef.current)).catch(() => undefined);
  }, [lines, open]);

  useEffect(() => {
    if (!open || reduce) {
      pulse.stopAnimation();
      glow.stopAnimation();
      wave.stopAnimation();
      return undefined;
    }
    const live = phase === 'listening' || phase === 'speaking' || phase === 'thinking';
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: phase === 'speaking' ? 1100 : 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0, duration: phase === 'speaking' ? 1100 : 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    const glowLoop = Animated.loop(Animated.sequence([
      Animated.timing(glow, { toValue: phase === 'speaking' ? 1 : live ? 0.78 : 0.5, duration: 900, useNativeDriver: true }),
      Animated.timing(glow, { toValue: 0.32, duration: 900, useNativeDriver: true }),
    ]));
    const waveLoop = Animated.loop(Animated.sequence([
      Animated.timing(wave, { toValue: live ? 1 : 0.4, duration: phase === 'speaking' ? 420 : 780, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(wave, { toValue: live ? 0.38 : 0.28, duration: phase === 'speaking' ? 420 : 780, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    loop.start();
    glowLoop.start();
    waveLoop.start();
    return () => { loop.stop(); glowLoop.stop(); waveLoop.stop(); };
  }, [open, reduce, phase, pulse, glow, wave]);

  useEffect(() => {
    if (!open || reduce) {
      stageLift.setValue(0);
      return;
    }
    stageLift.setValue(22);
    Animated.timing(stageLift, { toValue: 0, duration: 640, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [open, reduce, stageLift]);

  const speak = (text: string, thenListen = true) => {
    if (!text?.trim()) return;
    const epoch = ++speakEpoch.current;
    lastSpoken.current = text;
    speakingRef.current = true;
    setPhase('speaking');
    unlockEnglishVoice();
    // Natural barge-in: keep the ear open while she talks, no tap to cut in.
    if (thenListen && keepListening.current) {
      setTimeout(() => {
        if (epoch !== speakEpoch.current || !speakingRef.current || !keepListening.current) return;
        startListening({ earOnly: true });
      }, 380);
    }
    speakEnglish(text)
      .catch(() => undefined)
      .finally(() => {
        if (epoch !== speakEpoch.current) return; // barged in, leave mic/phase alone
        speakingRef.current = false;
        if (!keepListening.current) {
          setPhase('paused');
          return;
        }
        setPhase('idle');
        if (thenListen) setTimeout(() => startListening(), 280);
      });
  };

  const push = (role: Line['role'], text: string) => {
    const line = { id: nextId.current++, role, text };
    setLines((prev) => [...prev, line]);
    return line;
  };

  const answer = async (asked: string, spoken = false) => {
    const content = asked.trim();
    if (!content) return;
    // Barge-in: cut speech and take the new turn even if still thinking.
    speakEpoch.current += 1;
    interruptEnglishVoice();
    stopMic();
    setBusy(true);
    setPhase('thinking');
    setInterim('');
    push('user', content);

    const finish = (line: string, turn: Record<string, unknown>, thenListen = spoken || keepListening.current) => {
      (sessionRef.current as { lastTurn?: unknown }).lastTurn = turn;
      push('chloe', line);
      speak(line, thenListen);
    };

    try {
      if (isSeriousTalk(content)) {
        finish(seriousLine(content), { kind: 'chat', mode: 'serious', original: content });
        return;
      }

      const cooking = Boolean(sessionRef.current?.activeRecipeId || sessionRef.current?.lastTurn?.kind === 'guide');
      const prior = (sessionRef.current as { lastTurn?: { kind?: string; mode?: string; ideas?: string[] } })?.lastTurn || null;
      const folded = content.toLowerCase().replace(/[^a-z0-9\s']/g, ' ').replace(/\s+/g, ' ').trim();

      // Hard early exits, never announce a recipe-card lookup for these.
      if (/^(?:hey |hi |hello )?(?:chloe[, ]+)?(?:can you hear me|are you getting my audio|mic check|testing)\b/.test(folded)) {
        finish(micCheckLine({ spoken, cooking }), { kind: 'chat', mode: 'mic_check', original: content }, true);
        return;
      }
      if (/what do you think i can (?:eat|cook|make)|what (?:should|can) i (?:eat|cook)|i(?:'m| am) hungry|give me (?:ideas|options)/.test(folded)) {
        finish(mealIdeasLine(), {
          kind: 'decide',
          mode: 'ideas',
          original: content,
          ideas: ['Egg Fried Rice', 'Red Lentil Soup', 'Black Bean Quesadillas'],
          pick: 'Egg Fried Rice',
        });
        return;
      }
      if (
        /\bhear\b/.test(folded)
        && prior
        && (prior.mode === 'ideas' || prior.mode === 'surprise' || prior.mode === 'ask')
        && !/\b(?:are you|can you|could you|did you|audio|mic)\b/.test(folded)
      ) {
        finish(clarifyHearOrEatLine(), { kind: 'chat', mode: 'clarify_hear_or_eat', original: content });
        return;
      }
      if (/^(?:let me know what i can hear|what (?:can|could) i hear)\b/.test(folded)) {
        finish(micCheckLine({ spoken, cooking }), { kind: 'chat', mode: 'mic_check', original: content }, true);
        return;
      }
      if (/^(?:um+|uh+|hmm+|erm+)\s*$/.test(folded)) {
        finish('No rush, ask what you can eat and I’ll pick a few ideas, or name a dish.', { kind: 'chat', mode: 'clarify', original: content });
        return;
      }
      if (
        !/\b(?:cook|recipe|make|eat|dinner|lunch|food|dish|meal)\b/.test(folded)
        && /\b(?:nvidia|jensen|huang|ceo|compromised|election|bitcoin|crypto|president)\b/.test(folded)
      ) {
        finish('That’s outside the kitchen for me. Want a quick meal idea, or a dish to walk through?', { kind: 'chat', mode: 'off_topic', original: content });
        return;
      }

      // Never let hearing / mic checks become a dish search. After meal ideas, ambiguous “hear”
      // goes through the shared router so we can clarify hear-vs-eat once.
      const micSplit = splitMicCheckRequest(content);
      const hearAfterIdeas = Boolean(
        prior
        && (prior.mode === 'ideas' || prior.mode === 'surprise' || prior.mode === 'ask')
        && /\bhear\b/i.test(content)
        && !/\b(?:are you|can you|could you|did you|audio|mic)\b/i.test(content),
      );
      if (
        !hearAfterIdeas
        && ((micSplit && !micSplit.rest) || isMicCheck(content) || isFakeHearDish(content) || (isSocialConversation(content) && /\bhear\b/i.test(content)))
      ) {
        finish(micCheckLine({ spoken, cooking }), { kind: 'chat', mode: 'mic_check', original: content }, true);
        return;
      }
      const askText = micSplit?.rest && !hearAfterIdeas ? micSplit.rest : content;

      const turn = interpretChefChatTurn(askText, { previous: prior });
      if (micSplit?.rest && !hearAfterIdeas) (turn as { micAck?: boolean }).micAck = true;
      sessionRef.current = mergeChloeSession(sessionRef.current, {
        goal: askText.slice(0, 80),
      });
      (sessionRef.current as { lastTurn?: unknown }).lastTurn = turn;

      if (/^(?:yes|yep|yeah|send(?:\s+it)?|confirm|do it)\b/i.test(content) && (sessionRef.current as { pendingMessage?: { name: string; body: string } }).pendingMessage) {
        const pending = (sessionRef.current as { pendingMessage?: { name: string; body: string } }).pendingMessage!;
        try {
          const sent = await requestJson<{ reply?: string; sent?: boolean }>(
            `${getApiUrl()}/api/chloe/message`,
            { method: 'POST', body: JSON.stringify({ name: pending.name, body: pending.body, confirm: true }) },
            'Could not send that message.',
            15000,
          );
          (sessionRef.current as { pendingMessage?: unknown }).pendingMessage = undefined;
          const line = sent.reply || (sent.sent ? 'Delivered.' : 'That message did not go through, nothing was sent.');
          push('chloe', line);
          speak(line);
        } catch {
          const line = 'I couldn’t deliver that. Nothing was sent.';
          push('chloe', line);
          speak(line);
        }
        return;
      }
      if (/^(?:no|cancel|never mind|don'?t send)\b/i.test(content) && (sessionRef.current as { pendingMessage?: unknown }).pendingMessage) {
        (sessionRef.current as { pendingMessage?: unknown }).pendingMessage = undefined;
        const line = 'Canceled, nothing was sent.';
        push('chloe', line);
        speak(line);
        return;
      }

      if (turn.kind === 'account') {
        try {
          const intents = (turn as { intents?: { action: string; name?: string; body?: string }[] }).intents || [];
          const bits: string[] = [];
          if (intents.some((item) => item.action === 'friends_count') || !intents.length) {
            const circle = await requestJson<{ count?: number }>(`${getApiUrl()}/api/chloe/circle`, {}, 'Could not load community.', 15000);
            const count = Number(circle.count) || 0;
            bits.push(count === 0 ? 'No accepted community friends yet.' : `You have ${count} friend${count === 1 ? '' : 's'} in your Cuisine community.`);
          }
          const messageIntent = intents.find((item) => item.action === 'message');
          if (messageIntent?.name) {
            const draft = await requestJson<{ reply?: string; reason?: string; preview?: string; recipient?: { name: string } }>(
              `${getApiUrl()}/api/chloe/message`,
              { method: 'POST', body: JSON.stringify({ name: messageIntent.name, body: messageIntent.body || '', confirm: false }) },
              'Could not prepare that message.',
              15000,
            );
            bits.push(draft.reply || `Shall I message ${messageIntent.name}?`);
            if (draft.reason === 'confirm') {
              (sessionRef.current as { pendingMessage?: { name: string; body: string } }).pendingMessage = {
                name: draft.recipient?.name || messageIntent.name,
                body: draft.preview || messageIntent.body || '',
              };
            }
          }
          const line = bits.join(' ') || 'Sign in so I can use your Cuisine account securely.';
          push('chloe', line);
          speak(line);
        } catch {
          const line = 'Community actions need a signed-in account. I won’t invent friends or pretend a message was sent.';
          push('chloe', line);
          speak(line);
        }
        return;
      }
      if (turn.kind === 'pantry') {
        const stock = await kitchen.pantry().catch(() => []);
        const names = stock.map((item) => item.name).filter(Boolean);
        const preview = names.slice(0, 6).join(', ');
        const more = names.length > 6 ? ` and ${names.length - 6} more` : '';
        const line = turn.mode === 'access'
          ? (names.length
            ? `Yes, I can see your Cuisine pantry on this device. You’ve got ${names.length} item${names.length === 1 ? '' : 's'}${preview ? `: ${preview}${more}` : ''}. Want ideas from what’s there?`
            : 'Yes, I can read your Cuisine pantry on this device, but it’s empty right now. Add a few foods in My Pantry, or tell me what’s in the fridge.')
          : (names.length
            ? `Using your pantry, ${names.length} item${names.length === 1 ? '' : 's'}${preview ? `: ${preview}${more}` : ''}. Say what you feel like, or ask what you can cook.`
            : 'Your pantry looks empty on this device. Add foods in My Pantry, or list a few ingredients.');
        push('chloe', line);
        speak(line);
        return;
      }
      if (turn.kind === 'pantry_check') {
        const line = 'Which dish are we checking against your pantry? Name it and I’ll compare, I won’t invent what’s in your fridge.';
        push('chloe', line);
        speak(line);
        return;
      }
      // Broad “what can I eat?” → concrete ideas immediately (never bounce with “What sounds right?”).
      if ((turn.kind === 'decide' && turn.mode === 'ideas') || isUndecidedCookAsk(askText)) {
        const line = mealIdeasLine();
        (sessionRef.current as { lastTurn?: unknown }).lastTurn = {
          ...turn,
          kind: 'decide',
          mode: 'ideas',
          ideas: (turn as { ideas?: string[] }).ideas || ['Egg Fried Rice', 'Red Lentil Soup', 'Black Bean Quesadillas'],
          pick: (turn as { pick?: string }).pick || 'Egg Fried Rice',
        };
        push('chloe', line);
        speak(line);
        return;
      }
      if (turn.kind === 'recommend_category' || (turn.kind === 'decide' && turn.mode === 'category')) {
        const constraints = (turn as { constraints?: { countryName?: string } }).constraints || {};
        const ideas = Array.isArray((turn as { ideas?: string[] }).ideas) ? (turn as { ideas: string[] }).ideas : [];
        const pick = String((turn as { pick?: string }).pick || ideas[0] || '');
        const line = categoryIdeasLine({
          category: String((turn as { categoryLabel?: string; category?: string }).categoryLabel || (turn as { category?: string }).category || ''),
          countryName: constraints.countryName || '',
          pick,
          ideas,
        });
        (sessionRef.current as { lastTurn?: unknown }).lastTurn = {
          ...turn,
          kind: 'recommend_category',
          mode: 'category',
          ideas: ideas.length ? ideas : undefined,
          pick: pick || undefined,
        };
        push('chloe', line);
        speak(line);
        return;
      }
      if (turn.kind === 'decide' && turn.mode === 'ask') {
        const line = DECIDE_PROMPT;
        push('chloe', line);
        speak(line);
        return;
      }
      if (turn.kind === 'decide' && turn.mode === 'ask_guests') {
        const line = decideAskGuestsLine();
        push('chloe', line);
        speak(line);
        return;
      }
      if (turn.kind === 'decide' && turn.mode === 'ask_time') {
        const line = decideAskTimeLine(turn.constraints || {});
        push('chloe', line);
        speak(line);
        return;
      }
      if (turn.kind === 'decide' && turn.mode === 'ask_cuisine') {
        const line = decideAskCuisineLine();
        push('chloe', line);
        speak(line);
        return;
      }
      if (turn.kind === 'decide' && turn.mode === 'ask_meal') {
        const line = decideAskMealLine();
        push('chloe', line);
        speak(line);
        return;
      }
      if (turn.kind === 'guide') {
        const line = 'Let’s start with the dish we just picked. I’ll walk the heat, the timing, and how you know it’s ready, open the recipe card or say the dish name if you want a different one.';
        push('chloe', line);
        speak(line);
        return;
      }
      if (turn.kind === 'decide' && turn.mode === 'surprise') {
        const constraints = (turn.constraints || {}) as { meal?: string; mood?: string; minutes?: number; guests?: number; required?: string[] };
        const foods = (constraints.required || []).filter(Boolean);
        // Named foods (“I want to eat corn”) → GPT reply with concrete dishes, not a preference bounce.
        if (!foods.length) {
          const tired = /quick|easy/i.test(String(constraints.mood || '')) || (constraints.minutes != null && constraints.minutes <= 30);
          const line = tired
            ? 'Let’s keep it easy tonight. If you’ve got eggs and bread, I’d make scrambled eggs on toast. Ten minutes, one pan. Want to start, use your pantry, or hear another idea?'
            : `What sounds right for ${constraints.meal || 'tonight'}, something quick, from your pantry, or a surprise?`;
          push('chloe', line);
          speak(line);
          return;
        }
      }
      if (turn.kind === 'pause') {
        keepListening.current = false;
        stopEnglishVoice();
        stopMic();
        const line = chefLine('pause', { asked: content });
        push('chloe', line);
        setPhase('paused');
        speak(line, false);
        return;
      }
      if (turn.kind === 'continue') {
        keepListening.current = true;
        const line = chefLine('continue', { asked: content });
        push('chloe', line);
        speak(line, true);
        return;
      }
      if (turn.kind === 'chat') {
        const line = turn.mode === 'clarify_hear_or_eat'
          ? clarifyHearOrEatLine()
          : turn.mode === 'mic_check'
            ? micCheckLine({ spoken, cooking })
            : turn.mode === 'off_topic'
              ? 'That’s outside the kitchen for me. Want a quick meal idea, or a dish to walk through?'
              : turn.mode === 'clarify'
                ? 'Tell me a dish you want, or ask what you can eat and I’ll pick a few ideas.'
                : chefLine('hello', { asked: content, spoken, cooking });
        push('chloe', line);
        speak(line);
        return;
      }

      sessionRef.current = mergeChloeSession(sessionRef.current, {
        goal: content.slice(0, 80),
        mood: (turn.constraints as { mood?: string })?.mood || sessionRef.current.mood,
        constraints: turn.constraints || sessionRef.current.constraints,
        timeMinutes: (turn.constraints as { minutes?: number })?.minutes ?? sessionRef.current.timeMinutes,
        diet: (turn.constraints as { diet?: string })?.diet || sessionRef.current.diet,
      });

      let replyText = '';
      if (turn.kind === 'recipe' && (isMicCheck(String(turn.dish || '')) || isFakeHearDish(String(turn.dish || '')))) {
        replyText = micCheckLine({ spoken, cooking });
      } else if (shouldOfferAllergyAsk(sessionRef.current, askText)) {
        sessionRef.current = mergeChloeSession(sessionRef.current, { allergyAsked: true });
        replyText = clarifyingQuestion(sessionRef.current) || 'Before we start, any allergies or ingredients I should avoid?';
      } else {
        // Conversation-first: answer with GPT. Do not announce “finding a recipe card”.
        const clarify = clarifyingQuestion(sessionRef.current);
        const history = lines.slice(-8).map((line) => ({
          role: line.role === 'chloe' ? 'assistant' : 'user',
          content: line.text.slice(0, 900),
        }));
        const [pantry, life] = await Promise.all([
          kitchen.pantry().catch(() => []),
          kitchen.life().catch(() => null),
        ]);
        const result = await requestJson<{ reply?: string; error?: string; chefTurn?: unknown }>(
          `${getApiUrl()}/api/agent`,
          {
            method: 'POST',
            body: JSON.stringify({
              message: askText,
              history,
              pantry: pantry.map((item) => ({ name: item.name, amount: item.amount, unit: item.unit })),
              life,
              context: { lastTurn: prior },
            }),
          },
          'Chloe could not answer just now.',
          22000,
        ).catch(() => null);

        if (result?.chefTurn) {
          (sessionRef.current as { lastTurn?: unknown }).lastTurn = result.chefTurn;
        }

        if (result?.reply) {
          replyText = result.reply;
          if (clarify && !sessionRef.current.allergyAsked) replyText = `${replyText} ${clarify}`;
        } else if (turn.kind === 'draft') {
          replyText = `I can draft an AI-assisted ${turn.dish || 'recipe'}, labeled, not kitchen-tested. Want me to open the draft flow?`;
        } else if (turn.kind === 'recipe' && turn.dish && canDispatchRecipeLookup(askText, turn)) {
          // Clear retrieval intent only, never announce a catalog card hunt.
          replyText = `Got it, ${String(turn.dish).replace(/\b(?:chef|chloe)\b$/i, '').trim()}. Want the steps, a quicker version, or something else with that?`;
        } else if (turn.kind === 'recipe') {
          replyText = mealIdeasLine();
        } else if (turn.kind === 'decide') {
          replyText = mealIdeasLine();
        } else {
          replyText = 'Tell me a dish, what’s in the fridge, or how much time you have, I’ll meet you there.';
        }
        if (/look up|finds the card/i.test(replyText)) replyText = mealIdeasLine();
      }

      if ((turn as { micAck?: boolean }).micAck && replyText) {
        replyText = `${micCheckLine({ spoken, cooking: false })} ${replyText}`;
      }

      push('chloe', replyText);
      speak(replyText);
    } catch {
      const line = chefLine('trouble', { asked: content });
      push('chloe', line);
      speak(line);
    } finally {
      setBusy(false);
    }
  };

  const startListening = (opts: { earOnly?: boolean } = {}) => {
    const earOnly = Boolean(opts.earOnly);
    if (recognizer.current) return; // already open, no retap needed
    if (answeringVoice.current) return;
    if (busy && !earOnly) return;
    if (!earOnly) {
      // Explicit listen / tap: cut any leftover TTS, then hear.
      speakEpoch.current += 1;
      speakingRef.current = false;
      interruptEnglishVoice();
    }
    unlockEnglishVoice();
    setNote('');
    const scope = (Platform.OS === 'web' ? window : null) as unknown as {
      SpeechRecognition?: new () => SpeechListener;
      webkitSpeechRecognition?: new () => SpeechListener;
    } | null;
    const Ctor = scope?.SpeechRecognition || scope?.webkitSpeechRecognition;
    if (!Ctor) {
      setNote('This browser cannot hear you, use the keyboard.');
      setTyping(true);
      return;
    }
    const heard = new Ctor();
    heard.lang = 'en-US';
    heard.interimResults = true;
    heard.continuous = true; // keep the ear open; settle timer decides when a turn is done
    const flushVoice = () => {
      voiceSettle.current = null;
      const text = voiceBuffer.current.trim();
      voiceBuffer.current = '';
      setInterim('');
      if (!text || answeringVoice.current) {
        if (keepListening.current && !recognizer.current) setTimeout(() => startListening(), 400);
        return;
      }
      // Strip Chloe's own playback before any user turn is created.
      const cleaned = stripTtsEcho(text, lastSpoken.current);
      if (!cleaned || isLikelyTtsEcho(cleaned, lastSpoken.current)) {
        if (keepListening.current && !recognizer.current) setTimeout(() => startListening(), 400);
        return;
      }
      const prior = (sessionRef.current as { lastTurn?: { mode?: string; kind?: string; ideas?: string[] } })?.lastTurn;
      const sessionCtx = {
        active: Boolean(sessionRef.current?.activeRecipeId || prior?.kind === 'guide' || lines.length > 1),
        priorMode: prior?.mode || '',
        spoken: lastSpoken.current,
        ideas: Array.isArray(prior?.ideas) ? prior.ideas : [],
      };
      const gate = shouldAcceptVoiceTurn(cleaned, sessionCtx);
      if (!gate.ok) {
        // stay_silent, side talk / background / unfinished. Keep listening; never answer.
        if (gate.hold) {
          voiceBuffer.current = cleaned; // wait for the rest of the thought
        }
        if (keepListening.current && !recognizer.current) setTimeout(() => startListening(), 400);
        return;
      }
      answeringVoice.current = true;
      stopMic();
      void answer(cleaned, true).finally(() => {
        answeringVoice.current = false;
      });
    };
    const cutInIfSpeaking = (live: string) => {
      if (!speakingRef.current) return;
      const cleaned = stripTtsEcho(live, lastSpoken.current);
      if (!cleaned) return;
      const prior = (sessionRef.current as { lastTurn?: { mode?: string; kind?: string; ideas?: string[] } })?.lastTurn;
      const ok = shouldBargeInOnSpeech(cleaned, lastSpoken.current, {
        active: Boolean(sessionRef.current?.activeRecipeId || prior?.kind === 'guide' || lines.length > 1),
        priorMode: prior?.mode || '',
        ideas: Array.isArray(prior?.ideas) ? prior.ideas : [],
      });
      if (!ok) return;
      speakEpoch.current += 1;
      speakingRef.current = false;
      interruptEnglishVoice();
      setPhase('listening');
    };
    heard.onresult = (event) => {
      const parts = Array.from(event.results || []) as Array<{ isFinal?: boolean; 0?: { transcript?: string } }>;
      const live = parts.map((part) => part[0]?.transcript || '').join(' ').trim();
      const cleanedLive = stripTtsEcho(live, lastSpoken.current);
      setInterim(cleanedLive || '');
      // While she talks: real cook speech stops her immediately; TTS echo is ignored.
      if (cleanedLive) cutInIfSpeaking(cleanedLive);
      // Interim never submits. Only finalized segments accumulate, then we wait for silence.
      let gotFinal = false;
      for (const part of parts) {
        if (!part?.isFinal) continue;
        const piece = String(part[0]?.transcript || '').trim();
        if (!piece) continue;
        voiceBuffer.current = mergeVoiceFragments(voiceBuffer.current, piece);
        gotFinal = true;
      }
      if (!gotFinal) return;
      if (voiceSettle.current) clearTimeout(voiceSettle.current);
      // Trailing “I mean, because…” / thinking pause, give them room before we answer.
      const holdMs = /(?:i mean|because|so|and then|um+|uh+)\s*$/i.test(voiceBuffer.current) ? 2200 : 1100;
      voiceSettle.current = setTimeout(flushVoice, holdMs);
    };
    heard.onerror = (event) => {
      const kind = event?.error || '';
      if (kind === 'aborted' || kind === 'no-speech') {
        if (keepListening.current && !answeringVoice.current) {
          const again = speakingRef.current ? { earOnly: true } : {};
          setTimeout(() => startListening(again), 450);
        }
        return;
      }
      setNote(voiceError(kind));
    };
    heard.onend = () => {
      recognizer.current = null;
      // If we still have buffered finals, the settle timer will flush; otherwise re-arm.
      if (!voiceSettle.current && voiceBuffer.current.trim()) {
        voiceSettle.current = setTimeout(flushVoice, 400);
        return;
      }
      if (keepListening.current && !answeringVoice.current) {
        if (!speakingRef.current) setPhase('idle');
        const again = speakingRef.current ? { earOnly: true } : {};
        setTimeout(() => startListening(again), 450);
        return;
      }
      if (!speakingRef.current) setPhase('idle');
    };
    try {
      recognizer.current = heard;
      heard.start();
      keepListening.current = true;
      if (!earOnly) setPhase('listening');
    } catch {
      setNote('Microphone could not start, type instead.');
      setTyping(true);
    }
  };

  const listen = () => {
    // Mic button: if already listening, pause; otherwise start (or barge in while speaking).
    if (phase === 'listening' || recognizer.current) {
      keepListening.current = false;
      stopMic();
      setPhase('paused');
      setNote('Paused. Tap the circle when you want to talk again.');
      return;
    }
    keepListening.current = true;
    startListening();
  };

  const openMode = (request: AssistantRequest = {}) => {
    returnRef.current = request.returnTo || { pathname };
    sessionRef.current = mergeChloeSession(sessionRef.current, { returnTo: returnRef.current });
    unlockEnglishVoice();
    setEntering(true);
    setOpen(true);
    setPhase('idle');
    keepListening.current = true;
    if (!reduce) {
      fade.setValue(0);
      Animated.timing(fade, { toValue: 1, duration: 360, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(() => setEntering(false));
    } else {
      fade.setValue(1);
      setEntering(false);
    }
    if (!lines.length) {
      const hello = GREETING;
      push('chloe', hello);
      if (request.listen !== false) {
        setTimeout(() => speak(hello, true), 280);
      }
    } else if (request.listen !== false) {
      setTimeout(() => startListening(), 280);
    }
    if (request.text?.trim()) setTimeout(() => void answer(request.text!.trim()), 400);
  };

  const closeMode = () => {
    stopMic();
    stopEnglishVoice();
    stopCamera();
    keepListening.current = false;
    setPhase('idle');
    const back = returnRef.current?.pathname;
    if (!reduce) {
      Animated.timing(fade, { toValue: 0, duration: 280, useNativeDriver: true }).start(() => {
        setOpen(false);
        if (back && back !== pathname) router.push(back as never);
      });
    } else {
      setOpen(false);
      if (back && back !== pathname) router.push(back as never);
    }
  };

  const openModeRef = useRef(openMode);
  openModeRef.current = openMode;

  useEffect(() => onAssistantRequest((request) => {
    if (request.immersive === false) return;
    if (request.immersive !== true && !request.listen) return;
    openModeRef.current(request);
  }), []);

  useEffect(() => () => {
    stopMic();
    stopEnglishVoice();
    stopCamera();
  }, []);

  async function startCamera() {
    if (Platform.OS !== 'web' || !navigator.mediaDevices?.getUserMedia) {
      setNote('Camera preview needs the browser. You can still describe what you see.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' } },
      });
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = stream;
      setCameraOn(true);
      setPhase('camera');
      requestAnimationFrame(() => {
        const node = videoRef.current;
        if (!node) return;
        node.srcObject = stream;
        void node.play().catch(() => undefined);
      });
    } catch {
      setNote('Camera permission denied. Chloe stays helpful by voice and text.');
      setPhase('idle');
    }
  }

  async function captureLook() {
    if (!videoRef.current || Platform.OS !== 'web') return;
    try {
      setBusy(true);
      setPhase('thinking');
      const video = videoRef.current;
      const canvas = document.createElement('canvas');
      canvas.width = Math.min(1280, video.videoWidth || 640);
      canvas.height = Math.min(960, video.videoHeight || 480);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('canvas');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
      stopCamera();
      const look = await requestJson<{ observation?: string; reply?: string; items?: { name: string; uncertain?: boolean }[] }>(
        `${getApiUrl()}/api/chloe/look`,
        { method: 'POST', body: JSON.stringify({ image: dataUrl, ask: draft.trim() || 'What do you see? Help me cook safely.' }) },
        'Chloe could not read that photo.',
        45000,
      );
      const items = (look.items || []).map((item) => item.name).filter(Boolean);
      if (items.length) {
        sessionRef.current = mergeChloeSession(sessionRef.current, {
          pantry: [...new Set([...(sessionRef.current.pantry || []), ...items])].slice(0, 40),
          visionNote: 'Still photo only, not live vision.',
        });
      }
      const reply = look.reply
        || look.observation
        || (items.length
          ? `From this still photo I can see: ${items.slice(0, 6).join(', ')}. I cannot confirm doneness or safety from appearance alone, what’s the internal temperature if this is meat?`
          : 'I could not clearly identify food in that still photo. Describe what you see, or try a sharper shot of the label.');
      push('user', draft.trim() || 'Chloe, look at this.');
      push('chloe', reply);
      setDraft('');
      speak(reply);
    } catch {
      const line = 'I could not read that photo. Describe the label or the pan, and I’ll help without guessing safety.';
      push('chloe', line);
      speak(line);
    } finally {
      setBusy(false);
      stopCamera();
    }
  }

  if (!open) return null;

  const statusLabel = {
    idle: 'Ready when you are',
    listening: 'Listening, I’m with you',
    thinking: 'Thinking with you…',
    speaking: 'Speaking, just talk to cut in',
    paused: 'Paused. Tap to talk again',
    camera: 'Still photo, not live vision',
    offline: 'Connection interrupted',
  }[phase];

  const live = phase === 'listening' || phase === 'speaking' || phase === 'thinking';
  const micLive = phase === 'listening' || phase === 'speaking';
  const lastChloe = [...lines].reverse().find((line) => line.role === 'chloe');
  const history = lines.filter((line) => line.id !== lastChloe?.id).slice(-8);
  const orbScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, phase === 'speaking' ? 1.07 : 1.035] });
  const ringScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] });
  const ringOpacity = glow.interpolate({ inputRange: [0.32, 1], outputRange: [0.2, 0.55] });
  const signal = phase === 'speaking' ? GOLD : phase === 'listening' ? LIME : phase === 'thinking' ? '#9CC9AE' : 'rgba(243,245,241,0.35)';

  const resetThread = () => {
    interruptEnglishVoice();
    stopMic();
    setLines([]);
    setInterim('');
    setNote('');
    setDraft('');
    AsyncStorage.multiRemove([THREAD_KEY, SESSION_KEY]).catch(() => undefined);
    sessionRef.current = emptyChloeSession();
    const hello = GREETING;
    push('chloe', hello);
    keepListening.current = true;
    setPhase('idle');
    speak(hello, true);
  };

  const onMicPress = () => {
    if (phase === 'speaking' || phase === 'thinking' || (phase === 'listening' && speakingRef.current)) {
      keepListening.current = false;
      speakEpoch.current += 1;
      speakingRef.current = false;
      interruptEnglishVoice();
      stopMic();
      setBusy(false);
      setPhase('paused');
      setNote('Paused. Tap the circle when you want to talk again.');
      return;
    }
    if (phase === 'paused') {
      keepListening.current = true;
      setPhase('idle');
      setNote('');
      startListening();
      return;
    }
    listen();
  };

  return (
    <Animated.View
      accessibilityViewIsModal
      style={[styles.root, { opacity: fade, paddingTop: insets.top + 10, paddingBottom: Math.max(insets.bottom, 16) }]}
    >
      <View style={styles.atmosphere} pointerEvents="none" />
      <View style={styles.vignette} pointerEvents="none" />

      <View style={styles.topRow}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to Cuisine" onPress={closeMode} style={styles.topBtn} hitSlop={8}>
          <Text style={styles.topBtnText}>Back</Text>
        </Pressable>
        <Text accessibilityRole="header" style={styles.brand}>{CHEF_NAME}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Start a new chat" onPress={resetThread} style={styles.topBtn} hitSlop={8}>
          <Text style={styles.topBtnText}>New</Text>
        </Pressable>
      </View>

      <Animated.View style={[styles.stage, { transform: [{ translateY: reduce ? 0 : stageLift }] }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={micLive ? 'Pause Chloe' : phase === 'paused' ? 'Resume listening' : 'Talk with Chloe'}
          onPress={onMicPress}
          style={styles.presenceHit}
        >
          <Animated.View style={[styles.presence, { transform: [{ scale: reduce ? 1 : orbScale }], opacity: reduce ? 0.94 : glow }]}>
            <Animated.View style={[styles.ringOuter, { borderColor: signal, transform: [{ scale: reduce ? 1 : ringScale }], opacity: reduce ? 0.35 : ringOpacity }]} />
            <View style={[styles.ringMid, { borderColor: phase === 'speaking' ? 'rgba(217,190,140,0.4)' : 'rgba(203,224,106,0.32)' }]} />
            <View style={[styles.core, {
              backgroundColor: phase === 'paused' ? 'rgba(243,245,241,0.16)' : micLive ? LIME : GOLD,
            }]}>
              <View style={styles.waveInCore} accessibilityLabel={phase === 'speaking' ? 'Speaking' : 'Listening'}>
                {(phase === 'paused' ? [0.35, 0.35, 0.35, 0.35, 0.35] : WAVE_HEIGHTS.slice(0, 7)).map((height, i) => (
                  <Animated.View
                    key={i}
                    style={{
                      width: 3,
                      height: 22 * height,
                      borderRadius: 99,
                      backgroundColor: phase === 'paused' ? IVORY : '#10160F',
                      opacity: phase === 'paused' ? 0.45 : live ? wave : 0.55,
                      transform: [{ scaleY: reduce || !live || phase === 'paused' ? 1 : wave }],
                    }}
                  />
                ))}
              </View>
            </View>
          </Animated.View>
        </Pressable>

        <View style={styles.statusRow} accessibilityLiveRegion="polite">
          <View style={[styles.livePip, { backgroundColor: live ? signal : 'rgba(243,245,241,0.25)' }]} />
          <Text style={styles.status}>{entering ? 'Waking up…' : statusLabel}</Text>
        </View>
      </Animated.View>

      <ScrollView
        style={styles.transcript}
        contentContainerStyle={styles.transcriptInner}
        accessibilityLabel="Conversation"
        showsVerticalScrollIndicator={false}
      >
        {lastChloe ? (
          <Text style={styles.featureText}>{lastChloe.text}</Text>
        ) : null}
        {history.map((line) => (
          <Text
            key={line.id}
            style={[styles.lineText, line.role === 'user' ? styles.lineUser : styles.lineChloe]}
          >
            {line.role === 'user' ? `You  ${line.text}` : line.text}
          </Text>
        ))}
        {interim ? <Text style={styles.interim}>{interim}</Text> : null}
        {note ? <Text style={styles.note}>{note}</Text> : null}
      </ScrollView>

      {cameraOn ? (
        <View style={styles.cameraPanel}>
          <Text style={styles.cameraNote}>Still photo only. Chloe will not certify food as safe from appearance alone.</Text>
          {/* @ts-expect-error web video */}
          <video ref={videoRef} muted playsInline style={{ width: '100%', maxHeight: 180, borderRadius: 18, objectFit: 'cover', backgroundColor: '#0A0D0B' }} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable accessibilityRole="button" onPress={() => void captureLook()} style={styles.captureBtn}>
              <Text style={styles.captureText}>{busy ? 'Reading…' : 'Show Chloe'}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={stopCamera} style={styles.secondaryBtn}>
              <Text style={styles.secondaryText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {typing ? (
        <View style={styles.typeRow}>
          <TextInput
            accessibilityLabel="Type to Chloe"
            value={draft}
            onChangeText={setDraft}
            placeholder="Type to Chloe…"
            placeholderTextColor="rgba(243,245,241,0.4)"
            style={styles.input}
            onSubmitEditing={() => { void answer(draft, false); setTyping(false); }}
          />
          <Pressable accessibilityRole="button" accessibilityLabel="Send" onPress={() => { void answer(draft, false); setTyping(false); }} style={styles.send}>
            <Icon name="sparkle" size={18} color="#10160F" />
          </Pressable>
        </View>
      ) : null}

      <View style={styles.tools}>
        <Pressable accessibilityRole="button" accessibilityLabel="Show Chloe the camera" onPress={() => void startCamera()} style={styles.toolBtn} hitSlop={6}>
          <Icon name="camera" size={18} color={MUTED} />
          <Text style={styles.toolLabel}>Show</Text>
        </Pressable>
        <View style={styles.toolRule} />
        <Pressable accessibilityRole="button" accessibilityLabel="Type instead" onPress={() => setTyping((value) => !value)} style={styles.toolBtn} hitSlop={6}>
          <Icon name="pen" size={18} color={MUTED} />
          <Text style={styles.toolLabel}>Type</Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 5000,
    backgroundColor: NIGHT,
    paddingHorizontal: 20,
    ...(Platform.OS === 'web' ? {
      position: 'fixed',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      width: '100vw',
      height: '100dvh',
    } as object : null),
  },
  atmosphere: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: NIGHT,
    ...(Platform.OS === 'web' ? {
      backgroundImage: [
        'radial-gradient(ellipse 80% 55% at 50% 18%, rgba(15,61,50,0.85), transparent 70%)',
        'radial-gradient(ellipse 70% 45% at 50% 88%, rgba(203,224,106,0.12), transparent 60%)',
        'radial-gradient(ellipse 50% 35% at 78% 42%, rgba(217,190,140,0.12), transparent 55%)',
        'linear-gradient(180deg, #070B09 0%, #0A1210 48%, #070B09 100%)',
      ].join(', '),
    } as object : null),
  },
  vignette: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'transparent',
    ...(Platform.OS === 'web' ? {
      backgroundImage: 'radial-gradient(ellipse at center, transparent 38%, rgba(0,0,0,0.55) 100%)',
    } as object : null),
  },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  topBtn: { minHeight: 44, justifyContent: 'center', minWidth: 64 },
  topBtnText: { color: MUTED, fontFamily: 'Figtree_600SemiBold', fontSize: 15 },
  brand: {
    color: IVORY,
    fontFamily: 'Figtree_700Bold',
    fontSize: 22,
    letterSpacing: -0.4,
  },
  stage: { alignItems: 'center', paddingTop: 28, gap: 14 },
  presenceHit: { alignItems: 'center', justifyContent: 'center' },
  presence: { width: 180, height: 180, alignItems: 'center', justifyContent: 'center' },
  ringOuter: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    borderWidth: 1.5,
    backgroundColor: 'rgba(15,61,50,0.3)',
  },
  ringMid: {
    position: 'absolute',
    width: 128,
    height: 128,
    borderRadius: 64,
    borderWidth: 1,
    backgroundColor: 'rgba(203,224,106,0.05)',
  },
  core: {
    width: 78,
    height: 78,
    borderRadius: 39,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: LIME,
    shadowOpacity: 0.4,
    shadowRadius: 24,
  },
  waveInCore: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    height: 28,
  },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  livePip: { width: 7, height: 7, borderRadius: 4 },
  status: { color: MUTED, fontFamily: 'Figtree_500Medium', fontSize: 15 },
  transcript: { flexGrow: 1, flexShrink: 1, marginTop: 28, maxHeight: 280 },
  transcriptInner: { gap: 14, paddingBottom: 12, paddingHorizontal: 4 },
  featureText: {
    color: IVORY,
    fontFamily: 'Figtree_600SemiBold',
    fontSize: 22,
    letterSpacing: -0.3,
    lineHeight: 30,
  },
  lineUser: { alignSelf: 'flex-end', textAlign: 'right', color: GOLD },
  lineChloe: { alignSelf: 'flex-start', color: 'rgba(243,245,241,0.72)' },
  lineText: { fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 22, maxWidth: '92%' },
  interim: { color: LIME, fontFamily: 'Figtree_500Medium', fontSize: 15, lineHeight: 22 },
  note: { color: GOLD, fontFamily: 'Figtree_500Medium', fontSize: 13, lineHeight: 18 },
  cameraPanel: {
    gap: 10,
    marginBottom: 10,
    padding: 14,
    borderRadius: 18,
    backgroundColor: 'rgba(23,28,25,0.72)',
    borderWidth: 1,
    borderColor: 'rgba(243,245,241,0.08)',
  },
  cameraNote: { color: MUTED, fontFamily: 'Figtree_400Regular', fontSize: 13, lineHeight: 18 },
  captureBtn: { minHeight: 44, paddingHorizontal: 16, borderRadius: 14, backgroundColor: LIME, justifyContent: 'center' },
  captureText: { color: '#10160F', fontFamily: 'Figtree_700Bold', fontSize: 14 },
  secondaryBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(243,245,241,0.2)',
    justifyContent: 'center',
  },
  secondaryText: { color: IVORY, fontFamily: 'Figtree_600SemiBold', fontSize: 14 },
  typeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  input: {
    flex: 1,
    minHeight: 52,
    borderRadius: 16,
    paddingHorizontal: 16,
    color: IVORY,
    fontFamily: 'Figtree_400Regular',
    fontSize: 16,
    backgroundColor: 'rgba(23,28,25,0.85)',
    borderWidth: 1,
    borderColor: 'rgba(243,245,241,0.12)',
  },
  send: { width: 52, height: 52, borderRadius: 16, backgroundColor: LIME, alignItems: 'center', justifyContent: 'center' },
  tools: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
    paddingTop: 10,
    minHeight: 48,
  },
  toolBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 8 },
  toolLabel: { color: MUTED, fontFamily: 'Figtree_600SemiBold', fontSize: 14 },
  toolRule: { width: 1, height: 16, backgroundColor: 'rgba(243,245,241,0.18)' },
});
