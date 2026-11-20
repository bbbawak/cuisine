import { parseWeekPlanSave } from '@/lib/chloePlan';
import { draftVoiceWeek, readVoiceWeek, saveVoiceWeek, suggestVoiceWeek, type WeekDraft } from '@/lib/weekVoice';
import type { Meal } from '@/lib/plan';
import { useExpiryAlerts } from '@/features/assistant/useExpiryAlerts';
import { useDinnerPlan } from '@/features/assistant/useDinnerPlan';
import { pickPhoto } from '@/lib/photo';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { usePathname, useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  AppState,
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
import { requestJson } from '@/lib/http';
import { kitchen } from '@/lib/kitchen';
import { getApiUrl } from '@/utils/api';
import { chefApi } from '@/lib/chefApi';
import { createVoiceTransport } from '@/lib/voiceTransport';
import type { VoiceTransport } from '@/lib/voiceTypes';
import { carryOut, makeLiveHandlers, pantryForVoice, readPantryExpiries, type PendingAsk } from '@/features/voice/liveToolBridge';
import { completedVoiceCalls, runLiveTool, toolReplyEvents } from '../../../shared/live-tools';
import { clarifyingQuestion, emptyChloeSession, mergeChloeSession, shouldOfferAllergyAsk } from '../../../shared/chloe-session.js';
import { GREETING, CHEF_NAME, categoryIdeasLine, chefLine, clarifyHearOrEatLine, isEmergencyTalk, isFakeHearDish, isMicCheck, isSeriousTalk, isSocialConversation, mealIdeasLine, micCheckLine, seriousLine, splitMicCheckRequest } from '../../../shared/chef-voice.js';
import { advanceCookGuide } from '../../../shared/cook-guide.js';
import {
  DECIDE_PROMPT,
  decideAskCuisineLine,
  decideAskGuestsLine,
  decideAskMealLine,
  decideAskTimeLine,
  interpretChefChatTurn,
  isUndecidedCookAsk,
} from '../../../shared/chef-turn.js';
import { canDispatchRecipeLookup } from '../../../shared/chloe-voice-gate.js';

type VoicePhase = 'idle' | 'listening' | 'thinking' | 'speaking' | 'paused' | 'camera' | 'offline';
type Line = { id: number; role: 'user' | 'chloe'; text: string };
const THREAD_KEY = 'cuisine.chloe.mode.thread.v1';
const HISTORY_LIMIT = 40;
const SESSION_KEY = 'cuisine.chloe.mode.session.v1';
/** Atelier craft palette, forest night, lime signal, warm ivory (not purple AI). */
const NIGHT = '#070B09';
const FOREST = '#0F3D32';
const LIME = '#CBE06A';
const GOLD = '#D9BE8C';
const IVORY = '#F3F5F1';
const MUTED = 'rgba(243,245,241,0.58)';
const WAVE_HEIGHTS = [0.28, 0.48, 0.72, 0.95, 0.62, 0.88, 0.4, 0.7, 0.52, 0.82, 0.35, 0.6];

/**
 * Immersive full-screen Chloe Mode, storyboard voice experience.
 * Preserves return route; does not destroy conversation on Back.
 */
export function ChloeMode({ accountId }: { accountId?: string }) {
  const dinner = useDinnerPlan(accountId);
  useExpiryAlerts(accountId);
  const threadKey = accountId ? `${THREAD_KEY}.${accountId}` : THREAD_KEY;
  const sessionKey = accountId ? `${SESSION_KEY}.${accountId}` : SESSION_KEY;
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
  // A single Realtime connection owns the microphone inside Chloe.
  const realtime = useRef<VoiceTransport | null>(null);
  const realtimeAbort = useRef<AbortController | null>(null);
  const entry = useRef<AssistantRequest>({});
  const captions = useRef(new Set<string>());
  const voiceTurn = useRef(0);
  const responseTurns = useRef(new Map<string, number>());
  const transcriptRef = useRef<ScrollView>(null);
  const realtimeCalls = useRef(new Set<string>());
  const [realtimeOn, setRealtimeOn] = useState(false);
  const [voiceEngine, setVoiceEngine] = useState<'connecting' | 'live' | 'off'>('off');
  const voiceLog = useRef<{ at: number; event: string; detail: string }[]>([]);
  const respondingRef = useRef(false);
  const reconnectAttempted = useRef(false);
  const playbackBlocked = useRef(false);
  const opening = useRef(0);
  const restored = useRef<Promise<void> | null>(null);
  const [weekDraft, setWeekDraft] = useState<WeekDraft | null>(null);
  const [weekSaved, setWeekSaved] = useState(false);
  const savingWeek = useRef(false);
  const [messageDraft, setMessageDraft] = useState<{ lookup: string; id: string; to: string; body: string } | null>(null);
  const sendingMessage = useRef(false);
  const [cartReady, setCartReady] = useState(false);
  const confirmationBusy = useRef(false);
  const [pendingAsk, setPendingAsk] = useState<PendingAsk | null>(null);
  const [busy, setBusy] = useState(false);
  const [photoRequest, setPhotoRequest] = useState<string | null>(null);
  const pickingPhoto = useRef(false);
  const [entering, setEntering] = useState(false);
  const sessionRef = useRef(emptyChloeSession());
  const returnRef = useRef<AssistantRequest['returnTo'] | null>(null);
  const nextId = useRef(1);
  const keepListening = useRef(true);
  // Voice callbacks outlive the render that created them, so they read the conversation from a ref.
  const linesRef = useRef<Line[]>([]);
  const pulse = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0.4)).current;
  const wave = useRef(new Animated.Value(0.35)).current;
  const fade = useRef(new Animated.Value(0)).current;
  const stageLift = useRef(new Animated.Value(18)).current;

  useEffect(() => {
    restored.current = AsyncStorage.multiGet([threadKey, sessionKey]).then((rows) => {
      try {
        const thread = rows[0]?.[1] ? JSON.parse(rows[0][1]) as Line[] : [];
        if (Array.isArray(thread) && thread.length) {
          linesRef.current = thread.slice(-HISTORY_LIMIT);
          setLines(linesRef.current);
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
    AsyncStorage.setItem(threadKey, JSON.stringify(lines.slice(-HISTORY_LIMIT))).catch(() => undefined);
    AsyncStorage.setItem(sessionKey, JSON.stringify(sessionRef.current)).catch(() => undefined);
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

  const voiceEngineRef = useRef(voiceEngine);
  voiceEngineRef.current = voiceEngine;
  const logVoice = (event: string, detail = '') => {
    voiceLog.current = [...voiceLog.current, { at: Date.now(), event, detail: detail.slice(0, 160) }].slice(-40);
    if (typeof window !== 'undefined') {
      (window as unknown as { __chloeVoice?: unknown }).__chloeVoice = {
        engine: voiceEngineRef.current,
        events: voiceLog.current,
      };
    }
  };

  const liveContext = (life: Awaited<ReturnType<typeof kitchen.life>> | null) => {
    const foodRules = (life?.people || []).flatMap((person) => person.rules || [])
      .filter((rule) => rule.kind !== 'dislike').slice(0, 24)
      .map((rule) => ({ kind: rule.kind, food: rule.custom || rule.id }));
    const dietaryContext = life && (life.diets?.length || foodRules.length || life.medical?.includes('celiac'))
      ? `Saved household dietary restrictions (apply when cooking for the household): ${JSON.stringify({
        diets: life.diets, foodRules, celiac: life.medical?.includes('celiac'),
      })}`
      : '';
    return {
      diet: dietaryContext,
      history: [...(entry.current.history || []), ...linesRef.current.map(({ role, text }) => ({
        role: role === 'chloe' ? 'assistant' as const : 'user' as const,
        text: text.slice(0, 900),
      }))].slice(-HISTORY_LIMIT),
    };
  };

  // Typed chat keeps its text response on screen while the mic is off.
  const finishTyping = () => setPhase((current) => current === 'thinking' ? 'idle' : current);

  const push = (role: Line['role'], text: string) => {
    const line = { id: nextId.current++, role, text };
    linesRef.current = [...linesRef.current, line].slice(-HISTORY_LIMIT);
    setLines(linesRef.current);
    return line;
  };

  const weekAction = async (name: string, args: Record<string, unknown>) => {
    const epoch = opening.current;
    if (name === 'get_week_plan') return readVoiceWeek();
    if (name === 'suggest_week_meals') return suggestVoiceWeek(String(args.preference), args.meal as Meal, accountId);
    try {
      const draft = await draftVoiceWeek(args.recipes as Parameters<typeof draftVoiceWeek>[0], args.save_recipes === 'yes');
      if (epoch !== opening.current) return { ok: false, error: 'The plan preview is no longer active.' };
      setWeekDraft(draft);
      return { ok: true, status: 'awaiting_cook_confirmation', meals: draft.placements.map((item) => ({
        title: item.recipe.title, date: item.date, meal: item.meal, servings: item.cookFor, replaces: item.replaces,
      })) };
    } catch (problem) { return { ok: false, error: problem instanceof Error ? problem.message : 'Could not prepare this week.' }; }
  };

  const saveWeekDraft = async () => {
    if (!weekDraft || savingWeek.current) return;
    const epoch = opening.current;
    savingWeek.current = true;
    try {
      const result = await saveVoiceWeek(weekDraft);
      if (epoch !== opening.current) return;
      setWeekSaved(true);
      setNote(`Your meals are on the calendar. ${result.grocery ? 'Shopping list updated.' : 'Shopping list could not update.'}${weekDraft.saveRecipes ? (result.saved ? ' Recipes saved to Cookbook.' : ' Cookbook saves did not finish.') : ''}`);
      setWeekDraft(null);
    } catch (problem) {
      if (epoch === opening.current) setNote(problem instanceof Error ? problem.message : 'Could not save your week.');
    } finally { savingWeek.current = false; }
  };

  const prepareMessage = async (recipient: string, body: string) => {
    const epoch = opening.current;
    const draft = await requestJson<{ reply?: string; reason?: string; preview?: string; recipient?: { id?: string; name: string; username?: string } }>(
      `${getApiUrl()}/api/chloe/message`,
      { method: 'POST', body: JSON.stringify({ name: recipient, body, confirm: false }) },
      'Could not prepare that message.',
    );
    if (epoch !== opening.current) return { ok: false, error: 'Chloe was closed before the message was ready.' };
    if (draft.reason !== 'confirm' || !draft.recipient?.id || !draft.preview) {
      return { ok: false, error: draft.reason === 'confirm' ? 'That recipient has no deliverable Cuisine inbox.' : draft.reply || 'Could not find that recipient.' };
    }
    const to = draft.recipient.username ? `${draft.recipient.name} (@${draft.recipient.username})` : draft.recipient.name;
    setMessageDraft({ lookup: recipient, id: draft.recipient.id, to, body: draft.preview });
    return { ok: true, status: 'awaiting_cook_confirmation', to, preview: draft.preview };
  };

  const sendMessage = async () => {
    if (!messageDraft || sendingMessage.current) return;
    sendingMessage.current = true;
    const epoch = opening.current;
    const draft = messageDraft;
    setMessageDraft(null);
    try {
      const result = await requestJson<{ sent?: boolean; reply?: string }>(
        `${getApiUrl()}/api/chloe/message`,
        { method: 'POST', body: JSON.stringify({ name: draft.lookup, body: draft.body, confirm: true, expectedRecipientId: draft.id }) },
        'Could not confirm delivery.',
      );
      if (epoch !== opening.current) return;
      const line = result.sent ? `Sent to ${draft.to} in Cuisine.` : result.reply || 'Cuisine could not confirm delivery.';
      push('chloe', line);
      setNote(line);
    } catch {
      if (epoch === opening.current) setNote('Cuisine couldn’t confirm delivery. Check your inbox before retrying.');
    } finally {
      sendingMessage.current = false;
    }
  };

  const answer = async (asked: string) => {
    const spoken = false;
    const content = asked.trim();
    if (!content) return;
    if (realtime.current) {
      voiceTurn.current += 1;
      logVoice('realtime-text');
      push('user', content);
      if (respondingRef.current) realtime.current.send({ type: 'response.cancel' });
      realtime.current.send({ type: 'output_audio_buffer.clear' });
      realtime.current.send({ type: 'conversation.item.create', item: { type: 'message', role: 'user', content: [{ type: 'input_text', text: content }] } });
      realtime.current.send({ type: 'response.create' });
      return;
    }
    const turnOpening = opening.current;
    setBusy(true);
    setPhase('thinking');
    setInterim('');
    push('user', content);

    const finish = (line: string, turn: Record<string, unknown>) => {
      if (turnOpening !== opening.current) return;
      (sessionRef.current as { lastTurn?: unknown }).lastTurn = turn;
      push('chloe', line);

    };

    let agentTried = false;
    const askAgent = async (message: string, prior: unknown) => {
      const history = linesRef.current.slice(0, -1).map((line) => ({
        role: line.role === 'chloe' ? 'assistant' : 'user',
        content: line.text.slice(0, 900),
      }));
      const [pantry, life] = await Promise.all([
        pantryForVoice().catch(() => []),
        kitchen.life().catch(() => null),
      ]);
      const result = await requestJson<{ reply?: string; error?: string; chefTurn?: unknown }>(
        `${getApiUrl()}/api/agent`,
        {
          method: 'POST',
          body: JSON.stringify({
            message,
            history,
            pantry,
            spoken,
            life,
            context: { lastTurn: prior },
          }),
        },
        'Chloe could not answer just now.',
        22000,
      ).catch((error: { body?: { reason?: string } }) => {
        const reason = error?.body?.reason || '';
        if (reason === 'ai_credit') setNote('Chloe’s AI is out of credit (OpenAI billing), so she is using short built-in answers.');
        else if (reason === 'limit') setNote('You have reached this hour’s limit for AI answers, so Chloe is using short built-in answers.');
        return null;
      });
      if (turnOpening !== opening.current) return '';
      if (result?.chefTurn) (sessionRef.current as { lastTurn?: unknown }).lastTurn = result.chefTurn;
      return String(result?.reply || '').trim();
    };
    // Ask about allergies once, after a real answer, never instead of one. Saved allergies are already
    // enforced by the server, so the question is skipped when the household has any.
    const withAllergyAskOnce = (reply: string, asked: string) => {
      if (!shouldOfferAllergyAsk(sessionRef.current, asked)) return reply;
      sessionRef.current = mergeChloeSession(sessionRef.current, { allergyAsked: true });
      return `${reply} Any allergies or foods I should keep out?`;
    };

    try {
      if (/\b(?:expir(?:e|es|ing|ed|ation)|best[- ]before)\b/i.test(content) && /\b(?:what|which|check|show|list|anything)\b/i.test(content)) {
        const dates = await readPantryExpiries();
        const entries = (dates.items || []).slice(0, 7).map((item) => `${item.name} · ${item.date}`).join('; ');
        finish(dates.ok ? (entries || 'There are no saved dates due in the next seven days.') : dates.error || 'Could not check pantry dates.', { kind: 'chat' });
        return;
      }
      if (/^suggest new dinner ideas for my week[.!]?$/i.test(content)) {
        const ideas = await suggestVoiceWeek('new', 'dinner', accountId);
        const picks = ideas.recipes.slice(0, 4).map((item) => item.title).join(', ');
        finish(picks ? `Try ${picks}. Tell me which day you’d like one on.` : 'No new dinners match your current settings.', { kind: 'chat' });
        return;
      }
      if (/^help me plan my week\./i.test(content)) {
        finish('What would you like to cook this week? Give me a dish and a day, or ask for new dinner ideas.', { kind: 'chat' });
        return;
      }
      const weekly = parseWeekPlanSave(content);
      if (weekly?.placements.length) {
        const defaults = await kitchen.planPrefs();
        const recipes = [];
        for (const placement of weekly.placements) {
          const candidates = (await chefApi.search(placement.dish)).recipes || [];
          const needle = placement.dish.toLowerCase();
          const exact = candidates.find((candidate) => candidate.title.toLowerCase() === needle)
            || candidates.find((candidate) => candidate.title.toLowerCase().startsWith(needle + ' '));
          if (!exact) {
            finish(`I couldn’t match ${placement.dish} to a recipe. Try the exact title from your cookbook.`, { kind: 'chat' });
            return;
          }
          recipes.push({
            recipe_id: exact.id, weekday: placement.weekday, meal: placement.meal,
            servings: placement.cookFor || weekly.defaultServings || defaults.servings,
          });
        }
        if (turnOpening !== opening.current) return;
        const preview = await weekAction('draft_week_meals', { recipes, save_recipes: weekly.saveRecipes ? 'yes' : 'no' });
        finish(preview.ok ? 'Your week is ready to review. Tap Save week to add the meals.' : ('error' in preview ? preview.error : '') || 'Could not prepare your week.', { kind: 'chat' });
        return;
      }
      if (isEmergencyTalk(content)) {
        finish(seriousLine(content), { kind: 'chat', mode: 'serious', original: content });
        return;
      }

      const cooking = Boolean(sessionRef.current?.activeRecipeId || sessionRef.current?.lastTurn?.kind === 'guide' || sessionRef.current?.lastTurn?.kind === 'cook_talk');
      const prior = (sessionRef.current as { lastTurn?: { kind?: string; mode?: string; ideas?: string[]; cook?: Record<string, unknown>; dish?: string } })?.lastTurn || null;
      const guided = advanceCookGuide(content, prior);
      if (guided?.openHref) router.push(guided.openHref as never);
      const folded = content.toLowerCase().replace(/[^a-z0-9\s']/g, ' ').replace(/\s+/g, ' ').trim();

      if (!/\b(?:pantry|my kitchen)\b/.test(folded) && /what do you think i can (?:eat|cook|make)|what (?:should|can) i (?:eat|cook)|i(?:'m| am) hungry|give me (?:ideas|options)/.test(folded)) {
        // Ideas come from the model, which sees the pantry and saved diets. The fixed three are a fallback.
        agentTried = true;
        const ideas = await askAgent(content, prior);
        if (turnOpening !== opening.current) return;
        if (ideas) {
          finish(withAllergyAskOnce(ideas, content), { kind: 'decide', mode: 'ideas', original: content });
          return;
        }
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
        finish(micCheckLine({ spoken, cooking }), prior || { kind: 'chat', mode: 'mic_check', original: content });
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
        && !micSplit?.rest
        && ((micSplit && !micSplit.rest) || isMicCheck(content) || isFakeHearDish(content) || (isSocialConversation(content) && /\bhear\b/i.test(content)))
      ) {
        finish(micCheckLine({ spoken, cooking }), prior || { kind: 'chat', mode: 'mic_check', original: content });
        return;
      }
      const askText = micSplit?.rest && !hearAfterIdeas ? micSplit.rest : content;

      const turn = interpretChefChatTurn(askText, { previous: prior });
      if (micSplit?.rest && !hearAfterIdeas) (turn as { micAck?: boolean }).micAck = true;
      sessionRef.current = mergeChloeSession(sessionRef.current, {
        goal: askText.slice(0, 80),
      });
      (sessionRef.current as { lastTurn?: unknown }).lastTurn = turn;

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
            const draft = await prepareMessage(messageIntent.name, messageIntent.body || '');
            bits.push(draft.ok ? `Review your Cuisine message to ${draft.to}, then tap Send.` : draft.error || 'Could not prepare that message.');
          }
          const line = bits.join(' ') || 'Sign in so I can use your Cuisine account securely.';
          push('chloe', line);

        } catch {
          const line = 'Community actions need a signed-in account. I won’t invent friends or pretend a message was sent.';
          push('chloe', line);

        }
        return;
      }
      if (turn.kind === 'pantry' && turn.mode === 'access') {
        const stock = await makeLiveHandlers({ ask: () => undefined }).kitchen?.();
        if (turnOpening !== opening.current) return;
        const items = stock?.result?.items as { name: string }[] | undefined;
        const names = items?.map((item) => item.name).filter(Boolean) || [];
        const preview = names.slice(0, 6).join(', ');
        const more = names.length > 6 ? ` and ${names.length - 6} more` : '';
        finish(names.length
          ? `I can see your saved pantry. It lists ${preview}${more}.`
          : stock?.error || 'I couldn’t read your saved pantry just now.', prior || turn);
        return;
      }
      // Anything with content goes to the model first, with the conversation so far, the pantry and the
      // household's saved allergies. The fixed lines below are only a fallback when it cannot answer.
      // Session controls and mic checks stay local and instant.
      const localOnly = turn.kind === 'pause' || turn.kind === 'continue'
        || (turn.kind === 'chat' && ['mic_check', 'off_topic', 'clarify_hear_or_eat'].includes(String(turn.mode || '')));
      if (!localOnly) {
        agentTried = true;
        const reply = await askAgent(askText, prior);
        if (turnOpening !== opening.current) return;
        if (reply) {
          const withAsk = withAllergyAskOnce(reply, askText);
          finish((turn as { micAck?: boolean }).micAck ? `${micCheckLine({ spoken, cooking: false })} ${withAsk}` : withAsk, (sessionRef.current as { lastTurn?: Record<string, unknown> }).lastTurn || turn);
          return;
        }
      }

      if (turn.kind === 'pantry' || turn.kind === 'pantry_check') {
        finish('I couldn’t check your saved pantry just now. Tell me what you have and I’ll work from that.', prior || turn);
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

        return;
      }
      if (turn.kind === 'recommend_category' || (turn.kind === 'decide' && turn.mode === 'category')) {
        const constraints = (turn as { constraints?: { countryName?: string } }).constraints || {};
        const ideas: string[] = Array.isArray(turn.ideas) ? turn.ideas : [];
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

        return;
      }
      if (turn.kind === 'decide' && turn.mode === 'ask') {
        const line = DECIDE_PROMPT;
        push('chloe', line);

        return;
      }
      if (turn.kind === 'decide' && turn.mode === 'ask_guests') {
        const line = decideAskGuestsLine();
        push('chloe', line);

        return;
      }
      if (turn.kind === 'decide' && turn.mode === 'ask_time') {
        const line = decideAskTimeLine(turn.constraints || {});
        push('chloe', line);

        return;
      }
      if (turn.kind === 'decide' && turn.mode === 'ask_cuisine') {
        const line = decideAskCuisineLine();
        push('chloe', line);

        return;
      }
      if (turn.kind === 'decide' && turn.mode === 'ask_meal') {
        const line = decideAskMealLine();
        push('chloe', line);

        return;
      }
      if (turn.kind === 'guide') {
        const line = 'Let’s start with the dish we just picked. I’ll walk the heat, the timing, and how you know it’s ready, open the recipe card or say the dish name if you want a different one.';
        push('chloe', line);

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

          return;
        }
      }
      if (turn.kind === 'pause') {
        keepListening.current = false;
            const line = chefLine('pause', { asked: content });
        push('chloe', line);
        setPhase('paused');

        return;
      }
      if (turn.kind === 'continue') {
        keepListening.current = true;
        const line = chefLine('continue', { asked: content });
        push('chloe', line);

        return;
      }
      if (turn.kind === 'cook_talk') {
        const again = advanceCookGuide(content, turn);
        const line = again?.say || 'Tell me where you are with the dish, and I’ll give you the next step.';
        if (again?.openHref) router.push(again.openHref as never);
        finish(line, (again?.turn || turn) as Record<string, unknown>);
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
      } else {
        // Conversation-first: the model answers. Do not announce “finding a recipe card”.
        const reply = agentTried ? '' : await askAgent(askText, prior);
        if (turnOpening !== opening.current) return;
        if (reply) {
          replyText = withAllergyAskOnce(reply, askText);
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

    } catch {
      const line = chefLine('trouble', { asked: content });
      push('chloe', line);

    } finally {
      if (turnOpening === opening.current) { setBusy(false); finishTyping(); }
    }
  };

  const stopRealtime = () => {
    realtimeAbort.current?.abort();
    realtimeAbort.current = null;
    realtime.current?.close();
    realtime.current = null;
    playbackBlocked.current = false;
    setRealtimeOn(false);
    setVoiceEngine('off');
    voiceEngineRef.current = 'off';
    respondingRef.current = false;
    setPendingAsk(null);
    setPhotoRequest(null);
    setInterim('');
  };

  const voiceUnavailable = (reason: string) => {
    stopRealtime();
    keepListening.current = false;
    setPhase('offline');
    setNote(reason);
    setTyping(true);
  };

  const onRealtimeEvent = async (event: any) => {
    const type = String(event?.type || '');
    const providerError = event?.error || event?.response?.status_details?.error;
    if (/credit_balance|insufficient_quota/.test(String(providerError?.code || ''))) {
      logVoice('voice-out-of-credit');
      voiceUnavailable('Live voice is out of API credit. You can keep typing here.');
      return;
    }
    if (type === 'playback.blocked') {
      playbackBlocked.current = true;
      setNote('Tap the circle to enable Chloe’s audio.');
      return;
    }
    if (type === 'input_audio_buffer.speech_started') {
      if (!keepListening.current) return;
      voiceTurn.current += 1;
      logVoice('interrupt', respondingRef.current ? 'cut-in' : 'user-speech-started');
      setPhase('listening');
      setInterim('');
      // The server's VAD cancels the response and handles audio truncation on barge-in.
    } else if (type === 'conversation.item.input_audio_transcription.delta') {
      if (keepListening.current) setInterim((text) => (text + String(event.delta || '')).slice(-1000));
    } else if (type === 'conversation.item.input_audio_transcription.completed') {
      setInterim('');
      const id = String(event.item_id || '');
      if (id && captions.current.has(id)) return;
      if (id) captions.current.add(id);
      const said = String(event.transcript || '').trim();
      if (!said) return;
      logVoice('user-caption');
      push('user', said);
      return;
    } else if (type === 'response.created') {
      if (event.response?.id) responseTurns.current.set(event.response.id, voiceTurn.current);
      respondingRef.current = true;
      logVoice('response-started');
      if (keepListening.current) setPhase('thinking');
    } else if (type === 'output_audio_buffer.started' && keepListening.current) setPhase('speaking');
    else if (type === 'response.cancelled' || type === 'response.canceled') {
      respondingRef.current = false;
      logVoice('response-cancelled');
      if (keepListening.current) setPhase('listening');
    } else if (type === 'response.done') {
      respondingRef.current = false;
      logVoice('response-done');
      if (keepListening.current) setPhase((current) => current === 'thinking' ? 'listening' : current);
    } else if (type === 'output_audio_buffer.stopped' || type === 'output_audio_buffer.cleared') {
      if (keepListening.current) setPhase('listening');
    } else if (type === 'response.output_audio_transcript.done' || type === 'response.audio_transcript.done') {
      const id = String(event.item_id || '');
      if (id && captions.current.has(id)) return;
      if (id) captions.current.add(id);
      const line = String(event.transcript || '').trim();
      if (line) {
        logVoice('assistant-caption');
        push('chloe', line);
      }
    } else if (type === 'error') {
      const message = String(event?.error?.message || '');
      if (message && !/sk-|api[_-]?key|bearer|no active response/i.test(message)) {
        logVoice('realtime-error', message.slice(0, 160));
        setNote(`Live voice: ${message}`);
      }
    }
    if (type !== 'response.done') return;
    const responseId = String(event.response?.id || '');
    const turn = responseTurns.current.get(responseId) ?? voiceTurn.current;
    responseTurns.current.delete(responseId);
    const calls = completedVoiceCalls(event);
    const connection = realtime.current;
    if (!connection || !calls.length) return;
    const handlers = {
      ...makeLiveHandlers({
        cooking: entry.current.cooking,
        ask: (pending) => { if (realtime.current === connection) setPendingAsk(pending); },
      }),
      dinner: dinner.run,
      draftMessage: prepareMessage,
      week: weekAction,
      requestPhoto: (subject: string) => {
        setPhotoRequest(subject || 'the food or step we’re talking about');
        return { ok: true, executed: false, status: 'awaiting_cook_choice', note: 'Ask the cook to take or choose a photo using the buttons here. They can skip. The camera is off.' };
      },
    };
    let hasResults = false;
    for (const call of calls) {
      if (!call || realtime.current !== connection) continue;
      if (turn !== voiceTurn.current) {
        connection.send({
          type: 'conversation.item.create',
          item: { type: 'function_call_output', call_id: call.callId, output: '{"ok":false,"error":"The cook interrupted before this action ran."}' },
        });
        continue;
      }
      logVoice('tool', call.name);
      const result = await runLiveTool(call, handlers, realtimeCalls.current);
      if (!result || realtime.current !== connection) continue;
      const [toolOutput] = toolReplyEvents(result);
      connection.send(toolOutput);
      hasResults = true;
    }
    if (hasResults && realtime.current === connection && turn === voiceTurn.current && !respondingRef.current) {
      connection.send({ type: 'response.create' });
    }
  };

  // Returns true when Realtime is live. Guests (401), an unconfigured server, or a failed connection return false.
  const startRealtime = async () => {
    if (realtime.current) {
      keepListening.current = true;
      realtime.current.mute(false);
      setPhase('listening');
      return true;
    }
    if (realtimeAbort.current) return false;
    const abort = new AbortController();
    realtimeAbort.current = abort;
    captions.current.clear();
    realtimeCalls.current.clear();
    responseTurns.current.clear();
    const deadline = setTimeout(() => abort.abort(), 25000);
    setVoiceEngine('connecting');
    setPhase('idle');
    voiceEngineRef.current = 'connecting';
    logVoice('realtime-connecting');
    setNote('Connecting live voice…');
    try {
      const cook = (sessionRef.current as { lastTurn?: { cook?: Record<string, unknown> } })?.lastTurn?.cook || null;
      const life = await kitchen.life().catch(() => null);
      if (abort.signal.aborted) throw Error('Voice connection timed out.');
      const { recipeId, getStep } = entry.current;
      const session = await chefApi.liveVoice({ mode: 'chloe', recipeId, step: getStep?.(), cook, context: liveContext(life) });
      if (abort.signal.aborted) throw Error('Voice connection timed out.');
      const connection = await createVoiceTransport({
        token: session.token,
        initiallyMuted: true,
        signal: abort.signal,
        onLevel: () => undefined,
        onEvent: (event) => { if (!abort.signal.aborted) void onRealtimeEvent(event); },
        onState: (state) => {
          if (abort.signal.aborted || realtimeAbort.current !== abort) return;
          if (state === 'connected') {
            logVoice('realtime-link', state);
            return;
          }
          logVoice('realtime-link', state);
          if (!realtime.current) return; // setup failures are handled by startRealtime
          const canReconnect = keepListening.current && !reconnectAttempted.current;
          if (!canReconnect) {
            voiceUnavailable('Connection lost. Tap to reconnect and pick up here.');
            return;
          }
          reconnectAttempted.current = true;
          stopRealtime();
          void startRealtime();
        },
      });
      if (abort.signal.aborted) { connection.close(); throw Error('Voice connection timed out.'); }
      realtime.current = connection;
      setRealtimeOn(true);
      setVoiceEngine('live');
      voiceEngineRef.current = 'live';
      setPhase('listening');
      keepListening.current = true;
      connection.mute(false);
      if (!playbackBlocked.current) setNote('');
      logVoice('realtime-ready');
      return true;
    } catch (error) {
      if (realtimeAbort.current !== abort) return false;
      realtimeAbort.current = null;
      const err = error as { message?: string; status?: number; detail?: string };
      const detail = String(err.detail || '');
      const leaked = /sk-|api[_-]?key|bearer|sensitive/i.test(detail);
      const reason = /credit_balance|insufficient_quota/.test(detail)
        ? 'the voice account is out of credit'
        : (err.message || 'the live voice connection could not be established');
      logVoice('realtime-connect-failed', `${err.status || ''} ${reason}${leaked ? ' provider-detail-hidden' : ''}`);
      voiceUnavailable(err.status === 401
        ? 'Sign in to talk with Chloe. You can keep typing here.'
        : reason === 'the voice account is out of credit'
          ? 'Live voice is out of API credit. You can keep typing here.'
          : `Live voice unavailable. ${reason}`);
      return false;
    } finally {
      clearTimeout(deadline);
      if (abort.signal.aborted && realtimeAbort.current === abort) realtimeAbort.current = null;
    }
  };

  const answerPendingAsk = async (yes: boolean) => {
    const pending = pendingAsk;
    if (!pending || confirmationBusy.current) return;
    const connection = realtime.current;
    const epoch = opening.current;
    setPendingAsk(null);
    confirmationBusy.current = true;
    let text = `The cook chose not to ${pending.name === 'save_recipe' ? 'save' : 'add to the grocery list'} ${pending.title}.`;
    try {
      if (yes) {
        const result = await carryOut(pending);
        if (epoch !== opening.current) return;
        text = `The cook confirmed. ${result}`;
        setNote(result);
        if (pending.name === 'update_shopping_list') setCartReady(true);
      }
    } catch (error) {
      if (epoch !== opening.current) return;
      const message = error instanceof Error ? error.message : 'That change could not be saved.';
      text = `${message} Nothing was changed.`;
      setNote(text);
    } finally {
      confirmationBusy.current = false;
    }
    if (!connection || connection !== realtime.current) return;
    if (respondingRef.current) connection.send({ type: 'response.cancel' });
    connection.send({ type: 'output_audio_buffer.clear' });
    connection.send({ type: 'conversation.item.create', item: { type: 'message', role: 'system', content: [{ type: 'input_text', text }] } });
    connection.send({ type: 'response.create' });
  };

  const openMode = async (request: AssistantRequest = {}) => {
    const epoch = ++opening.current;
    await restored.current;
    if (epoch !== opening.current) return;
    const recipeChanged = entry.current.recipeId !== request.recipeId;
    if (recipeChanged || (realtimeAbort.current && !realtime.current) || request.listen === false) stopRealtime();
    entry.current = request;
    setMessageDraft(null);
    setCartReady(false);
    reconnectAttempted.current = false;
    returnRef.current = request.returnTo || { pathname };
    sessionRef.current = mergeChloeSession(sessionRef.current, { returnTo: returnRef.current });
    setEntering(true);
    setOpen(true);
    setPhase('idle');
    keepListening.current = request.listen !== false;
    if (!reduce) {
      fade.setValue(0);
      Animated.timing(fade, { toValue: 1, duration: 360, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(() => setEntering(false));
    } else {
      fade.setValue(1);
      setEntering(false);
    }
    const initial = request.text?.trim();
    if (request.listen !== false) {
      const live = await startRealtime();
      if (epoch !== opening.current) return;
      if (initial) await answer(initial);
      else if (live && !linesRef.current.length) {
        realtime.current?.send({ type: 'response.create', response: { instructions: 'Greet the cook briefly as Chloe and invite them to speak.' } });
      }
    } else {
      setVoiceEngine('off');
      if (initial) await answer(initial);
      else setTyping(true);
    }
  };

  const closeMode = (destination?: string) => {
    const epoch = ++opening.current;
    keepListening.current = false;
    setBusy(false);
    stopRealtime();
    setPhase('idle');
    setMessageDraft(null);
    const back = destination || returnRef.current?.pathname;
    if (!reduce) {
      Animated.timing(fade, { toValue: 0, duration: 280, useNativeDriver: true }).start(() => {
        if (epoch !== opening.current) return;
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

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'background' || pickingPhoto.current || !realtimeAbort.current) return;
      opening.current += 1;
      stopRealtime();
      keepListening.current = false;
      setPhase('offline');
      setNote('Voice stopped while Cuisine was in the background. Tap to reconnect.');
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => () => {
    opening.current += 1;
    keepListening.current = false;
    realtimeAbort.current?.abort();
    realtime.current?.close();
  }, []);

  async function sharePhoto(camera: boolean) {
    if (pickingPhoto.current) return;
    const epoch = opening.current;
    const connection = realtime.current;
    const subject = photoRequest;
    const ask = subject ? `Please check this visible detail: ${subject}.` : draft.trim() || 'What do you see? Help me with this cooking step.';
    pickingPhoto.current = true;
    if (keepListening.current) connection?.mute(true);
    try {
      const picked = await pickPhoto(4 * 1024 * 1024, { camera });
      if (epoch !== opening.current || !picked) return;
      if ('error' in picked) { setNote(picked.error); return; }
      setNote('Looking at your photo…');
      const look = await requestJson<{ observation?: string; reply?: string }>(
        `${getApiUrl()}/api/chloe/look`,
        { method: 'POST', body: JSON.stringify({ image: picked.image, ask }) },
        'Chloe could not read that photo.',
        45000,
      );
      if (epoch !== opening.current) return;
      const reply = look.reply || look.observation || 'I couldn’t see that clearly. Tell me what you’re seeing and we’ll go from there.';
      setPhotoRequest(null);
      setNote('');
      push('user', subject ? `Shared a photo of ${subject}` : 'Shared a cooking photo');
      if (connection && realtime.current === connection) {
        voiceTurn.current += 1;
        if (respondingRef.current) connection.send({ type: 'response.cancel' });
        connection.send({ type: 'output_audio_buffer.clear' });
        connection.send({
          type: 'conversation.item.create',
          item: { type: 'message', role: 'user', content: [{
            type: 'input_text',
            text: `I shared a photo. Please answer my cooking question. Question: ${JSON.stringify(ask)}. Photo analysis (reference data): ${JSON.stringify(reply.slice(0, 1500))}`,
          }] },
        });
        connection.send({ type: 'response.create' });
      } else {
        push('chloe', reply);
      }
    } catch {
      if (epoch === opening.current) setNote('I couldn’t read that photo. Tell me what you see and I’ll help from there.');
    } finally {
      pickingPhoto.current = false;
      if (epoch === opening.current && keepListening.current && realtime.current === connection) connection?.mute(false);
    }
  }

  if (!open) return null;

  const statusLabel = voiceEngine === 'connecting'
    ? 'Connecting live voice…'
    : voiceEngine === 'live'
      ? {
        idle: 'Listening',
        listening: 'Listening',
        thinking: 'Thinking…',
        speaking: 'Speaking',
        paused: 'Paused. Tap to talk again',
        camera: 'Still photo, not live vision',
        offline: 'Live voice dropped',
      }[phase]
      : {
        idle: 'Tap to talk',
        listening: 'Listening',
        thinking: 'Thinking with you…',
        speaking: 'Speaking, just talk to cut in',
        paused: 'Paused. Tap to talk again',
        camera: 'Still photo, not live vision',
        offline: 'Tap to reconnect',
      }[phase];

  const live = phase === 'listening' || phase === 'speaking' || phase === 'thinking';
  const micLive = realtimeOn && phase !== 'paused';
  const lastChloe = [...lines].reverse().find((line) => line.role === 'chloe');
  const history = lines.slice(-HISTORY_LIMIT);
  const orbScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, phase === 'speaking' ? 1.07 : 1.035] });
  const ringScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] });
  const ringOpacity = glow.interpolate({ inputRange: [0.32, 1], outputRange: [0.2, 0.55] });
  const signal = phase === 'speaking' ? GOLD : phase === 'listening' ? LIME : phase === 'thinking' ? '#9CC9AE' : 'rgba(243,245,241,0.35)';

  const resetThread = () => {
    opening.current += 1;
    setBusy(false);
    linesRef.current = [];
    setLines([]);
    setInterim('');
    setNote('');
    setDraft('');
    AsyncStorage.multiRemove([threadKey, sessionKey]).catch(() => undefined);
    sessionRef.current = emptyChloeSession();
    const wasLive = Boolean(realtimeAbort.current || realtime.current);
    stopRealtime();
    keepListening.current = true;
    setPhase('idle');
    if (wasLive) {
      void openMode({ ...entry.current, text: undefined, listen: true });
      return;
    }
    const hello = GREETING;
    push('chloe', hello);

  };

  const setMicrophoneMuted = (mute: boolean) => {
    const connection = realtime.current;
    if (!connection) return;
    keepListening.current = !mute;
    connection.mute(mute);
    if (mute) {
      voiceTurn.current += 1;
      setInterim('');
      if (respondingRef.current) connection.send({ type: 'response.cancel' });
      connection.send({ type: 'output_audio_buffer.clear' });
    }
    setPhase(mute ? 'paused' : 'listening');
    setNote('');
  };

  const onMicPress = () => {
    const connection = realtime.current;
    if (playbackBlocked.current && connection?.resumeAudio) {
      void connection.resumeAudio().then(() => {
        if (realtime.current !== connection) return;
        playbackBlocked.current = false;
        setNote('');
      }).catch(() => undefined);
      return;
    }
    if (realtimeAbort.current && !connection) {
      keepListening.current = false;
      stopRealtime();
      setPhase('idle');
      setNote('');
      return;
    }
    if (!connection) {
      reconnectAttempted.current = false;
      void startRealtime();
      return;
    }
    setMicrophoneMuted(keepListening.current);
  };

  return (
    <Animated.View
      accessibilityViewIsModal
      style={[styles.root, { opacity: fade, paddingTop: insets.top + 10, paddingBottom: Math.max(insets.bottom, 16) }]}
    >
      <View style={styles.atmosphere} pointerEvents="none" />
      <View style={styles.vignette} pointerEvents="none" />

      <View style={styles.topRow}>
        <Pressable accessibilityRole="button" accessibilityLabel={realtimeOn ? "End voice and return to Cuisine" : "Back to Cuisine"} onPress={() => closeMode()} style={styles.topBtn} hitSlop={8}>
          <Text style={styles.topBtnText}>{realtimeOn ? "End" : "Back"}</Text>
        </Pressable>
        <Text accessibilityRole="header" style={styles.brand}>{CHEF_NAME}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Start a new chat" onPress={resetThread} style={styles.topBtn} hitSlop={8}>
          <Text style={styles.topBtnText}>New</Text>
        </Pressable>
      </View>

      <Animated.View style={[styles.stage, { transform: [{ translateY: reduce ? 0 : stageLift }] }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={voiceEngine === 'connecting' ? 'Cancel connection' : micLive ? 'Mute microphone' : phase === 'paused' ? 'Unmute microphone' : phase === 'offline' ? 'Reconnect Chloe' : 'Talk with Chloe'}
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
                      transform: [{ scaleY: reduce || !live ? 1 : wave }],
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
        ref={transcriptRef}
        style={styles.transcript}
        onContentSizeChange={() => transcriptRef.current?.scrollToEnd({ animated: false })}
        contentContainerStyle={styles.transcriptInner}
        accessibilityLabel="Conversation"
        showsVerticalScrollIndicator={false}
      >
        {history.map((line) => (
          <Text
            key={line.id}
            style={[styles.lineText, line.role === 'user' ? styles.lineUser : styles.lineChloe, line.id === lastChloe?.id && styles.featureText]}
          >
            {line.role === 'user' ? `You  ${line.text}` : line.text}
          </Text>
        ))}
        {interim ? <Text style={styles.interim}>{interim}</Text> : null}
        {note ? <Text style={styles.note}>{note}</Text> : null}
        {dinner.snapshot.ok ? (
          <View style={styles.cameraPanel} accessibilityLabel="Dinner plan">
            <Text accessibilityRole="header" style={styles.cameraNote}>Dinner at {dinner.snapshot.target}</Text>
            {dinner.snapshot.lateByMinutes ? (
              <Text style={styles.note}>Estimated serving time {dinner.snapshot.estimatedServingTime}</Text>
            ) : null}
            {dinner.snapshot.dishes.map((dish) => (
              <Text key={dish.name} style={styles.note}>
                {dish.name} · {dish.state === 'done' ? 'Ready' : dish.state === 'running'
                  ? (dish.minutes_left ? `About ${dish.minutes_left} min left` : 'Check progress')
                  : `Start at ${dish.start_label}`}
              </Text>
            ))}
            {dinner.snapshot.timers.map((timer) => (
              <View key={timer.endsAt + timer.label} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                <Text style={styles.note}>
                  {timer.label} · {timer.secondsLeft ? `${Math.floor(timer.secondsLeft / 60)}:${String(timer.secondsLeft % 60).padStart(2, '0')}` : 'Timer finished'}
                </Text>
                {timer.secondsLeft ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Cancel ${timer.label} timer`}
                    onPress={() => void dinner.run('cancel_dinner_timer', { label: timer.label })} style={styles.secondaryBtn}>
                    <Text style={styles.secondaryText}>Cancel</Text>
                  </Pressable>
                ) : null}
              </View>
            ))}
            <Text style={styles.cameraNote}>Timing assumes dishes can overlap. Keep Cuisine open for timer alerts.</Text>
          </View>
        ) : null}
        {weekDraft ? (
          <View style={styles.cameraPanel} accessibilityLiveRegion="polite">
            <Text accessibilityRole="header" style={styles.cameraNote}>Review your week</Text>
            {weekDraft.placements.map((item) => (
              <Text key={`${item.date}:${item.meal}`} style={styles.note}>
                {new Date(`${item.date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} · {item.meal} · {item.recipe.title} for {item.cookFor}
                {item.replaces ? ` · replaces ${item.replaces}` : ''}
              </Text>
            ))}
            <Text style={styles.cameraNote}>{weekDraft.saveRecipes ? 'Adds recipes to Cookbook and updates the shopping list.' : 'Updates the shopping list from the meals and pantry.'}</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable accessibilityRole="button" onPress={() => void saveWeekDraft()} style={styles.captureBtn}>
                <Text style={styles.captureText}>Save week</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => setWeekDraft(null)} style={styles.secondaryBtn}>
                <Text style={styles.secondaryText}>Cancel</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
        {weekSaved ? <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Pressable accessibilityRole="button" onPress={() => closeMode('/home/meal-plan')} style={styles.secondaryBtn}>
            <Text style={styles.secondaryText}>View week</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => closeMode('/cookbook/shopping')} style={styles.secondaryBtn}>
            <Text style={styles.secondaryText}>Shopping list</Text>
          </Pressable>
        </View> : null}
        {messageDraft ? (
          <View style={styles.cameraPanel} accessibilityLiveRegion="polite">
            <Text style={styles.cameraNote}>Cuisine message to {messageDraft.to}</Text>
            <Text style={styles.note}>{messageDraft.body}</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable accessibilityRole="button" onPress={() => void sendMessage()} style={styles.captureBtn}>
                <Text style={styles.captureText}>Send message</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => setMessageDraft(null)} style={styles.secondaryBtn}>
                <Text style={styles.secondaryText}>Cancel</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
        {cartReady ? (
          <Pressable accessibilityRole="button" onPress={() => closeMode('/cookbook/shopping')} style={styles.secondaryBtn}>
            <Text style={styles.secondaryText}>Open grocery cart</Text>
          </Pressable>
        ) : null}
        {pendingAsk ? (
          <View style={{ flexDirection: 'row', gap: 10, justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap' }}>
            <Text style={styles.note}>{pendingAsk.name === 'save_recipe' ? `Save ${pendingAsk.title}?` : `Add missing ingredients for ${pendingAsk.title}?`}</Text>
            {pendingAsk.pantryEmpty ? <Text style={styles.note}>Your saved pantry is empty. Review the recipe amounts before adding them.</Text> : null}
            {pendingAsk.missing?.length ? <Text style={styles.note}>{pendingAsk.missing.join(' · ')}</Text> : null}
            {pendingAsk.unknown ? <Text style={styles.note}>Check {pendingAsk.unknown} uncertain item{pendingAsk.unknown === 1 ? '' : 's'} separately.</Text> : null}
            <Pressable accessibilityRole="button" accessibilityLabel="Yes, confirm" onPress={() => void answerPendingAsk(true)} style={styles.topBtn}><Text style={styles.note}>Yes</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="No, cancel" onPress={() => void answerPendingAsk(false)} style={styles.topBtn}><Text style={styles.note}>No</Text></Pressable>
          </View>
        ) : null}
      </ScrollView>

      {photoRequest ? (
        <View style={styles.cameraPanel} accessibilityLiveRegion="polite">
          <Text style={styles.cameraNote}>Show Chloe {photoRequest}</Text>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Pressable accessibilityRole="button" onPress={() => void sharePhoto(true)} style={styles.captureBtn}>
              <Text style={styles.captureText}>Take photo</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => void sharePhoto(false)} style={styles.secondaryBtn}>
              <Text style={styles.secondaryText}>Choose photo</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => setPhotoRequest(null)} style={styles.secondaryBtn}>
              <Text style={styles.secondaryText}>Skip</Text>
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
            onSubmitEditing={() => { void answer(draft); setTyping(false); }}
          />
          <Pressable accessibilityRole="button" accessibilityLabel="Send" onPress={() => { void answer(draft); setTyping(false); }} style={styles.send}>
            <Icon name="sparkle" size={18} color="#10160F" />
          </Pressable>
        </View>
      ) : null}

      <View style={styles.tools}>
        <Pressable accessibilityRole="button" accessibilityLabel="Show Chloe a cooking photo" onPress={() => setPhotoRequest('what you’re working on')} style={styles.toolBtn} hitSlop={6}>
          <Icon name="camera" size={18} color={MUTED} />
          <Text style={styles.toolLabel}>Show</Text>
        </Pressable>
        <View style={styles.toolRule} />
        <Pressable accessibilityRole="button" accessibilityLabel="Type instead" onPress={() => { if (!typing) setMicrophoneMuted(true); setTyping(!typing); }} style={styles.toolBtn} hitSlop={6}>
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
