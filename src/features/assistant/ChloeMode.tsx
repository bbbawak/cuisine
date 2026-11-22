import { steakSeasoningHelp } from '../../../shared/steak-coaching.js';
import { voiceDeadline } from '../../../shared/voice-deadlines.js';
import { interpretCookingRequest } from '../../../shared/cooking-intent.js';
import {
  mealDecision,
  mealFamily,
  mealKitchenAside,
  mealPlanningIntent,
  mealRecommendationLine,
  mealTaskOptions,
  selectMealOption,
  mealTaskAllowsPreview,
  welcomeKitchenLine,
} from '../../../shared/chloe-meal-task.js';
import { resolvePublicRecipe } from '@/lib/resolveRecipe';
import { chloePhotoSubject } from '../../../shared/chloe-photo-intent';
import { chloeRecipeRequest, contextualGrocerySave, drivingIntent, groceryReadback, groceryReadbackIntent, soupContextConflict, ingredientQuestion, namedGroceryRequest, namedIngredientRequest, retailerRequest, selectedDishName } from '../../../shared/chloe-grocery-intent';
import { askedForZip, groceryPriceIntent, groceryPriceItems, groceryPriceSpeech, validZip, zipRememberIntent } from '../../../shared/grocery-prices';
import { groceryOrderIntent, groceryOrderSpeech } from '../../../shared/grocery-order';
import { amountLabel } from '../../../shared/quantity-display';
import { applyStatement, parseQuickAdd, parseStatement } from '@/lib/pantry';
import { createLiveReplyQueue } from '../../../shared/live-reply-queue';
import { conversationInventory, inventoryIntent, inventoryStatus, pantryContext, savedInventoryReply } from '../../../shared/chloe-inventory';
import { completedPlan, cookHref, pendingPlanMeals } from '../../../shared/cook-flow';
import { chloeOpening, cookReturnIntent, cookingHistoryReply, cookingMemoryIntent, cookingStepReply } from '../../../shared/chloe-return';
import { chefMemory } from '@/lib/chefMemory';
import { cookSync } from '@/lib/cookSync';
import { AddGroceries } from '@/features/pantry/AddGroceries';
import { resolveCookDish } from '../../../shared/world';
import { foodKey, pantryReadiness, recipeForServings, sameFood, type PantryReview } from '../../../shared/pantry-match';
import { parseWeekPlanSave } from '@/lib/chloePlan';
import { draftVoiceWeek, readVoiceWeek, saveVoiceWeek, suggestVoiceWeek, type WeekDraft } from '@/lib/weekVoice';
import { isoDay, startOf, type Meal, type Week } from '@/lib/plan';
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
  Image,
  Platform,
  Pressable,
  ScrollView,
  Share,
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
import { kitchen, type CookOutcome, type CookSession, type PantryItem } from '@/lib/kitchen';
import { getApiUrl } from '@/utils/api';
import { writtenRecipeFor } from '@/lib/catalog';
import { chefApi, type Recipe } from '@/lib/chefApi';
import { createVoiceTransport } from '@/lib/voiceTransport';
import type { VoiceTransport } from '@/lib/voiceTypes';
import { carryOut, makeLiveHandlers, readPantryExpiries, type PendingAsk } from '@/features/voice/liveToolBridge';
import { completedVoiceCalls, runLiveTool, toolReplyEvents } from '../../../shared/live-tools';
import { clarifyingQuestion, emptyChloeSession, mergeChloeSession, shouldOfferAllergyAsk } from '../../../shared/chloe-session.js';
import { GREETING, CHEF_NAME, categoryIdeasLine, chefLine, clarifyHearOrEatLine, isCasualHello, isEmergencyTalk, isFakeHearDish, isMicCheck, isSeriousTalk, isSocialConversation, mealIdeasLine, micCheckLine, seriousLine, splitMicCheckRequest } from '../../../shared/chef-voice.js';
import { advanceCookGuide, restoreCookGuide } from '../../../shared/cook-guide.js';
import { CHLOE_REPLY_LANGUAGE } from '../../../shared/chloe-handsfree.js';

const spokenInstructions = (instructions: string) => `${instructions} ${CHLOE_REPLY_LANGUAGE}`;
import {
  DECIDE_PROMPT,
  decideAskCuisineLine,
  decideAskGuestsLine,
  decideAskMealLine,
  decideAskTimeLine,
  interpretChefChatTurn,
  isUndecidedCookAsk,
} from '../../../shared/chef-turn.js';
import { admitChloeAudio, canDispatchRecipeLookup, chloePantryStatement, groceryFollowUp, isUseFirstAsk } from '../../../shared/chloe-voice-gate.js';
import { needsTrustedStage1Lookup, pendingConfirmIntent } from '../../../shared/chloe-voice-stage1.js';

type VoicePhase = 'idle' | 'listening' | 'thinking' | 'speaking' | 'paused' | 'camera' | 'offline';
type Line = { id: number; role: 'user' | 'chloe'; text: string; at?: string };
const THREAD_KEY = 'cuisine.chloe.mode.thread.v1';
const HISTORY_LIMIT = 40;
const TRANSCRIPT_LIMIT = 120;
const SESSION_KEY = 'cuisine.chloe.mode.session.v1';
/** Atelier craft palette, forest night, lime signal, warm ivory (not purple AI). */
const NIGHT = '#101110';
const LIME = '#C7C3A7';
const GOLD = '#D9BE8C';
const IVORY = '#F4EFE5';
const MUTED = 'rgba(243,245,241,0.58)';
const BLOCKED_MIC_REPLY = 'I got your text. Your microphone is blocked, but we can keep chatting here.';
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
  const [menuOpen, setMenuOpen] = useState(false);
  const [welcome, setWelcome] = useState<{ line: string; actions: { label: string; run: () => void }[] } | null>(null);
  const settlingCook = useRef(false);
  const welcomeVersion = useRef(0);
  const [inventoryActions, setInventoryActions] = useState(false);
  const [fridgeScan, setFridgeScan] = useState<PantryItem[] | null>(null);
  const inventoryThread = useRef({ removed: new Set<string>(), confirmed: [] as PantryItem[], fridgeEmpty: false, awaitingItems: false, active: false, suggested: null as { id: string; servings?: number } | null, enteringItems: false, checkIngredient: '', recentlySuggested: [] as string[], saveStatement: '' });
  const composerRef = useRef<TextInput>(null);
  const [micHelp, setMicHelp] = useState(false);
  const [micBlocked, setMicBlocked] = useState(false);
  const micBlockedRef = useRef(false);
  const updateMicBlocked = (blocked: boolean) => {
    micBlockedRef.current = blocked;
    setMicBlocked(blocked);
  };
  const [, refreshCook] = useState(0);
  const [note, setNote] = useState('');
  // A single Realtime connection owns the microphone inside Chloe.
  const realtime = useRef<VoiceTransport | null>(null);
  const voicePantryItem = useRef<{ connection: VoiceTransport; id: string } | null>(null);
  const replyQueue = useRef<ReturnType<typeof createLiveReplyQueue> | null>(null);
  const realtimeAbort = useRef<AbortController | null>(null);
  const entry = useRef<AssistantRequest>({});
  const captions = useRef(new Set<string>());
  const voiceTurn = useRef(0);
  const resumeOnForeground = useRef(false);
  const responseTurns = useRef(new Map<string, number>());
  const transcriptRef = useRef<ScrollView>(null);
  const realtimeCalls = useRef(new Set<string>());
  const [realtimeOn, setRealtimeOn] = useState(false);
  const [voiceEngine, setVoiceEngine] = useState<'connecting' | 'live' | 'off'>('off');
  const voiceLog = useRef<{ at: number; event: string; detail: string }[]>([]);
  const respondingRef = useRef(false);
  const playingRef = useRef(false);
  const playbackStoppedAt = useRef(0);
  const speechDeadline = useRef(voiceDeadline());
  const playbackDeadline = useRef(voiceDeadline());
  const playbackTurn = useRef(-1);
  const reconnectAttempted = useRef(false);
  const playbackBlocked = useRef(false);
  const opening = useRef(0);
  const restored = useRef<Promise<void> | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [weekDraft, setWeekDraft] = useState<WeekDraft | null>(null);
  const weekDraftRef = useRef(weekDraft);
  weekDraftRef.current = weekDraft;
  const [weekSaved, setWeekSaved] = useState(false);
  const savingWeek = useRef(false);
  const [messageDraft, setMessageDraft] = useState<{ lookup: string; id: string; to: string; body: string; requestId?: string } | null>(null);
  const sendingMessage = useRef(false);
  const [savedListId, setSavedListId] = useState('');
  const savedListRef = useRef('');
  const confirmationBusy = useRef(false);
  const [pendingAsk, renderPendingAsk] = useState<PendingAsk | null>(null);
  const groceryApprovalLine = useRef(0);
  const pendingAskRef = useRef<PendingAsk | null>(null);
  const setPendingAsk = (pending: PendingAsk | null) => {
    const valid = mealTaskAllowsPreview(sessionRef.current.mealTask, pending) ? pending : null;
    pendingAskRef.current = valid;
    renderPendingAsk(valid);
  };
  type PantryDraft = { action: ReturnType<typeof parseStatement>; before: string; id: string };
  const pantryDraftRef = useRef<PantryDraft | null>(null);
  const [pantryDraft, renderPantryDraft] = useState<PantryDraft | null>(null);
  const pantrySaving = useRef(false);
  const useFirstPick = useRef<{ id: string; servings?: number } | null>(null);
  const setPantryDraft = (draft: PantryDraft | null) => {
    pantryDraftRef.current = draft;
    renderPantryDraft(draft);
  };
  const [busy, setBusy] = useState(false);
  const [photoRequest, setPhotoRequest] = useState<string | null>(null);
  const [photoAdult, setPhotoAdult] = useState(false);
  const [photoDraft, setPhotoDraft] = useState('');
  const [photoSending, setPhotoSending] = useState(false);
  const closePhoto = () => { setPhotoRequest(null); setPhotoDraft(''); };
  const pickingPhoto = useRef(false);
  const sessionRef = useRef(emptyChloeSession());
  /** Device ZIP only after the cook said yes to remember. Empty means ask again. */
  const preferredZipRef = useRef('');
  const returnRef = useRef<AssistantRequest['returnTo'] | null>(null);
  const nextId = useRef(1);
  const keepListening = useRef(true);
  // Voice callbacks outlive the render that created them, so they read the conversation from a ref.
  const linesRef = useRef<Line[]>([]);
  const greetingFallback = useRef<ReturnType<typeof setTimeout> | null>(null);
  const greetingFallbackTurn = useRef(-1);
  const wave = useRef(new Animated.Value(0.35)).current;
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    restored.current = AsyncStorage.multiGet([threadKey, sessionKey]).then(async (rows) => {
      try {
        const thread = rows[0]?.[1] ? JSON.parse(rows[0][1]) as Line[] : [];
        if (Array.isArray(thread) && thread.length) {
          linesRef.current = thread.slice(-TRANSCRIPT_LIMIT);
          setLines(linesRef.current);
          nextId.current = Math.max(1, ...thread.map((line) => line.id)) + 1;
        }
      } catch { /* fresh */ }
      try {
        if (rows[1]?.[1]) sessionRef.current = mergeChloeSession(emptyChloeSession(), JSON.parse(rows[1][1]));
      } catch { /* fresh */ }
      setPendingAsk(sessionRef.current.pendingGrocery as PendingAsk | null);
      savedListRef.current = sessionRef.current.savedListId;
      setSavedListId(savedListRef.current);
      sessionRef.current.lastTurn = restoreCookGuide(sessionRef.current.lastTurn, linesRef.current);
      const remembered = await kitchen.groceryZip().catch(() => null);
      preferredZipRef.current = remembered?.zip || '';
    }).catch(() => undefined).finally(() => setHydrated(true));
  }, []);

  useEffect(() => {
    setChloeModeOpen(open);
    return () => { if (open) setChloeModeOpen(false); };
  }, [open]);

  useEffect(() => {
    if (!hydrated) return;
    AsyncStorage.multiSet([
      [threadKey, JSON.stringify(lines.slice(-TRANSCRIPT_LIMIT))],
      [sessionKey, JSON.stringify({ ...sessionRef.current, pendingGrocery: pendingAskRef.current, savedListId: savedListRef.current })],
    ]).catch(() => undefined);
  }, [lines, open, pendingAsk, savedListId, hydrated]);

  useEffect(() => {
    if (!open || !realtimeOn || phase === 'paused' || reduce) return;
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(wave, { toValue: 1, duration: 460, useNativeDriver: true }),
      Animated.timing(wave, { toValue: 0.45, duration: 460, useNativeDriver: true }),
    ]));
    animation.start();
    return () => animation.stop();
  }, [open, realtimeOn, phase, reduce, wave]);

  useEffect(() => {
    if (!open || !entry.current.getCookView) return;
    const interval = setInterval(() => refreshCook(value => value + 1), 1000);
    return () => clearInterval(interval);
  }, [open]);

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
      gateAudio: true,
      task: JSON.stringify({
        goal: sessionRef.current.goal,
        constraints: sessionRef.current.constraints,
        minutes: sessionRef.current.timeMinutes,
        mealTask: sessionRef.current.mealTask,
        selectedRecipeId: entry.current.recipeId || sessionRef.current.activeRecipeId,
        selectedServings: sessionRef.current.activeServings || entry.current.servings,
        confirmedStep: entry.current.getStep?.() ?? sessionRef.current.activeStep,
        hasGroceryPreview: Boolean(pendingAskRef.current),
        pendingPlan: weekDraftRef.current?.placements.map(({ recipe, date, meal, cookFor }) => ({ title: recipe.title, date, meal, servings: cookFor })),
      }),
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
    const line = { id: nextId.current++, role, text: role === 'chloe' ? text.replace(/\s*—\s*/g, '. ') : text, at: new Date().toISOString() };
    const step = entry.current.getStep?.();
    if (step != null) sessionRef.current.activeStep = step;
    linesRef.current = [...linesRef.current, line].slice(-TRANSCRIPT_LIMIT);
    setLines(linesRef.current);
    return line;
  };

  const weekAction = async (name: string, args: Record<string, unknown>) => {
    const epoch = opening.current;
    if (name === 'get_week_plan') return readVoiceWeek();
    if (name === 'suggest_week_meals') return suggestVoiceWeek(String(args.preference), args.meal as Meal, accountId, { maxMinutes: Number(args.max_minutes) || undefined, cuisine: typeof args.cuisine === 'string' ? args.cuisine : undefined, pantryFocus: typeof args.pantry_focus === 'string' ? args.pantry_focus : undefined });
    try {
      const draft = await draftVoiceWeek(args.recipes as Parameters<typeof draftVoiceWeek>[0], args.save_recipes === 'yes');
      if (epoch !== opening.current) return { ok: false, error: 'The plan preview is no longer active.' };
      setWeekDraft(draft);
      return { ok: true, status: 'awaiting_cook_confirmation', meals: draft.placements.map((item) => ({
        title: item.recipe.title, date: item.date, meal: item.meal, servings: item.cookFor, replaces: item.replaces,
      })), grocery_changes: draft.changes };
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
    const draft = await requestJson<{ reply?: string; reason?: string; preview?: string; requestId?: string; recipient?: { id?: string; name: string; username?: string } }>(
      `${getApiUrl()}/api/chloe/message`,
      { method: 'POST', body: JSON.stringify({ name: recipient, body, confirm: false }) },
      'Could not prepare that message.',
    );
    if (epoch !== opening.current) return { ok: false, error: 'Chloe was closed before the message was ready.' };
    if (draft.reason !== 'confirm' || !draft.recipient?.id || !draft.preview) {
      return { ok: false, error: draft.reason === 'confirm' ? 'That recipient has no deliverable Cuisine inbox.' : draft.reply || 'Could not find that recipient.' };
    }
    const to = draft.recipient.username ? `${draft.recipient.name} (@${draft.recipient.username})` : draft.recipient.name;
    setMessageDraft({ lookup: recipient, id: draft.recipient.id, to, body: draft.preview, requestId: draft.requestId });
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
        { method: 'POST', body: JSON.stringify({ name: draft.lookup, body: draft.body, confirm: true, expectedRecipientId: draft.id, requestId: draft.requestId }) },
        'Could not confirm delivery.',
      );
      if (epoch !== opening.current) return;
      const line = result.sent
        ? `Sent to ${draft.to} in Cuisine.`
        : result.reply || 'Cuisine could not confirm delivery. I will not say it was sent.';
      push('chloe', line);
      setNote(line);
    } catch {
      if (epoch === opening.current) {
        setMessageDraft(draft);
        setNote('Cuisine couldn’t confirm delivery. I will not say it was sent. You can retry this draft.');
      }
    } finally {
      sendingMessage.current = false;
    }
  };

  const greetingReply = () => {
    const cook = entry.current.getCookView?.();
    if (cook?.instruction) return `Hey! We’re on step ${cook.step + 1} of ${cook.title}. ${cook.instruction}`;
    return 'Hey, I’m here.';
  };

  const handleSteakSeasoning = (message: string, spoken: boolean) => {
    const cookTitle = entry.current.getCookView?.()?.title;
    const context = cookTitle || linesRef.current.slice(-8).map(line => line.text).join(' ');
    const reply = steakSeasoningHelp(message, context);
    if (!reply) return false;
    push('user', message);
    replyWithRecipeFacts(reply, spoken);
    return true;
  };

  const answer = async (asked: string) => {
    const spoken = false;
    const content = asked.trim();
    if (!content) return;
    welcomeVersion.current += 1;
    setWelcome(null);
    if (offerCameraCheck(content, false) || handleSteakSeasoning(content, false)) return;
    const typedConfirm = pendingAskRef.current ? pendingConfirmIntent(content) : '';
    if (typedConfirm) {
      push('user', content);
      await answerPendingAsk(typedConfirm === 'yes', false);
      return;
    }
    if (await handleCookingMemory(content, false) || await handleCookReturn(content, false) || confirmCookStep(content, false)) return;
    const micCheck = splitMicCheckRequest(content);
    if (micCheck && !micCheck.rest) {
      push('user', content);
      push('chloe', micBlockedRef.current ? BLOCKED_MIC_REPLY : 'I got your text.');
      return;
    }
    if (await handleMealDecision(content, false)) return;
    if (isCasualHello(content)) {
      push('user', content);
      push('chloe', greetingReply());
      return;
    }
    if (await handleGroceryFollowUp(content) || await handleInventoryTurn(content, false) || await handleKitchenFollowUp(content) || await captureSelectedDish(content, false)) return;
    if (realtime.current) {
      voiceTurn.current += 1;
      logVoice('realtime-text');
      push('user', content);
      realtime.current.send({ type: 'response.cancel' });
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
      const history = linesRef.current.slice(-HISTORY_LIMIT - 1, -1).map((line) => ({
        role: line.role === 'chloe' ? 'assistant' : 'user',
        content: line.text.slice(0, 900),
      }));
      const [pantry, life] = await Promise.all([
        readConversationInventory().then(result => result.rows).catch(() => []),
        kitchen.life().catch(() => null),
      ]);
      const activeStep = entry.current.getStep?.() ?? sessionRef.current.activeStep;
      const result = await requestJson<{ reply?: string; error?: string; chefTurn?: unknown; actions?: { type: string; recipeId: string; servings?: number }[] }>(
        `${getApiUrl()}/api/agent`,
        {
          method: 'POST',
          body: JSON.stringify({
            message,
            history,
            pantry,
            spoken,
            life,
            context: { lastTurn: prior, recipeId: entry.current.recipeId || sessionRef.current.activeRecipeId, recipeRevision: entry.current.recipeRevision || sessionRef.current.activeRecipeRevision, step: activeStep == null ? undefined : activeStep + 1, guests: sessionRef.current.activeServings || entry.current.servings },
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
      const groceries = result?.actions?.find(action => action.type === 'add_groceries');
      if (groceries) {
        const inventory = (await readConversationInventory()).rows;
        const shown = await makeLiveHandlers({ groceryInventory: inventory, ask: pending => { if (turnOpening === opening.current) setPendingAsk(pending); } })
          .confirm('update_shopping_list', { recipe_id: groceries.recipeId, servings: groceries.servings });
        if (turnOpening !== opening.current) return '';
        if (!shown) return 'I couldn’t prepare a list of measured shortages. Check the recipe and your pantry in My Kitchen.';
        if (groceryFollowUp(message)?.kind === 'save') {
          const lastUser = [...linesRef.current].reverse().find(line => line.role === 'user');
          if (lastUser) groceryApprovalLine.current = lastUser.id;
          await answerPendingAsk(true);
          return ' ';
        }
      }
      if (result?.chefTurn) {
        const selected = result.chefTurn as { recipeId?: string; recipeRevision?: string; servings?: number };
        if (selected.recipeId) {
          sessionRef.current.activeRecipeId = selected.recipeId;
          sessionRef.current.activeRecipeRevision = selected.recipeRevision || '';
          sessionRef.current.activeServings = selected.servings || null;
        }
        (sessionRef.current as { lastTurn?: unknown }).lastTurn = result.chefTurn;
      }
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
      const guided = groceryFollowUp(content)?.kind === 'save' ? null : advanceCookGuide(content, prior);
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
        finish(micBlockedRef.current
          ? BLOCKED_MIC_REPLY
          : micCheckLine({ spoken, cooking }), prior || { kind: 'chat', mode: 'mic_check', original: content });
        return;
      }
      if (/^(?:um+|uh+|hmm+|erm+)\s*$/.test(folded)) {
        finish('No rush, ask what you can eat and I’ll pick a few ideas, or name a dish.', { kind: 'chat', mode: 'clarify', original: content });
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
          const line = bits.join(' ') || 'That action is unavailable in guest mode. I can still help you plan or cook.';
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
        || (turn.kind === 'chat' && ['mic_check', 'clarify_hear_or_eat'].includes(String(turn.mode || '')));
      if (!localOnly) {
        agentTried = true;
        const reply = await askAgent(askText, prior);
        if (turnOpening !== opening.current) return;
        if (reply === ' ') return;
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
              ? 'I couldn’t answer that just now. You can try again.'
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
    speechDeadline.current.cancel();
    playbackDeadline.current.cancel();
    playbackTurn.current = -1;
    if (greetingFallback.current) clearTimeout(greetingFallback.current);
    greetingFallback.current = null;
    realtimeAbort.current?.abort();
    realtimeAbort.current = null;
    realtime.current?.close();
    realtime.current = null;
    replyQueue.current?.close();
    replyQueue.current = null;
    playbackBlocked.current = false;
    setRealtimeOn(false);
    setVoiceEngine('off');
    voiceEngineRef.current = 'off';
    respondingRef.current = false;
    playingRef.current = false;
    wave.setValue(0.2);
    closePhoto();
    setInterim('');
  };

  const voiceUnavailable = (reason: string) => {
    stopRealtime();
    keepListening.current = false;
    setPhase('offline');
    setNote(reason);
  };

  const recoverLiveVoice = () => {
    if (!realtime.current || !keepListening.current) return;
    if (reconnectAttempted.current) {
      voiceUnavailable('Voice disconnected. Tap to reconnect and pick up here.');
      return;
    }
    reconnectAttempted.current = true;
    stopRealtime();
    void startRealtime();
  };

  const onRealtimeEvent = async (event: any) => {
    const type = String(event?.type || '');
    const providerError = event?.error || event?.response?.status_details?.error;
    if (/credit_balance|insufficient_quota/.test(String(providerError?.code || ''))) {
      logVoice('voice-out-of-credit');
      voiceUnavailable('Live voice is out of API credit. You can keep typing here.');
      return;
    }
    if (/^(?:session_expired|session_timeout|session_duration_exceeded)$/.test(String(providerError?.code || ''))) {
      logVoice('voice-session-ended', String(providerError?.code));
      recoverLiveVoice();
      return;
    }
    if (type === 'microphone.requesting') {
      logVoice('mic-permission-pending');
      setNote('Waiting for microphone access. You can type while you wait.');
      return;
    }
    if (type === 'microphone.ready') {
      logVoice('mic-captured');
      updateMicBlocked(false);
      setMicHelp(false);
      setNote('Microphone ready. Connecting live voice…');
      return;
    }
    if (type === 'realtime.negotiating') {
      logVoice('realtime-negotiating');
      setNote('Microphone ready. Opening the live voice connection…');
      return;
    }
    if (type === 'playback.blocked') {
      playbackBlocked.current = true;
      setNote('Tap the microphone button to enable Chloe’s audio.');
      return;
    }
    if (type === 'input_audio_buffer.speech_started' || type === 'input_audio_buffer.speech_stopped') {
      if (keepListening.current) {
        logVoice(type.endsWith('started') ? 'speech-start' : 'speech-end');
        if (type.endsWith('stopped')) {
          speechDeadline.current.wait(String(event.item_id || ''), 6500, () => {
            if (!keepListening.current || !realtime.current) return;
            logVoice('transcription-timeout');
            setNote('I detected speech, but the words haven’t come through. You can speak again or type.');
          });
        }
      }
      return;
    }
    if (type === 'conversation.item.input_audio_transcription.failed') {
      speechDeadline.current.resolve(String(event.item_id || ''));
      if (keepListening.current) {
        logVoice('transcription-failed');
        setNote('I caught sound but couldn’t make out the words. You can try again or type.');
      }
      return;
    }
    if (type === 'conversation.item.input_audio_transcription.completed') {
      speechDeadline.current.resolve(String(event.item_id || ''));
      const id = String(event.item_id || '');
      if (id && captions.current.has(id)) return;
      if (id) captions.current.add(id);
      const said = String(event.transcript || '').trim();
      const connection = realtime.current;
      if (!connection) return;
      if (!said) {
        if (id) connection.send({ type: 'conversation.item.delete', item_id: id });
        if (keepListening.current && !playingRef.current) {
          logVoice('transcription-empty');
          setNote('I caught sound but couldn’t make out the words. You can try again or type.');
        }
        return;
      }
      const last = [...linesRef.current].reverse().find((line) => line.role === 'chloe');
      const awaitingZip = sessionRef.current.constraints?.awaitingZip === true || askedForZip(last?.text);
      const awaitingZipRemember = sessionRef.current.constraints?.awaitingZipRemember === true;
      const priceTalk = groceryPriceIntent(said, {
        awaitingZip,
        preferredZip: preferredZipRef.current,
        sessionZip: sessionRef.current.location,
      }) || zipRememberIntent(said, { awaitingRemember: awaitingZipRemember });
      const directed = keepListening.current && (admitChloeAudio(said, {
        active: true,
        spoken: last?.text || '',
        playbackRecent: playingRef.current || Date.now() - playbackStoppedAt.current < 2500,
        awaitingZip,
        awaitingZipRemember,
        preferredZip: preferredZipRef.current,
        sessionZip: sessionRef.current.location,
        mealTask: sessionRef.current.mealTask,
        hasPendingConfirm: Boolean(pendingAskRef.current),
        hasPendingGrocery: pendingAskRef.current?.name === 'update_shopping_list' || Boolean(savedListRef.current),
      }) || Boolean(priceTalk) || (inventoryThread.current.awaitingItems && (isIngredientList(said)
        || /^(?:i|we) (?:still )?have /i.test(said)
        || (inventoryThread.current.checkIngredient && /^(?:\d|one\b|two\b|three\b|four\b|five\b)/i.test(said)))));
      if (!directed) {
        if (id) connection.send({ type: 'conversation.item.delete', item_id: id });
        logVoice('room-audio-ignored');
        return;
      }
      voiceTurn.current += 1;
      playbackDeadline.current.cancel();
      reconnectAttempted.current = false;
      connection.send({ type: 'response.cancel' });
      if (respondingRef.current || playingRef.current) connection.send({ type: 'output_audio_buffer.clear' });
      logVoice('user-caption');
      setPhase('thinking');
      if (!playbackBlocked.current) setNote('');
      welcomeVersion.current += 1;
      setWelcome(null);
      const confirmChoice = pendingAskRef.current ? pendingConfirmIntent(said) : '';
      if (confirmChoice) {
        push('user', said);
        await answerPendingAsk(confirmChoice === 'yes', true);
        return;
      }
      if (offerCameraCheck(said, true) || handleSteakSeasoning(said, true)) return;
      if (await handleCookingMemory(said, true)) return;
      if ((cookReturnIntent(said) && await handleCookReturn(said, true)) || confirmCookStep(said, true)) return;
      if (await handleMealDecision(said, true)) return;
      if (await handleGroceryFollowUp(said, true) || await handleInventoryTurn(said, true) || await handleKitchenFollowUp(said) || await captureSelectedDish(said, true)) return;
      const prior = sessionRef.current.lastTurn;
      const greeting = isCasualHello(said.replace(/…/g, '.'));
      const guided = entry.current.recipeId || groceryFollowUp(said) ? null : advanceCookGuide(said, prior);
      if (guided?.turn?.cook?.dish && !greeting) sessionRef.current.lastTurn = guided.turn;
      if (guided?.say && /\b(?:too|still) (?:watery|thin|runny)\b/i.test(said)) {
        push('user', said);
        connection.send({ type: 'response.create', response: { instructions: spokenInstructions('Give this cooking correction without advancing: ' + JSON.stringify(guided.say)) } });
        return;
      }
      if (greeting) {
        push('user', said);
        const turn = voiceTurn.current;
        const reply = greetingReply();
        if (greetingFallback.current) clearTimeout(greetingFallback.current);
        greetingFallback.current = setTimeout(() => {
          greetingFallback.current = null;
          if (realtime.current !== connection || turn !== voiceTurn.current || playingRef.current) return;
          greetingFallbackTurn.current = turn;
          push('chloe', reply);
          setNote('Live audio hasn’t replied. You can keep talking or type here.');
        }, 2500);
        connection.send({
          type: 'response.create',
          response: { instructions: spokenInstructions('The cook just addressed you. Respond now, in audio, with this brief acknowledgment or cooking continuation: ' + JSON.stringify(reply)) },
        });
        return;
      }
      // Stage 1 trusted path: same Cuisine agent / published cards as typed chat — never invent.
      if (needsTrustedStage1Lookup(said, { previous: prior }) || priceTalk) {
        const turn = voiceTurn.current;
        push('user', said);
        try {
          const [inventory, life] = await Promise.all([readConversationInventory(), kitchen.life().catch(() => null)]);
          if (realtime.current !== connection || turn !== voiceTurn.current) return;
          const preview = pendingAskRef.current;
          const listId = savedListRef.current;
          const list = !preview && listId
            ? (await kitchen.groceryLists().catch(() => [])).find(item => item.id === listId)
            : undefined;
          const items = groceryPriceItems(preview, list);
          const history = linesRef.current.slice(-HISTORY_LIMIT).map(({ role, text }) => ({
            role: role === 'chloe' ? 'assistant' : 'user',
            content: text.slice(0, 900),
          }));
          const result = await requestJson<{
            reply?: string;
            chefTurn?: Record<string, unknown>;
            actions?: { type: string; recipeId?: string; title?: string; servings?: number; items?: { name: string; amount?: number; unit?: string }[] }[];
          }>(
            `${getApiUrl()}/api/agent`,
            {
              method: 'POST',
              body: JSON.stringify({
                message: said,
                spoken: true,
                life,
                pantry: inventory.rows.slice(0, 100),
                history,
                context: {
                  recipeId: entry.current.recipeId || sessionRef.current.activeRecipeId || undefined,
                  recipeRevision: entry.current.recipeRevision || sessionRef.current.activeRecipeRevision || undefined,
                  guests: sessionRef.current.activeServings || entry.current.servings || undefined,
                  lastTurn: prior || undefined,
                  preferredZip: preferredZipRef.current || undefined,
                  zip: sessionRef.current.location || undefined,
                  awaitingZip,
                  items,
                },
              }),
            },
            'Could not finish that Cuisine lookup.',
            20000,
          ).catch(() => null);
          if (realtime.current !== connection || turn !== voiceTurn.current) return;
          if (result?.chefTurn) {
            const next = result.chefTurn as { recipeId?: string; recipeRevision?: string; servings?: number; awaitingZip?: boolean; zip?: string; awaitingZipRemember?: boolean };
            if (next.recipeId) {
              sessionRef.current = mergeChloeSession(sessionRef.current, {
                activeRecipeId: next.recipeId,
                activeRecipeRevision: next.recipeRevision || '',
                activeServings: next.servings || null,
                lastTurn: result.chefTurn,
              });
            } else {
              sessionRef.current.lastTurn = result.chefTurn;
            }
            if (next.awaitingZip) {
              sessionRef.current = mergeChloeSession(sessionRef.current, { constraints: { awaitingZip: true } });
            }
            if (next.zip) {
              sessionRef.current = mergeChloeSession(sessionRef.current, {
                location: String(next.zip),
                constraints: { awaitingZip: false, awaitingZipRemember: Boolean(next.awaitingZipRemember) },
              });
            }
          }
          for (const action of result?.actions || []) {
            if (action.type === 'add_groceries' && action.recipeId) {
              await makeLiveHandlers({
                groceryInventory: inventory.rows,
                ask: (pending) => { if (realtime.current === connection && turn === voiceTurn.current) setPendingAsk(pending); },
              }).confirm('update_shopping_list', {
                recipe_id: action.recipeId,
                servings: action.servings,
              });
            }
          }
          const reply = String(result?.reply || '').trim()
            || 'I couldn’t verify that from Cuisine yet. Try naming a published dish, or keep typing.';
          sayKitchenResult(reply);
        } catch {
          if (realtime.current === connection && turn === voiceTurn.current) {
            sayKitchenResult('I couldn’t finish that Cuisine lookup just now. You can try again or type it.');
          }
        }
        return;
      }
      push('user', said);
      const turn = voiceTurn.current;
      const previous = voicePantryItem.current;
      if (previous?.connection === connection) connection.send({ type: 'conversation.item.delete', item_id: previous.id });
      const pantryItemId = 'cuisine-pantry-' + turn;
      connection.send({
        type: 'conversation.item.create',
        item: { id: pantryItemId, type: 'message', role: 'system', content: [{ type: 'input_text', text: [
          'For questions about what is available at home, check My Kitchen before making an inventory claim.',
          sessionRef.current.mealTask ? 'Current planned meal context: ' + JSON.stringify(sessionRef.current.mealTask) + '. If it has no recipe ID, ask which option to use before giving ingredients or proposing groceries.' : '',
          sessionRef.current.constraints?.driving ? 'The cook is driving. Answer aloud and defer visual and retailer actions until parked.' : '',
        ].filter(Boolean).join('\n') }] },
      });
      voicePantryItem.current = { connection, id: pantryItemId };
      connection.send({ type: 'response.create' });
      return;
    } else if (type === 'response.created') {
      if (event.response?.id) responseTurns.current.set(event.response.id, replyQueue.current?.activeTurn() ?? voiceTurn.current);
      respondingRef.current = true;
      logVoice('response-started');
      if (keepListening.current) setPhase('thinking');
    } else if (type === 'output_audio_buffer.started') {
      logVoice('audio-playback-start');
      const responseId = String(event.response_id || '');
      const turn = responseTurns.current.get(responseId) ?? replyQueue.current?.activeTurn() ?? voiceTurn.current;
      playbackTurn.current = turn;
      playbackDeadline.current.resolve(turn);
      playingRef.current = true;
      if (keepListening.current) setPhase('speaking');
    }
    else if (type === 'response.cancelled' || type === 'response.canceled') {
      respondingRef.current = false;
      logVoice('response-cancelled');
      if (keepListening.current) setPhase('listening');
    } else if (type === 'response.done') {
      respondingRef.current = false;
      logVoice('response-done', String(event.response?.status || ''));
      if (keepListening.current) setPhase((current) => current === 'thinking' ? 'listening' : current);
    } else if (type === 'output_audio_buffer.stopped' || type === 'output_audio_buffer.cleared') {
      if (playingRef.current) playbackStoppedAt.current = Date.now();
      playingRef.current = false;
      if (keepListening.current) setPhase('listening');
    } else if (type === 'response.output_audio_transcript.done' || type === 'response.audio_transcript.done') {
      const id = String(event.item_id || '');
      if (id && captions.current.has(id)) return;
      if (id) captions.current.add(id);
      const line = String(event.transcript || '').trim();
      if (line) {
        const captionTurn = responseTurns.current.get(String(event.response_id || ''));
        if (captionTurn != null && captionTurn !== voiceTurn.current) return;
        if (greetingFallback.current && (responseTurns.current.get(String(event.response_id || '')) ?? voiceTurn.current) === voiceTurn.current) {
          clearTimeout(greetingFallback.current);
          greetingFallback.current = null;
        }
        logVoice('assistant-caption');
        const expectedTurn = captionTurn ?? voiceTurn.current;
        if (keepListening.current && playbackTurn.current !== expectedTurn && !playbackBlocked.current) {
          playbackDeadline.current.wait(expectedTurn, 3500, () => {
            if (!keepListening.current || voiceTurn.current !== expectedTurn || playbackTurn.current === expectedTurn) return;
            logVoice('audio-playback-timeout');
            setNote('Chloe’s reply is in the chat, but audio playback hasn’t started.');
          });
        }
        if (greetingFallbackTurn.current !== (responseTurns.current.get(String(event.response_id || '')) ?? voiceTurn.current)) {
          push('chloe', line);
        } else {
          greetingFallbackTurn.current = -1;
          if (!playbackBlocked.current) setNote('');
        }
      }
    } else if (type === 'error') {
      if (replyQueue.current?.reject(event.error?.event_id)) return;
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
    if (turn === voiceTurn.current && keepListening.current && event.response?.status === 'failed') {
      setNote('I heard you, but my voice reply failed. You can keep talking or type here.');
    }
    const calls = completedVoiceCalls(event);
    const connection = realtime.current;
    if (!connection) return;
    if (turn !== voiceTurn.current) {
      for (const call of calls) {
        connection.send({
          type: 'conversation.item.create',
          item: { type: 'function_call_output', call_id: call.callId, output: '{"ok":false,"error":"The cook moved to a new turn."}' },
        });
      }
      replyQueue.current?.finish();
      return;
    }
    replyQueue.current?.finish();
    if (!calls.length) return;
    const groceryInventory = calls.some(call => call.name === 'update_shopping_list')
      ? (await readConversationInventory()).rows : undefined;
    if (realtime.current !== connection || turn !== voiceTurn.current) return;
    const handlers = {
      ...makeLiveHandlers({
        cooking: entry.current.cooking,
        groceryInventory,
        ask: (pending) => { if (realtime.current === connection && turn === voiceTurn.current) setPendingAsk(pending); },
      }),
      dinner: dinner.run,
      draftMessage: prepareMessage,
      week: weekAction,
      requestPhoto: (subject: string) => {
        setPhotoDraft('');
        setPhotoRequest(subject || 'the food or step we’re talking about');
        return { ok: true, executed: false, status: 'awaiting_cook_choice', note: 'Ask the cook to take or choose a photo using the buttons here. They can skip. The camera is off.' };
      },
    };
    let hasResults = false;
    let groceryOffered = false;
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
      const startedAt = Date.now();
      const result = await runLiveTool(call, handlers, realtimeCalls.current);
      logVoice('tool-finished', call.name + ' ' + (Date.now() - startedAt) + 'ms');
      if (!result || realtime.current !== connection) continue;
      const [toolOutput] = toolReplyEvents(result);
      connection.send(toolOutput);
      hasResults = true;
      if (call.name === 'update_shopping_list') groceryOffered = true;
    }
    if (groceryOffered && realtime.current === connection && turn === voiceTurn.current && pendingAskRef.current?.name === 'update_shopping_list') {
      const lastUser = [...linesRef.current].reverse().find(line => line.role === 'user');
      if (lastUser && lastUser.id !== groceryApprovalLine.current && groceryFollowUp(lastUser.text)?.kind === 'save') {
        groceryApprovalLine.current = lastUser.id;
        await answerPendingAsk(true);
        return;
      }
    }
    if (hasResults && realtime.current === connection && turn === voiceTurn.current && !respondingRef.current) {
      connection.send({ type: 'response.create' });
    }
  };

  // Returns true when Realtime is live. Guests (401), an unconfigured server, or a failed connection return false.
  const startRealtime = async (household = kitchen.life().catch(() => null)) => {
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
    let startupStage = 'voice session';
    const deadline = setTimeout(() => {
      if (realtimeAbort.current !== abort || realtime.current) return;
      logVoice('realtime-setup-timeout', startupStage);
      voiceUnavailable(startupStage === 'microphone permission'
        ? 'Microphone access timed out. Check browser permissions, then tap to retry or keep typing.'
        : 'Live voice connection timed out. Tap to retry or keep typing.');
    }, 25000);
    setVoiceEngine('connecting');
    setPhase('idle');
    voiceEngineRef.current = 'connecting';
    logVoice('realtime-connecting');
    setNote('Connecting live voice…');
    try {
      const cook = (sessionRef.current as { lastTurn?: { cook?: Record<string, unknown> } })?.lastTurn?.cook || null;
      // Household preferences are optional for opening a voice session.
      let contextTimeout: ReturnType<typeof setTimeout> | undefined;
      const contextDeadline = new Promise<null>(resolve => {
        contextTimeout = setTimeout(() => resolve(null), 750);
      });
      const life = await Promise.race([household, contextDeadline]).finally(() => clearTimeout(contextTimeout));
      if (abort.signal.aborted) throw Error('Voice connection timed out.');
      const { getStep } = entry.current;
      const recipeRevision = entry.current.recipeRevision || sessionRef.current.activeRecipeRevision;
      const recipeId = entry.current.recipeId || (recipeRevision ? sessionRef.current.activeRecipeId : undefined);
      const servings = sessionRef.current.activeServings || entry.current.servings;
      const step = getStep?.() ?? sessionRef.current.activeStep ?? undefined;
      const session = await chefApi.liveVoice({ mode: 'chloe', recipeId, recipeRevision, servings, step, cook, context: liveContext(life) }, abort.signal);
      if (abort.signal.aborted) throw Error('Voice connection timed out.');
      const connection = await createVoiceTransport({
        token: session.token,
        initiallyMuted: true,
        signal: abort.signal,
        onLevel: (level) => {
          if (abort.signal.aborted || !keepListening.current) return;
          wave.setValue(Math.max(0.2, Math.min(level, 1)));
        },
        onEvent: (event) => {
          if (abort.signal.aborted) return;
          if (event.type === 'microphone.requesting') startupStage = 'microphone permission';
          if (event.type === 'microphone.ready') startupStage = 'voice connection';
          void onRealtimeEvent(event);
        },
        onState: (state) => {
          if (abort.signal.aborted || realtimeAbort.current !== abort) return;
          if (state === 'connected') {
            logVoice('realtime-link', state);
            return;
          }
          logVoice('realtime-link', state);
          if (!realtime.current) return; // setup failures are handled by startRealtime
          if (keepListening.current) recoverLiveVoice();
          else voiceUnavailable('Voice disconnected. Tap to reconnect and pick up here.');
        },
      });
      if (abort.signal.aborted) { connection.close(); throw Error('Voice connection timed out.'); }
      const queue = createLiveReplyQueue(connection.send, {
        onFailure: (turn, reason) => {
          logVoice('reply-request-failed', reason);
          if (turn !== voiceTurn.current || !keepListening.current) return;
          respondingRef.current = false;
          if (!playingRef.current) setPhase('listening');
          setNote('I heard you, but my voice reply didn’t come through. You can keep talking or type here.');
        },
      });
      replyQueue.current = queue;
      realtime.current = { ...connection, send: event => queue.send(event, voiceTurn.current) };
      setRealtimeOn(true);
      setVoiceEngine('live');
      voiceEngineRef.current = 'live';
      setPhase('listening');
      keepListening.current = true;
      connection.mute(false);
      if (!playbackBlocked.current) setNote('');
      updateMicBlocked(false);
      setMicHelp(false);
      logVoice('realtime-ready');
      return true;
    } catch (error) {
      if (realtimeAbort.current !== abort) return false;
      realtimeAbort.current = null;
      const err = error as { name?: string; message?: string; status?: number; detail?: string };
      if (err.name === 'AbortError') return false;
      if (err.name === 'TimeoutError') {
        logVoice('realtime-connect-failed', startupStage);
        voiceUnavailable(startupStage === 'microphone permission'
          ? 'Microphone access timed out. Check browser permissions, then tap to retry or keep typing.'
          : 'Live voice connection timed out. Tap to retry or keep typing.');
        return false;
      }
      const detail = String(err.detail || '');
      const leaked = /sk-|api[_-]?key|bearer|sensitive/i.test(detail);
      const blocked = err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError'
        || err.name === 'SecurityError' || /permission denied|microphone access (?:was )?(?:denied|blocked)/i.test(err.message || '');
      if (blocked) updateMicBlocked(true);
      const micReason = blocked
        ? 'microphone access was denied. Allow it in browser or device settings'
        : err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError' ? 'no microphone was found' : '';
      const reason = /credit_balance|insufficient_quota/.test(detail)
        ? 'the voice account is out of credit'
        : (micReason || err.message || 'the live voice connection could not be established');
      logVoice('realtime-connect-failed', `${err.status || ''} ${reason}${leaked ? ' provider-detail-hidden' : ''}`);
      voiceUnavailable(blocked ? '' : reason === 'the voice account is out of credit'
          ? 'Live voice is out of API credit. You can keep typing here.'
          : `Live voice unavailable. ${reason}`);
      return false;
    } finally {
      clearTimeout(deadline);
      if (abort.signal.aborted && realtimeAbort.current === abort) realtimeAbort.current = null;
    }
  };

  const answerPendingAsk = async (yes: boolean, spoken = Boolean(realtime.current)) => {
    const pending = pendingAskRef.current;
    if (!pending || confirmationBusy.current) return false;
    const connection = spoken ? realtime.current : null;
    const epoch = opening.current;
    if (yes && pending.name === 'update_shopping_list') {
      if (!mealTaskAllowsPreview(sessionRef.current.mealTask, pending)) {
        setPendingAsk(null);
        replyWithRecipeFacts('That draft belongs to a different meal. Which recipe should I use for the grocery list?', spoken);
        return false;
      }
      const recentSoup = [...linesRef.current].reverse().find(line => line.role === 'chloe' && /\b(?:vegetable|butternut squash) soup\b/i.test(line.text));
      const lastUser = [...linesRef.current].reverse().find(line => line.role === 'user');
      if (!sessionRef.current.mealTask && !namedGroceryRequest(lastUser?.text) && soupContextConflict(recentSoup?.text, pending.title)) {
        setPendingAsk(null);
        replyWithRecipeFacts(`We discussed vegetable soup. This draft is for ${pending.title}. Which version should I use?`, spoken);
        return false;
      }
    }
    setPendingAsk(null);
    confirmationBusy.current = true;
    let saved = false;
    let text = `The cook chose not to ${pending.name === 'save_recipe' ? 'save' : 'add to the grocery list'} ${pending.title}.`;
    try {
      if (yes) {
        const task = sessionRef.current.mealTask;
        const inventory = pending.name === 'update_shopping_list'
          ? task?.recipeId === pending.recipeId && task.ingredientsMissing ? [] : (await readConversationInventory()).rows
          : undefined;
        const result = await carryOut(pending, list => { if (epoch === opening.current) { savedListRef.current = list.id; setSavedListId(list.id); } }, inventory);
        if (epoch !== opening.current) return false;
        saved = true;
        text = `The cook confirmed. ${result}`;
        setNote('');
        if (!connection) push('chloe', result);
      }
    } catch (error) {
      if (epoch !== opening.current) return false;
      const message = error instanceof Error ? error.message : 'That change could not be saved.';
      text = message;
      setNote(text);
      if (!connection) push('chloe', message);
      if (!/pantry changed|recipe changed/i.test(message)) setPendingAsk(pending);
    } finally {
      confirmationBusy.current = false;
    }
    if (!connection || connection !== realtime.current) return saved;
    connection.send({ type: 'response.cancel' });
    connection.send({ type: 'output_audio_buffer.clear' });
    connection.send({ type: 'conversation.item.create', item: { type: 'message', role: 'system', content: [{ type: 'input_text', text }] } });
    connection.send({ type: 'response.create', response: { instructions: spokenInstructions('Read the recorded result plainly. Report a save only when the result confirms it.') } });
    return saved;
  };

  const sayKitchenResult = (message: string) => {
    const connection = realtime.current;
    if (!connection) push('chloe', message);
    else connection.send({ type: 'response.create', response: { instructions: spokenInstructions('State this Cuisine result without changing its meaning: ' + JSON.stringify(message)) } });
  };

  const savePantryDraft = async () => {
    const draft = pantryDraftRef.current;
    if (!draft || pantrySaving.current) return;
    pantrySaving.current = true;
    const epoch = opening.current;
    try {
      const stock = await kitchen.pantry();
      if (epoch !== opening.current) return;
      if (JSON.stringify(stock) !== draft.before) {
        setPantryDraft(null);
        sayKitchenResult('My Kitchen changed since that preview. Tell me the update again so I can check the current quantities.');
        return;
      }
      const result = applyStatement(stock, draft.action);
      if (JSON.stringify(result.items) === JSON.stringify(stock)) {
        setPantryDraft(null);
        sayKitchenResult(result.notes[0] || 'That didn’t change any pantry items.');
        return;
      }
      const saved = await kitchen.commitPantry(result.items, result.summary, draft.id);
      if (epoch !== opening.current) return;
      setPantryDraft(null);
      sayKitchenResult(saved ? 'My Kitchen is updated. ' + (result.notes[0] || result.summary) : 'That pantry update was already recorded.');
    } catch {
      if (epoch === opening.current) sayKitchenResult('I couldn’t confirm the pantry update. Your preview is still here.');
    } finally { pantrySaving.current = false; }
  };

  const isIngredientList = (message: string) => /^[\p{L}\d ,]+$/u.test(message) && /,|\band\b/i.test(message);

  const readConversationInventory = async () => {
    const enabled = await AsyncStorage.getItem('cuisine.chefUseKitchen').then(value => value !== 'off', () => false);
    const saved = enabled ? await kitchen.pantry().catch(() => null) : null;
    const { removed, confirmed, fridgeEmpty } = inventoryThread.current;
    return { saved, status: inventoryStatus(saved), rows: conversationInventory(saved, removed, confirmed, fridgeEmpty) as PantryItem[] };
  };

  const handleInventoryTurn = async (message: string, spoken: boolean) => {
    let intent = inventoryIntent(message);
    const memory = inventoryThread.current;
    if (intent?.kind === 'usedReference') {
      const food = memory.checkIngredient || (memory.recentlySuggested.length === 1 ? memory.recentlySuggested[0] : '');
      if (food) intent = { kind: 'remove', foods: food };
      else {
        push('user', message);
        const question = 'Which ingredient did you use up?';
        if (spoken) sayKitchenResult(question);
        else push('chloe', question);
        return true;
      }
    }
    const statement = message.match(/^(?:i|we) (?:still have|have|actually have) (.+?)[.!]?$/i)?.[1];
    const amountOnly = (statement || message).trim().match(/^([0-9]+(?:\.[0-9]+)?|one|two|three|four|five|six|seven|eight|nine|ten)(?: (g|kg|grams?|lbs?|pounds?|oz|ounces?|cups?|pieces?))?[.!]?$/i);
    const supplied = memory.checkIngredient && amountOnly
      ? [amountOnly[1], amountOnly[2], memory.checkIngredient].filter(Boolean).join(' ')
      : memory.active && (memory.awaitingItems || /^(?:i|we) (?:still have|actually have) /i.test(message)) ? statement : undefined;
    const entered = supplied || (!intent && memory.awaitingItems
      && (isIngredientList(message) || (memory.enteringItems && /^[\p{L}\d ]+$/u.test(message))) ? message : '');
    const startSuggested = /^(?:yes(?:,? please)?|walk me through it|start cooking)[.!]?$/i.test(message.trim()) ? memory.suggested : null;
    const saveCorrection = /^save (?:that|the correction|this change)(?: (?:to|in) my kitchen)?[.!]?$/i.test(message.trim()) ? memory.saveStatement : '';
    if (!intent && !entered && !startSuggested && !saveCorrection) return false;

    const epoch = opening.current;
    const turn = voiceTurn.current;
    const reply = (text: string) => {
      if (epoch !== opening.current || turn !== voiceTurn.current) return;
      if (spoken) sayKitchenResult(text);
      else push('chloe', text);
    };
    push('user', message);
    memory.active = true;
    memory.awaitingItems = false;
    memory.enteringItems = false;
    memory.checkIngredient = '';
    setInventoryActions(false);

    if (startSuggested) {
      memory.suggested = null;
      closeMode(cookHref(startSuggested.id, undefined, startSuggested.servings));
      return true;
    }
    memory.suggested = null;
    if (saveCorrection) {
      try {
        const stock = await kitchen.pantry();
        if (epoch !== opening.current || turn !== voiceTurn.current) return true;
        const action = parseStatement(saveCorrection, stock);
        if (action.confirm && !action.blocked) {
          setPantryDraft({ action, before: JSON.stringify(stock), id: 'chloe-pantry-' + Date.now() });
          reply(action.summary + ' Confirm to save this in My Kitchen.');
        } else reply(action.summary);
      } catch { reply('I couldn’t prepare that change for My Kitchen.'); }
      return true;
    }

    if (intent?.kind === 'remove') {
      const foods = parseQuickAdd(intent.foods || '').map(item => item.name);
      foods.forEach(food => memory.removed.add(food));
      memory.saveStatement = foods.length === 1 ? `I finished the ${foods[0]}` : '';
      memory.confirmed = memory.confirmed.filter(item => !foods.some(food => sameFood(food, item.name)));
      reply(`Got it. I’ll leave out ${foods.join(', ')} for this conversation.`);
      return true;
    }
    if (intent?.kind === 'empty') {
      memory.fridgeEmpty = true;
      memory.saveStatement = '';
      reply('Want me to check your pantry for something you can make, or help put together a short shopping list?');
      return true;
    }
    if (entered) {
      const now = new Date().toISOString();
      const parsed = parseQuickAdd(entered.replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten)\b/gi,
        word => String(['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'].indexOf(word.toLowerCase()) + 1)));
      const additions = parsed.map((item, index) => ({
        id: `chloe-confirmed-${now}-${index}`, name: item.name, amount: item.quantity, unit: item.unit, uncertain: item.uncertain, updatedAt: now,
      }));
      for (const item of additions) {
        for (const name of memory.removed) if (sameFood(name, item.name)) memory.removed.delete(name);
        memory.confirmed = memory.confirmed.filter(row => foodKey(row.name) !== foodKey(item.name));
      }
      memory.confirmed.push(...additions);
      memory.saveStatement = additions.length === 1 && additions[0].amount
        ? `I actually have ${additions[0].amount} ${additions[0].unit} ${additions[0].name}` : '';
    }

    if (!spoken) setBusy(true);
    try {
      const saved = await readConversationInventory();
      if (epoch !== opening.current || turn !== voiceTurn.current) return true;
      if (intent?.kind === 'list') {
        reply(savedInventoryReply(saved.saved, intent.location));
        return true;
      }
      const rows = saved.rows;
      if (!rows.length) {
        memory.awaitingItems = true;
        setInventoryActions(true);
        reply(saved.status === 'unavailable'
          ? 'I couldn’t check My Kitchen. Tell me a few things you have, or show me your fridge.'
          : 'I don’t have any available ingredients logged for this meal. Tell me what you have or scan your fridge.');
        return true;
      }

      const names = [...new Set(rows.map(item => item.name))].slice(0, 5);
      const servings = sessionRef.current.activeServings || entry.current.servings || undefined;
      const recipeId = entry.current.recipeId || sessionRef.current.activeRecipeId;
      if (intent?.kind === 'enough') {
        const named = intent.dish ? writtenRecipeFor(intent.dish) : null;
        const recipe = intent.dish ? named : recipeId
          ? (await chefApi.recipe(recipeId, entry.current.recipeRevision || sessionRef.current.activeRecipeRevision || undefined)).recipe : null;
        if (!recipe) {
          reply(intent.dish ? `Open the recipe for ${intent.dish} so I can compare its exact ingredients with My Kitchen.` : 'Which dish should I check against My Kitchen?');
          return true;
        }
        const review = pantryReadiness(recipe, rows, { servings, assumeStaples: false });
        if (review.unknown[0] && epoch === opening.current && turn === voiceTurn.current) {
          memory.checkIngredient = review.unknown[0].name;
          memory.awaitingItems = true;
        }
        reply(review.ready ? `You have enough for ${recipe.title}.`
          : [review.missing.length ? `You still need ${review.missing.map(item => item.name).join(', ')}.` : '',
            review.unknown[0] ? `Can you check how much ${review.unknown[0].name} you have?` : ''].filter(Boolean).join(' ')
            || `My Kitchen doesn’t have enough detail to check ${recipe.title}.`);
        return true;
      }

      const life = await kitchen.life();
      const result = await requestJson<{ matches: { recipe: Recipe; readiness: PantryReview }[] }>(
        `${getApiUrl()}/api/catalog/pantry`, {
          method: 'POST',
          body: JSON.stringify({ inventory: rows.slice(0, 100), life, servings, assumeStaples: false }),
        }, 'Could not match your kitchen ingredients.', 8000);
      const pick = result.matches.find(({ recipe }) => !recipe.ingredients.some(ingredient =>
        [...memory.removed].some(food => sameFood(food, ingredient.name))));
      if (!pick) {
        reply(`I can work with ${names.join(', ')}. I couldn’t find a recipe match in Cuisine yet. Want to add another ingredient?`);
      } else if (pick.readiness.ready) {
        const used = pick.readiness.lines.filter(item => item.state === 'available').map(item => item.name).slice(0, 4);
        reply(`You’ve got ${used.join(', ')}. I’d make ${pick.recipe.title}. Want me to walk you through it?`);
        if (epoch === opening.current && turn === voiceTurn.current) {
          memory.recentlySuggested = used;
          memory.suggested = { id: pick.recipe.id, servings: servings || pick.recipe.servings };
          sessionRef.current = mergeChloeSession(sessionRef.current, {
            activeRecipeId: pick.recipe.id, activeRecipeRevision: pick.recipe.revision,
            activeServings: servings || pick.recipe.servings,
          });
        }
      } else if (pick.readiness.unknown[0] && !pick.readiness.missing.length) {
        const ingredient = pick.readiness.unknown[0].name;
        if (epoch === opening.current && turn === voiceTurn.current) {
          memory.checkIngredient = ingredient;
          memory.awaitingItems = true;
        }
        reply(`${pick.recipe.title} could work. How much ${ingredient} do you have?`);
      } else {
        reply(`${pick.recipe.title} is close. ${pick.readiness.label}`);
      }
    } catch {
      reply('I couldn’t finish checking My Kitchen just now. Tell me what you have, or try again.');
    } finally {
      if (epoch === opening.current && !spoken) setBusy(false);
    }
    return true;
  };

  const handleKitchenFollowUp = async (message: string) => {
    if (pantryDraftRef.current && /^confirm (?:the |my )?pantry update[.!]?$/i.test(message)) {
      push('user', message);
      await savePantryDraft();
      return true;
    }
    const epoch = opening.current;
    const turn = voiceTurn.current;
    const sentence = chloePantryStatement(message);
    const useFirst = isUseFirstAsk(message);
    const day = message.trim().match(/^(?:add|save|plan) (?:it|that|that meal) (?:for|on) (monday|tuesday|wednesday|thursday|friday|saturday|sunday)[.!]?$/i)?.[1];
    const pickToPlan = day ? useFirstPick.current : null;
    if (!sentence && !useFirst && !pickToPlan) return false;
    push('user', message);
    try {
      if (day && pickToPlan) {
        const preferences = await kitchen.planPrefs();
        if (epoch !== opening.current || turn !== voiceTurn.current) return true;
        const result = await weekAction('draft_week_meals', {
          recipes: [{ recipe_id: pickToPlan.id, weekday: day.toLowerCase(), meal: 'dinner', servings: preferences.servings || pickToPlan.servings || 2 }],
          save_recipes: 'no',
        });
        if (epoch === opening.current && turn === voiceTurn.current) {
          sayKitchenResult(result.ok ? 'The dinner change is ready to review. Choose Save week to apply it and update groceries.' : ('error' in result ? result.error : '') || 'I couldn’t draft that plan change.');
        }
      } else if (useFirst) {
        const dates = await readPantryExpiries();
        const item = dates.items?.find(item => item.days >= 0);
        const suggestion = item ? await suggestVoiceWeek('any', 'dinner', accountId, { pantryFocus: item.name }) : null;
        if (epoch !== opening.current || turn !== voiceTurn.current) return true;
        const pick = suggestion?.recipes?.[0];
        useFirstPick.current = pick || null;
        const reply = !dates.ok ? dates.error : !item ? 'There are no upcoming dates saved in My Kitchen.' : pick
          ? `Start with ${item.name}. I found ${pick.title}, which uses it. You can say “add that on Friday,” or choose another day.`
          : `${item.name} is the next item with a saved date. I couldn’t find a matching dinner within your current preferences.`;
        sayKitchenResult(reply || 'I couldn’t check your pantry dates.');
      } else {
        const stock = await kitchen.pantry();
        if (epoch !== opening.current || turn !== voiceTurn.current) return true;
        const action = parseStatement(sentence, stock);
        if (action.confirm && !action.blocked) {
          setPantryDraft({ action, before: JSON.stringify(stock), id: 'chloe-pantry-' + Date.now() });
          sayKitchenResult(action.summary + ' Say “confirm pantry update” or use the button.');
        } else {
          setPantryDraft(null);
          sayKitchenResult(action.summary);
        }
      }
    } catch {
      if (epoch === opening.current && turn === voiceTurn.current) sayKitchenResult('I couldn’t check My Kitchen just now.');
    }
    return true;
  };

  const replyWithRecipeFacts = (message: string, spoken: boolean) => {
    if (spoken && realtime.current) sayKitchenResult(message);
    else push('chloe', message);
  };

  const rememberedDishId = (message: string) => {
    const name = selectedDishName(message) || message;
    return resolveCookDish(name)?.recipeId || writtenRecipeFor(name)?.id;
  };

  const lookupChloeRecipe = async (dish: string) => {
    const id = rememberedDishId(dish);
    const known = id ? await chefApi.recipe(id).catch(() => null) : null;
    if (known) return known;
    const result = await resolvePublicRecipe(dish);
    if (result.status === 'needs_clarification') {
      const choices = (result.clarifications || []).map(choice => choice.label || choice.name).join(', ');
      throw new Error(`Which version should I use?${choices ? ' ' + choices : ''}`);
    }
    if (result.status !== 'ready' || !result.recipe?.id) {
      throw new Error(result.error || `I couldn’t verify a complete recipe for ${dish}.`);
    }
    return chefApi.recipe(result.recipe.id);
  };

  const captureSelectedDish = async (message: string, spoken: boolean) => {
    const name = selectedDishName(message) || chloeRecipeRequest(message) || resolveCookDish(message)?.name;
    if (!name) return false;
    const epoch = opening.current;
    const turn = voiceTurn.current;
    push('user', message);
    try {
      const { recipe } = await lookupChloeRecipe(name);
      if (epoch !== opening.current || turn !== voiceTurn.current) return true;
      if (recipe.quality?.status === 'blocked' || !recipe.ingredients.length) {
        replyWithRecipeFacts(`I found ${recipe.title}, but its ingredient list needs review before we shop from it.`, spoken);
        return true;
      }
      setPendingAsk(null);
      if (sessionRef.current.activeRecipeId !== recipe.id) {
        savedListRef.current = '';
        setSavedListId('');
      }
      sessionRef.current = mergeChloeSession(sessionRef.current, {
        mealTask: sessionRef.current.mealTask ? { ...sessionRef.current.mealTask, recipeId: recipe.id, revision: recipe.revision || '', servings: recipe.servings, ingredientsMissing: false } : null,
        activeRecipeId: recipe.id, activeRecipeRevision: recipe.revision, activeServings: recipe.servings, activeStep: null,
        lastTurn: { kind: 'recipe', dish: recipe.title, recipeId: recipe.id, recipeRevision: recipe.revision, servings: recipe.servings },
      });
      replyWithRecipeFacts(`Let’s make ${recipe.title}. The recipe serves ${recipe.servings || 'an unspecified number of people'}. I can show you the ingredients and walk you through the steps.`, spoken);
    } catch (error) {
      if (epoch === opening.current && turn === voiceTurn.current) replyWithRecipeFacts(error instanceof Error ? error.message : 'I couldn’t load that recipe.', spoken);
    }
    return true;
  };

  const showMealActions = (recipeId: string, title: string) => {
    setWelcome({ line: title, actions: [
      ...(recipeId ? [{ label: 'View recipe', run: () => closeMode(`/home/recipe/${encodeURIComponent(recipeId)}`) }] : []),
      { label: 'Pick something else', run: () => { void answer('Pick something else'); } },
    ] });
  };

  const handleMealDecision = async (message: string, spoken: boolean) => {
    const greeting = isCasualHello(message);
    if (greeting && entry.current.getCookView?.()) return false;
    const current = sessionRef.current.mealTask;
    const decision = mealDecision(message, current, greeting);
    if (!decision) return false;
    push('user', message);

    const epoch = opening.current;
    const turn = voiceTurn.current;
    setPendingAsk(null);
    savedListRef.current = '';
    setSavedListId('');
    // Fresh one-dish pick on every correction / resume — never replay the last plate or restart greeting UI.
    const task = {
      ...decision,
      options: [] as { id: string; title: string; minutes?: number; why?: string }[],
      recipeId: '',
      revision: '',
      recommendation: '',
      kitchenChecked: Boolean(decision.kitchenChecked || current?.kitchenChecked),
    };
    sessionRef.current = mergeChloeSession(sessionRef.current, { mealTask: task });
    const stillCurrent = () => epoch === opening.current && turn === voiceTurn.current && sessionRef.current.mealTask === task;
    if (spoken && !playbackBlocked.current) setNote('Checking My Kitchen…');
    const inventory = await readConversationInventory();
    if (!stillCurrent()) return true;
    const kitchenOk = inventory.status === 'stocked' || inventory.status === 'unlogged';
    const result = await makeLiveHandlers({ groceryInventory: inventory.rows, ask: () => undefined }).read('recommend_recipes', {
      request: [
        'Recommend', task.cuisine, task.lateLunch ? 'late lunch' : task.meal, 'recipes',
        task.minutes ? `under ${task.minutes} minutes` : '',
        ...task.diets, ...task.gearMissing.map(gear => `without ${gear}`),
      ].filter(Boolean).join(' '),
      equipment_only: task.equipment || undefined,
      strict_cuisine: task.cuisine || undefined,
      exclude_ids: task.rejected.map((item: { id: string }) => item.id).join(',') || undefined,
      exclude_families: [...new Set(task.rejected.map((item: { title: string }) => mealFamily(item.title)).filter(Boolean))].join(',') || undefined,
    });
    if (!stillCurrent()) return true;
    if (spoken && !playbackBlocked.current) setNote('');
    const [option] = mealTaskOptions(result.result?.options);
    if (!option) {
      const label = [task.cuisine === 'Japan' ? 'Japanese' : task.cuisine, task.lateLunch ? 'late lunch' : task.meal || 'meal'].filter(Boolean).join(' ');
      replyWithRecipeFacts(`I couldn’t find a different published ${label} recipe right now.`, spoken);
      return true;
    }
    const found = await chefApi.recipe(option.id).catch(() => null);
    if (!stillCurrent()) return true;
    const recipe = found?.recipe;
    if (!recipe?.ingredients.length || recipe.quality?.status === 'blocked') {
      replyWithRecipeFacts(`I found ${option.title}, but I couldn’t verify its recipe card just now.`, spoken);
      return true;
    }
    const readiness = pantryReadiness(recipe, inventory.rows, { servings: recipe.servings, assumeStaples: false });
    const priorKitchen = Boolean(task.kitchenChecked);
    const kitchenAside = mealKitchenAside(inventory.status, readiness);
    const recommendation = mealRecommendationLine({
      task,
      title: recipe.title,
      minutes: option.minutes,
      kitchenAside,
      resume: Boolean(decision.resume),
      kitchenKnown: priorKitchen,
    });
    sessionRef.current = mergeChloeSession(sessionRef.current, {
      mealTask: {
        ...task,
        recipeId: recipe.id,
        revision: recipe.revision || '',
        servings: recipe.servings,
        options: [option],
        recommendation,
        kitchenChecked: priorKitchen || kitchenOk,
      },
    });
    replyWithRecipeFacts(recommendation, spoken);
    showMealActions(recipe.id, recipe.title);
    return true;
  };

  const handleGroceryFollowUp = async (message: string, spoken = false) => {
    const mealDate = mealPlanningIntent(message);
    if (mealDate) {
      const epoch = opening.current;
      const turn = voiceTurn.current;
      push('user', message);
      setPendingAsk(null);
      savedListRef.current = '';
      setSavedListId('');
      const task = {
        date: mealDate, options: [], recipeId: '', revision: '',
        servings: interpretCookingRequest(message).servings || null,
        ingredientsMissing: false,
      };
      sessionRef.current = mergeChloeSession(sessionRef.current, { mealTask: task });
      const result = await makeLiveHandlers({ ask: () => undefined }).read('recommend_recipes', { request: message });
      if (epoch !== opening.current || turn !== voiceTurn.current || sessionRef.current.mealTask !== task) return true;
      const options = mealTaskOptions((result.result as { options?: unknown } | undefined)?.options);
      sessionRef.current = mergeChloeSession(sessionRef.current, { mealTask: { ...task, options } });
      replyWithRecipeFacts(options.length ? options.map(option =>
        [option.title, option.minutes ? `${option.minutes} minutes` : '', Array.isArray(option.why) ? option.why[0] : option.why]
          .filter(Boolean).join('. ')).join('. ') + '. Which sounds good?'
        : 'I couldn’t match a published meal to that request. What dish or cooking time should I work with?', spoken);
      return true;
    }
    const review = pendingAskRef.current;
    const previousChloe = [...linesRef.current].reverse().find(line => line.role === 'chloe')?.text || '';
    const travel = drivingIntent(message);
    if (travel) {
      sessionRef.current = mergeChloeSession(sessionRef.current, { constraints: { driving: travel === 'driving' } });
    }
    const readback = groceryReadbackIntent(message);
    const pantryNo = /^(?:no[, ]+)?i (?:don['’]t|do not) have (?:any of )?(?:those|the|these) ingredients[.!]?$/i.test(message.trim()) ||
      (/^no[.!]?$/i.test(message.trim()) && /do you have.*(?:vegetables|broth|ingredients)\b/i.test(previousChloe));
    if (pantryNo) {
      push('user', message);
      const task = sessionRef.current.mealTask;
      if (task) {
        setPendingAsk(null);
        sessionRef.current = mergeChloeSession(sessionRef.current, { mealTask: { ...task, ingredientsMissing: true } });
      }
      replyWithRecipeFacts('Got it. I can build a grocery list from the recipe’s measured ingredients.', spoken);
      return true;
    }
    const extra = savedListRef.current && !review
      ? message.trim().match(/^add (?:some )?([\p{L}][\p{L} '-]{1,39})(?: to (?:my |the )?(?:grocery )?list)?[.!]?$/iu)?.[1]
      : undefined;
    if (extra && !retailerRequest(message) && !/\b(?:it|them|everything|missing|ingredients|cart|pantry|kroger|store|shopping|list)\b/i.test(extra)) {
      const id = savedListRef.current;
      const epoch = opening.current;
      push('user', message);
      try {
        const list = (await kitchen.groceryLists()).find(item => item.id === id);
        if (!list) throw new Error('I couldn’t find the saved grocery list.');
        if (list.items.some(item => item.name.toLowerCase() === extra.toLowerCase())) {
          if (epoch === opening.current) replyWithRecipeFacts(`${extra} is already on ${list.title}.`, spoken);
          return true;
        }
        await kitchen.saveGroceryList({ ...list, items: [...list.items, { id: `extra-${Date.now()}`, name: extra, amount: '', done: false }] });
        if (epoch === opening.current) replyWithRecipeFacts(`I added ${extra} to ${list.title}. You can choose the amount when you shop.`, spoken);
      } catch {
        if (epoch === opening.current) replyWithRecipeFacts('I couldn’t update the saved grocery list.', spoken);
      }
      return true;
    }

    if (readback && (review?.name === 'update_shopping_list' || savedListRef.current)) {
      const epoch = opening.current;
      const turn = voiceTurn.current;
      push('user', message);
      const saved = review?.name === 'update_shopping_list' ? undefined
        : (await kitchen.groceryLists().catch(() => [])).find(item => item.id === savedListRef.current);
      if (epoch !== opening.current || turn !== voiceTurn.current) return true;
      const items = saved?.items.map(item => [item.amount, item.name].filter(Boolean).join(' ')) || review?.missing;
      const preview = saved
        ? { title: saved.title, saved: true, missing: items }
        : review ? { ...review, missing: items } : null;
      const reading = !preview ? 'I couldn’t load that grocery list.'
        : readback === 'last-three' ? (items || []).slice(-3).join('. ') + '.'
        : groceryReadback(preview);
      if (spoken && realtime.current) {
        realtime.current.send({ type: 'response.create', response: { instructions: spokenInstructions('Read this Cuisine result aloud in full. Do not direct the cook to the screen: ' + JSON.stringify(reading)) } });
      } else push('chloe', reading);
      return true;
    }
    if (travel) {
      push('user', message);
      replyWithRecipeFacts(travel === 'driving'
        ? 'I can keep going by voice. We can review store products and checkout when you’re parked.'
        : 'We can pick up with your grocery list or continue cooking.', spoken);
      return true;
    }
    const lastChloe = [...linesRef.current].reverse().find((line) => line.role === 'chloe');
    const awaitingZip = sessionRef.current.constraints?.awaitingZip === true || askedForZip(lastChloe?.text);
    const awaitingRemember = sessionRef.current.constraints?.awaitingZipRemember === true;
    const remember = zipRememberIntent(message, { awaitingRemember });
    if (remember) {
      const epoch = opening.current;
      const turn = voiceTurn.current;
      push('user', message);
      if (remember.kind === 'forget') {
        await kitchen.clearGroceryZip().catch(() => undefined);
        preferredZipRef.current = '';
        sessionRef.current = mergeChloeSession(sessionRef.current, {
          location: '',
          constraints: { awaitingZip: false, awaitingZipRemember: false },
        });
        if (epoch === opening.current && turn === voiceTurn.current) {
          replyWithRecipeFacts('Okay — I cleared the saved ZIP on this device. Ask again when you want a price check and I will ask for a ZIP.', spoken);
        }
        return true;
      }
      const pendingZip = validZip(sessionRef.current.location) ? sessionRef.current.location : '';
      if (remember.kind === 'remember-yes' && pendingZip) {
        try {
          await kitchen.saveGroceryZip(pendingZip);
          preferredZipRef.current = pendingZip;
          sessionRef.current = mergeChloeSession(sessionRef.current, { constraints: { awaitingZipRemember: false } });
          if (epoch === opening.current && turn === voiceTurn.current) {
            replyWithRecipeFacts(`Saved. I’ll use ZIP ${pendingZip} for grocery prices on this device until you tell me to forget it.`, spoken);
          }
        } catch {
          if (epoch === opening.current && turn === voiceTurn.current) {
            replyWithRecipeFacts('I couldn’t save that ZIP on this device. You can still give it again next time.', spoken);
          }
        }
        return true;
      }
      sessionRef.current = mergeChloeSession(sessionRef.current, { constraints: { awaitingZipRemember: false } });
      if (epoch === opening.current && turn === voiceTurn.current) {
        replyWithRecipeFacts('Okay — I won’t keep that ZIP. I’ll ask again the next time you want grocery prices.', spoken);
      }
      return true;
    }

    const price = groceryPriceIntent(message, {
      awaitingZip,
      preferredZip: preferredZipRef.current,
      sessionZip: sessionRef.current.location,
    });
    if (price) {
      const epoch = opening.current;
      const turn = voiceTurn.current;
      push('user', message);
      if (price.kind === 'need-zip') {
        sessionRef.current = mergeChloeSession(sessionRef.current, { constraints: { awaitingZip: true, awaitingZipRemember: false } });
        replyWithRecipeFacts(groceryPriceSpeech({}), spoken);
        return true;
      }
      const offerRemember = price.zipSource === 'spoken' && !preferredZipRef.current;
      sessionRef.current = mergeChloeSession(sessionRef.current, {
        location: price.zip,
        constraints: { awaitingZip: false, awaitingZipRemember: offerRemember },
      });
      const preview = pendingAskRef.current;
      const listId = savedListRef.current;
      const list = !preview && listId
        ? (await kitchen.groceryLists().catch(() => [])).find(item => item.id === listId)
        : undefined;
      if (epoch !== opening.current || turn !== voiceTurn.current) return true;
      const items = groceryPriceItems(preview, list);
      const query = new URLSearchParams({ zip: price.zip, items: items.join(',') });
      const fallback = groceryPriceSpeech({
        zip: price.zip,
        coverage: {
          places: [],
          quotes: [],
          unavailable: [],
          notConnected: ['Kroger'],
          unsupported: ['Walmart', 'Publix', 'ALDI', 'Target', 'Costco'],
          checkedAt: new Date().toISOString(),
        },
        zipSource: price.zipSource,
        offerRemember,
      });
      const result = await requestJson<{
        speech?: string;
        places?: unknown[];
        quotes?: unknown[];
        unavailable?: string[];
        notConnected?: string[];
        unsupported?: string[];
        checkedAt?: string;
        connected?: { kroger?: boolean };
      }>(
        `${getApiUrl()}/api/shopping/prices?${query}`,
        {},
        'Could not check prices.',
        15000,
      ).catch(() => null);
      if (epoch !== opening.current || turn !== voiceTurn.current) return true;
      const speech = result
        ? groceryPriceSpeech({
          zip: price.zip,
          coverage: {
            places: Array.isArray(result.places) ? result.places as { label?: string; name?: string }[] : [],
            quotes: Array.isArray(result.quotes) ? result.quotes as { store?: string; item?: string; amount?: number; size?: string; kind?: string; checkedAt?: string }[] : [],
            unavailable: Array.isArray(result.unavailable) ? result.unavailable : [],
            notConnected: Array.isArray(result.notConnected) ? result.notConnected : [],
            unsupported: Array.isArray(result.unsupported) ? result.unsupported : [],
            checkedAt: typeof result.checkedAt === 'string' ? result.checkedAt : undefined,
            connected: result.connected,
          },
          zipSource: price.zipSource,
          offerRemember,
        })
        : fallback;
      replyWithRecipeFacts(speech, spoken);
      return true;
    }
    const orderIntent = groceryOrderIntent(message);
    if (orderIntent) {
      const epoch = opening.current;
      const turn = voiceTurn.current;
      push('user', message);
      const flags = await requestJson<{ stores?: { id: string; mode: string }[] }>(
        `${getApiUrl()}/api/shopping/handoff`,
        {},
        'Could not check store handoff.',
        8000,
      ).catch(() => null);
      if (epoch !== opening.current || turn !== voiceTurn.current) return true;
      const kroger = Boolean(flags?.stores?.some((store) => store.id === 'kroger' && store.mode === 'review-cart'));
      const instacart = Boolean(flags?.stores?.some((store) => store.id === 'instacart' && store.mode === 'shopping-list'));
      const listReady = Boolean(savedListRef.current || pendingAskRef.current?.name === 'update_shopping_list');
      replyWithRecipeFacts(groceryOrderSpeech({
        intent: orderIntent,
        kroger,
        instacart,
        listReady,
      }), spoken);
      if (listReady && savedListRef.current && (kroger || instacart || orderIntent.store)) {
        const store = orderIntent.store || (kroger ? 'kroger' : instacart ? 'instacart' : '');
        closeMode(`/cookbook/shopping?list=${encodeURIComponent(savedListRef.current)}${store ? `&store=${encodeURIComponent(store)}` : ''}`);
      }
      return true;
    }
    const retailer = retailerRequest(message);
    const pending = pendingAskRef.current;
    const prior = sessionRef.current.lastTurn;
    const activeServings = pending?.servings || sessionRef.current.activeServings || prior?.cook?.servings;
    const dishAnswer = lastChloe?.text.startsWith('Which recipe should I use for the grocery list?')
      ? chloeRecipeRequest(message) || resolveCookDish(message)?.name : '';
    const regularSoup = /\bwhich (?:recipe|version) should i use\b/i.test(previousChloe) && /^(?:regular |classic )?vegetable soup[.!]?$/i.test(message.trim())
      ? 'Vegetable soup' : '';
    const namedList = namedGroceryRequest(message) || (regularSoup ? { dish: regularSoup, servings: undefined } : null) || (dishAnswer ? { dish: dishAnswer, servings: undefined } : null);
    const meal = sessionRef.current.mealTask;
    const refersToGroceries = (pending?.name === 'update_shopping_list' || meal?.recipeId) && contextualGrocerySave(message);
    const action = namedList || refersToGroceries ? { kind: 'save' as const } : groceryFollowUp(message, activeServings);
    const namedIngredients = namedIngredientRequest(message);
    const namedRecipe = namedList || namedIngredients;
    const task = meal;
    const option = task && !namedRecipe ? selectMealOption(message, task) : null;
    const askingIngredients = Boolean(namedIngredients) || ingredientQuestion(message);
    if (!action && !askingIngredients && !retailer && !option) return false;
    if (confirmationBusy.current) return true;
    if (retailer && sessionRef.current.constraints?.driving) {
      push('user', message);
      replyWithRecipeFacts('We can review the store and checkout when you’re parked. Your Cuisine list stays here.', spoken);
      return true;
    }

    const openSavedList = (id: string) => {
      const store = retailer && retailer !== 'choose' ? `&store=${encodeURIComponent(retailer)}` : '';
      closeMode(`/cookbook/shopping?list=${encodeURIComponent(id)}${store}`);
    };
    if (retailer && savedListRef.current && !pending) {
      push('user', message);
      openSavedList(savedListRef.current);
      return true;
    }

    if (pending?.name === 'update_shopping_list' && !option && !namedRecipe && !mealTaskAllowsPreview(task, pending)) {
      setPendingAsk(null);
      push('user', message);
      replyWithRecipeFacts('That draft belongs to a different meal. Which recipe should I use?', spoken);
      return true;
    }
    if (!task && pending?.name === 'update_shopping_list' && !namedRecipe && action?.kind === 'save') {
      const priorSoup = [...linesRef.current].reverse().find(line => line.role === 'chloe' && /\b(?:vegetable|butternut squash) soup\b/i.test(line.text));
      if (soupContextConflict(priorSoup?.text, pending.title)) {
        push('user', message);
        setPendingAsk(null);
        replyWithRecipeFacts(`We discussed vegetable soup. The draft is for ${pending.title}. Which version should I use?`, spoken);
        return true;
      }
    }
    if (option || namedRecipe || askingIngredients || (!pending && (action?.kind === 'save' || retailer))) {
      const epoch = opening.current;
      const turn = voiceTurn.current;
      const activeId = namedRecipe ? undefined : option?.id ||
        (task ? task.recipeId : sessionRef.current.activeRecipeId || entry.current.recipeId || prior?.recipeId);
      // Recover a selection made before this client version without trusting the model's ingredient text.
      const fromHistory = !activeId && !namedRecipe && !task ? [...linesRef.current].reverse().slice(0, 12)
        .filter(line => line.role === 'user').map(line => rememberedDishId(line.text)).find(Boolean) : undefined;
      const id = activeId || fromHistory;
      push('user', message);
      if (!id && !namedRecipe) {
        replyWithRecipeFacts(task?.options?.length
          ? `Which recipe should I use for the grocery list? ${task.options.map((item: { title: string }) => item.title).join(', ')}.`
          : 'Which recipe should I use for the grocery list? You can say the dish name or open its recipe.', spoken);
        return true;
      }
      try {
        const { recipe } = namedRecipe ? await lookupChloeRecipe(namedRecipe.dish)
          : await chefApi.recipe(id!, task ? task.recipeId === id ? task.revision || undefined : undefined : id === sessionRef.current.activeRecipeId ? sessionRef.current.activeRecipeRevision || undefined
            : id === entry.current.recipeId ? entry.current.recipeRevision || undefined : undefined);
        if (epoch !== opening.current || turn !== voiceTurn.current) return true;
        if (recipe.quality?.status === 'blocked' || !recipe.ingredients.length) {
          replyWithRecipeFacts(`${recipe.title} needs recipe review before I can make a measured grocery list.`, spoken);
          return true;
        }
        const recentSoup = [...linesRef.current].reverse().find(line => line.role === 'chloe' && /\b(?:vegetable|butternut squash) soup\b/i.test(line.text));
        if (!task && !namedRecipe && soupContextConflict(recentSoup?.text, recipe.title)) {
          setPendingAsk(null);
          replyWithRecipeFacts(`We discussed vegetable soup. The open recipe is ${recipe.title}. Which version should I use?`, spoken);
          return true;
        }
        const servings = namedRecipe
          ? namedRecipe.servings || recipe.servings : task ? task.servings || recipe.servings : activeServings || entry.current.servings || recipe.servings;
        if ((namedRecipe || option) && (sessionRef.current.activeRecipeId !== recipe.id || sessionRef.current.activeServings !== servings)) {
          savedListRef.current = '';
          setSavedListId('');
        }
        sessionRef.current = mergeChloeSession(sessionRef.current, {
          mealTask: task ? { ...task, recipeId: recipe.id, revision: recipe.revision || '', servings, ingredientsMissing: task.ingredientsMissing && (!task.recipeId || task.recipeId === recipe.id) } : null,
          activeRecipeId: recipe.id, activeRecipeRevision: recipe.revision, activeServings: servings,
          lastTurn: { kind: 'recipe', dish: recipe.title, recipeId: recipe.id, recipeRevision: recipe.revision, servings },
        });
        if (option && !askingIngredients && !action && !retailer) {
          setPendingAsk(null);
          replyWithRecipeFacts(`${recipe.title} for ${servings || 'the listed yield'}. Want the ingredients?`, spoken);
          return true;
        }
        const inventory = task?.ingredientsMissing && (!task.recipeId || task.recipeId === recipe.id) ? [] : (await readConversationInventory()).rows;
        let preview: PendingAsk | undefined;
        await makeLiveHandlers({ groceryInventory: inventory, ask: value => { preview = value; } }).confirm('update_shopping_list', {
          recipe_id: recipe.id, recipe_revision: recipe.revision, servings,
        });
        if (epoch !== opening.current || turn !== voiceTurn.current) return true;
        setPendingAsk(preview || null);
        if (askingIngredients) {
          const scaled = servings ? recipeForServings(recipe, servings) : recipe;
          const ingredients = scaled.ingredients.map(item => {
            const amount = amountLabel(item.amount, item.unit, item.name);
            return [item.name, amount].filter(Boolean).join(' · ');
          });
          replyWithRecipeFacts(`${recipe.title}${servings ? ` for ${servings}` : ''}\n${ingredients.join('\n')}${preview ? '\nI can save the measured items you need to buy.' : ''}`, spoken);
        } else if (preview) {
          groceryApprovalLine.current = nextId.current - 1;
          const saved = await answerPendingAsk(true, spoken);
          if (saved && retailer && epoch === opening.current && savedListRef.current) openSavedList(savedListRef.current);
        } else {
          replyWithRecipeFacts('There are no measured shortages to add. Check any uncertain quantities in My Kitchen first.', spoken);
        }
      } catch (error) {
        if (epoch === opening.current && turn === voiceTurn.current) replyWithRecipeFacts(error instanceof Error ? error.message : 'I couldn’t prepare that recipe’s grocery list.', spoken);
      }
      return true;
    }

    if (retailer && pending?.name === 'update_shopping_list') {
      push('user', message);
      const epoch = opening.current;
      groceryApprovalLine.current = nextId.current - 1;
      const saved = await answerPendingAsk(true, spoken);
      if (saved && epoch === opening.current && savedListRef.current) openSavedList(savedListRef.current);
      return true;
    }
    if (!action) return false;
    if (!pending && action.kind === 'servings' && (sessionRef.current.activeRecipeId || prior?.cook?.dish)) {
      if (!/\b(?:actually|make|change|cook|for|servings)\b/i.test(message)) return false;
      const adjusted = prior?.cook?.dish ? advanceCookGuide(message, prior) : null;
      if (adjusted) sessionRef.current.lastTurn = adjusted.turn;
      sessionRef.current.activeServings = action.servings;
      if (task?.recipeId) sessionRef.current = mergeChloeSession(sessionRef.current, { mealTask: { ...task, servings: action.servings } });
      push('user', message);
      const reply = adjusted?.say || `I’ll plan for ${action.servings} servings and use that count when checking groceries.`;
      const connection = realtime.current;
      if (!connection) push('chloe', reply);
      else connection.send({
        type: 'response.create',
        response: { instructions: spokenInstructions('Acknowledge this confirmed serving change without advancing the cooking step: ' + JSON.stringify(reply)) },
      });
      return true;
    }
    if (pending?.name !== 'update_shopping_list') return false;
    push('user', message);
    if (action.kind === 'save') {
      groceryApprovalLine.current = nextId.current - 1;
      await answerPendingAsk(true, spoken);
      return true;
    }
    const epoch = opening.current;
    const turn = voiceTurn.current;
    const servings = action.kind === 'servings' ? action.servings : pending.servings;
    const excluded = action.kind === 'exclude'
      ? [...new Set([...(pending.excluded || []), foodKey(action.ingredient)])]
      : pending.excluded;
    setPendingAsk(null);
    confirmationBusy.current = true;
    try {
      let preview: PendingAsk | undefined;
      const inventory = task?.recipeId === pending.recipeId && task.ingredientsMissing ? [] : (await readConversationInventory()).rows;
      const ready = await makeLiveHandlers({ groceryExclusions: excluded, groceryInventory: inventory, ask: value => { preview = value; } }).confirm('update_shopping_list', {
        recipe_id: pending.recipeId, recipe_revision: pending.recipeRevision, servings,
      });
      if (epoch !== opening.current || turn !== voiceTurn.current) return true;
      if (task?.recipeId === pending.recipeId && action.kind === 'servings') sessionRef.current = mergeChloeSession(sessionRef.current, { mealTask: { ...task, servings } });
      if (servings) sessionRef.current.activeServings = servings;
      if (preview && ready) setPendingAsk(preview);
      const reply = preview && ready
        ? `${servings ? `For ${servings}, you` : 'You'} need ${preview.missing?.join(', ')}.${preview.unknown ? ' Some quantities still need a pantry check.' : ''} Want me to save the list?`
        : `There are no measured shortages in this preview. Check any uncertain pantry quantities before shopping.`;
      const connection = realtime.current;
      if (!connection) push('chloe', reply);
      if (connection) {
        connection.send({ type: 'conversation.item.create', item: { type: 'message', role: 'system', content: [{ type: 'input_text', text: `The cook changed the serving count. Report this measured grocery preview: ${reply}` }] } });
        connection.send({ type: 'response.create' });
      }
    } finally {
      confirmationBusy.current = false;
    }
    return true;
  };

  const confirmCookStep = (message: string, spoken: boolean) => {
    const { getCookView, markCookStep } = entry.current;
    const view = getCookView?.();
    if (!view || !markCookStep) return false;
    const confirmed = /^(?:mark (?:the |this )?step done|(?:i(?:'m|’m| am) )?done with (?:this|that|the) step)[.!]?$/i.test(message)
      || (/^(?:the )?onions? (?:is |are |have )?soft(?:ened)?[.!]?$/i.test(message) && /\bonions?\b/i.test(view.instruction))
      || (/^i (?:already )?mashed (?:it|the squash)[.!]?$/i.test(message) && /\bmash\b/i.test(view.instruction));
    if (!confirmed) return false;
    push('user', message);
    markCookStep();
    const text = view.step + 1 === view.total
      ? 'I marked the last step done. Is the cook finished?'
      : `I marked step ${view.step + 1} done. We’re on step ${view.step + 2}.`;
    if (spoken) sayKitchenResult(text);
    else push('chloe', text);
    return true;
  };

  const guideForReturn = (outcome: CookOutcome | null) => {
    const guide = entry.current.getCookView ? null : sessionRef.current.lastTurn?.cook;
    if (!guide?.dish || !guide.lastStepSay || ['start', 'ask_form'].includes(guide.step)) return null;
    const updatedAt = Number(guide.updatedAt) || Date.parse([...linesRef.current].reverse().find(line => line.role === 'user')?.at || '');
    if (outcome && outcome.title === guide.dish && (!Number.isFinite(updatedAt) || outcome.at >= updatedAt)) return null;
    return { ...guide, title: String(guide.dish), updatedAt };
  };

  const returnCook = async () => {
    const [saved, outcome] = await Promise.all([kitchen.cook(), kitchen.cookOutcome()]);
    const active = saved?.timersOnly || (entry.current.recipeId && saved?.recipeId !== entry.current.recipeId) ? null : saved;
    return { active, guide: guideForReturn(outcome), outcome };
  };

  const handleCookingMemory = async (message: string, spoken: boolean) => {
    const intent = cookingMemoryIntent(message);
    if (!intent) return false;
    const epoch = opening.current;
    const turn = voiceTurn.current;
    push('user', message);
    let reply: string;
    if (intent === 'current-step') {
      const current = await returnCook().catch(() => null);
      reply = current ? cookingStepReply(current.active, current.guide) : 'I couldn’t read your current cook just now.';
    } else {
      const outcomes = await kitchen.cookOutcomes().catch(() => null);
      reply = cookingHistoryReply(outcomes, intent);
    }
    if (epoch === opening.current && turn === voiceTurn.current) replyWithRecipeFacts(reply, spoken);
    return true;
  };

  const finishSavedCook = async (active: CookSession, status: CookOutcome['status']) => {
    // Check again before changing the stored cook. The cook may have changed while Chloe was open.
    const saved = await kitchen.cook();
    if (!saved || saved.timersOnly || saved.recipeId !== active.recipeId || saved.updatedAt !== active.updatedAt) {
      throw Error('The active cook changed.');
    }
    if (status === 'finished' && active.plan) {
      const plan = await kitchen.mealPlan() as Week | null;
      if (plan) {
        const current = { ...plan, start: plan.start || isoDay(startOf(plan)) };
        const completed = completedPlan(current, active.plan, active.recipeId);
        if (completed && completed !== current) await kitchen.saveMealPlan(completed);
      }
    }
    await kitchen.saveCookOutcome({ title: active.title, recipeId: active.recipeId, revision: active.revision, servings: active.servings, status, lastStep: active.step, at: Date.now() });
    const keep = (saved.timers || []).filter(timer => timer.recipeId && timer.recipeId !== active.recipeId);
    await kitchen.saveCook(keep[0]?.recipeId ? { recipeId: keep[0].recipeId, title: keep[0].recipeTitle || 'Recipe', step: 0, timers: keep, timersOnly: true } : null);
    if (status === 'finished') void chefMemory.recordCook(active.recipeId);
    void cookSync.drop(active.recipeId);
  };

  const handleCookReturn = async (message: string, spoken: boolean) => {
    const intent = cookReturnIntent(message);
    if (!intent) return false;
    if (settlingCook.current) return true;
    settlingCook.current = true;
    const epoch = opening.current;
    const reply = (text: string) => {
      if (epoch !== opening.current) return;
      if (spoken && !intent.next) sayKitchenResult(text);
      else push('chloe', text);
    };
    try {
      const { active, guide } = await returnCook();
      if (epoch !== opening.current) return true;
      const cook = active || guide;
      if (!cook) {
        if (intent.kind !== 'resume') {
          if (!intent.next) return false;
          await answer(intent.next);
          return true;
        }
        push('user', message);
        reply('Hey, I’m here. What are you in the mood for?');
        return true;
      }
      push('user', message);
      if (intent.kind === 'resume') {
        const view = entry.current.getCookView?.();
        if (view?.instruction) reply(`We’re on step ${view.step + 1} of ${view.title}. ${view.instruction}`);
        else if (active) {
          reply(`I have ${active.title} at step ${active.step + 1}. Want to pick up there?`);
          setWelcome({ line: '', actions: [{ label: 'Resume cooking', run: () => closeMode(cookHref(active.recipeId, active.plan, active.servings, active.revision)) }] });
        } else if (guide?.squashWasSoft && guide.instructedStep === 'mash') {
          reply('I’m here. The squash was soft when we left off. Did you get a chance to mash it?');
        } else {
          reply(`We were working on ${guide?.title}. The last instruction was: ${guide?.lastStepSay} How far did you get?`);
        }
        return true;
      }
      if (active && entry.current.finishCook) {
        if (!await entry.current.finishCook(intent.kind)) throw Error('Could not save completion.');
        entry.current = { ...entry.current, recipeId: undefined, recipeRevision: undefined, getStep: undefined, cooking: undefined, getCookView: undefined, finishCook: undefined, markCookStep: undefined };
      } else if (active) {
        await finishSavedCook(active, intent.kind);
        entry.current = { ...entry.current, recipeId: undefined, recipeRevision: undefined, getStep: undefined, cooking: undefined, getCookView: undefined, finishCook: undefined, markCookStep: undefined };
      } else {
        await kitchen.saveCookOutcome({ title: cook.title, status: intent.kind, confirmedStep: guide?.confirmedStep, instructedStep: guide?.instructedStep, at: Date.now() });
      }
      if (epoch !== opening.current) return true;
      sessionRef.current = mergeChloeSession(sessionRef.current, { lastTurn: null, activeRecipeId: '', activeRecipeRevision: '', activeStep: null, activeServings: null });
      reply(intent.kind === 'finished'
        ? `I marked ${cook.title} as finished.${intent.next ? '' : ' How did it turn out?'}`
        : `I marked ${cook.title} as ended early. Want help picking something else?`);
      if (intent.next) {
        if (!await handleInventoryTurn(intent.next, spoken)) await answer(intent.next);
      }
      return true;
    } catch {
      reply('I couldn’t update that cook. Open it to check its status or try again.');
      return true;
    } finally {
      settlingCook.current = false;
    }
  };

  const loadWelcome = async (epoch: number, checkKitchen: ReturnType<typeof readConversationInventory>) => {
    const version = welcomeVersion.current;
    const [{ active, guide, outcome }, week, inventory] = await Promise.all([
      returnCook().catch(() => ({ active: null, guide: null, outcome: null })),
      kitchen.mealPlan().catch(() => null) as Promise<Week | null>,
      checkKitchen,
    ]);
    if (epoch !== opening.current || welcomeVersion.current !== version) return;
    const meal = sessionRef.current.mealTask;
    if (meal?.delegated) {
      showMealActions(meal.recipeId, meal.options?.[0]?.title || '');
      return;
    }
    const tonight = week && pendingPlanMeals({ ...week, start: week.start || isoDay(startOf(week)) }, isoDay(new Date())).find(entry => (!entry.meal || entry.meal === 'dinner') && !entry.kind);
    const openingLine = chloeOpening({ active, guide, outcome, dinner: tonight, returning: linesRef.current.length > 0, stocked: inventory.status === 'stocked' });
    const send = (text: string) => () => { void answer(text); };
    const actions: { label: string; run: () => void }[] = [];
    if (openingLine.kind === 'resume' || openingLine.kind === 'check') {
      actions.push({ label: 'Resume cooking', run: active
        ? () => closeMode(cookHref(active.recipeId, active.plan, active.servings, active.revision)) : send('I’m back') });
      if (openingLine.kind === 'check') actions.push({ label: 'Mark finished', run: send('I finished') }, { label: 'Dismiss', run: () => setWelcome(null) });
      else actions.push({ label: 'Start something else', run: send('What can I cook with what I have?') });
    } else if (openingLine.kind === 'dinner' && tonight && week) {
      const start = week.start || isoDay(startOf(week));
      actions.push({ label: 'Start cooking', run: () => closeMode(cookHref(tonight.id, { start, day: tonight.day, meal: 'dinner' }, tonight.cookFor)) },
        { label: 'Change dinner', run: () => closeMode('/home/meal-plan') });
    } else if (openingLine.kind === 'review' && outcome) {
      const review = (text?: string) => {
        setWelcome(null);
        void kitchen.saveCookOutcome({ ...outcome, reviewed: true }).catch(() => undefined);
        if (text) void answer(text);
      };
      actions.push({ label: 'It went well', run: () => review('It went well.') },
        { label: 'Help me adjust it', run: () => review(`Help me adjust ${outcome.title}.`) },
        { label: 'Skip', run: () => review() });
    } else if (openingLine.kind === 'new') {
      actions.push({ label: 'Find me a meal', run: send('Pick dinner for me') },
        { label: 'Tell me what you have', run: () => {
          inventoryThread.current.awaitingItems = true;
          inventoryThread.current.enteringItems = true;
          setWelcome(null);
          composerRef.current?.focus();
        } }, { label: 'Scan my fridge', run: () => { void openFridgeScan(); } });
    } else {
      actions.push({ label: 'Pick dinner', run: send('Pick dinner for me') },
        { label: 'Use My Kitchen', run: send('What can I cook with what I have?') });
    }
    const line = openingLine.kind === 'hello'
      ? welcomeKitchenLine(inventory.status, openingLine.line)
      : openingLine.line;
    setWelcome({ line, actions });
  };

  const openMode = async (request: AssistantRequest = {}) => {
    if (request.resume) request = { ...entry.current, text: undefined, listen: request.listen, returnTo: returnRef.current || undefined };
    const epoch = ++opening.current;
    resumeOnForeground.current = false;
    const household = request.listen === false ? undefined : kitchen.life().catch(() => null);
    await restored.current;
    if (epoch !== opening.current) return;
    const recipeChanged = Boolean(request.recipeId && (
      sessionRef.current.activeRecipeId !== request.recipeId ||
      (request.recipeRevision && sessionRef.current.activeRecipeRevision !== request.recipeRevision) ||
      (request.servings && sessionRef.current.activeServings !== request.servings)
    ));
    if (recipeChanged && request.recipeId) setPendingAsk(null);
    if (recipeChanged || (realtimeAbort.current && !realtime.current) || request.listen === false) stopRealtime();
    entry.current = request;
    if (request.recipeId) {
      sessionRef.current.activeRecipeId = request.recipeId;
      sessionRef.current.activeRecipeRevision = request.recipeRevision || (recipeChanged ? '' : sessionRef.current.activeRecipeRevision);
      sessionRef.current.activeServings = request.servings || (recipeChanged ? null : sessionRef.current.activeServings);
      sessionRef.current.activeStep = request.getStep?.() ?? (recipeChanged ? null : sessionRef.current.activeStep);
    }
    setMessageDraft(null);
    reconnectAttempted.current = false;
    returnRef.current = request.returnTo || { pathname };
    sessionRef.current = mergeChloeSession(sessionRef.current, { returnTo: returnRef.current });
    setMenuOpen(false);
    setWelcome(null);
    setMicHelp(false);
    setOpen(true);
    setPhase('idle');
    keepListening.current = request.listen !== false;
    if (!reduce) {
      fade.setValue(0);
      Animated.timing(fade, { toValue: 1, duration: 360, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    } else {
      fade.setValue(1);
    }
    const checkKitchen = readConversationInventory();
    const initial = request.text?.trim();
    if (initial) {
      if (!realtime.current) keepListening.current = false;
      await checkKitchen;
      if (epoch !== opening.current) return;
      await answer(initial);
      return;
    }
    if (!request.getCookView) void loadWelcome(epoch, checkKitchen);
    if (request.listen !== false) await startRealtime(household);
  };

  const closeMode = (destination?: string) => {
    setPantryDraft(null);
    setFridgeScan(null);
    resumeOnForeground.current = false;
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

  const startRealtimeRef = useRef(startRealtime);
  startRealtimeRef.current = startRealtime;
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && resumeOnForeground.current) {
        resumeOnForeground.current = false;
        reconnectAttempted.current = false;
        keepListening.current = true;
        void startRealtimeRef.current();
        return;
      }
      if (state !== 'background' || pickingPhoto.current || !realtimeAbort.current) return;
      resumeOnForeground.current = keepListening.current;
      opening.current += 1;
      stopRealtime();
      keepListening.current = false;
      setPhase('paused');
      setNote(resumeOnForeground.current ? 'Voice will resume when you return to Cuisine.' : 'Microphone paused.');
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => () => {
    opening.current += 1;
    keepListening.current = false;
    realtimeAbort.current?.abort();
    realtime.current?.close();
  }, []);

  const offerCameraCheck = (message: string, spoken: boolean) => {
    const recent = linesRef.current.slice(-4).map(line => line.text).join(' ');
    const subject = chloePhotoSubject(message, recent);
    if (!subject) return false;
    setPhotoDraft('');
    setPhotoRequest(subject);
    push('user', message);
    replyWithRecipeFacts(`You can show me ${subject}. Tap Take photo, then review it before sending. I can describe visible cues, but a photo can’t confirm temperature or safety.`, spoken);
    return true;
  };

  async function chooseCookingPhoto(camera: boolean) {
    if (!photoAdult || pickingPhoto.current || photoSending) return;
    const epoch = opening.current;
    const connection = realtime.current;
    pickingPhoto.current = true;
    if (keepListening.current) connection?.mute(true);
    try {
      const picked = await pickPhoto(4 * 1024 * 1024, { camera });
      if (epoch !== opening.current || !picked) return;
      if ('error' in picked) setNote(picked.error);
      else setPhotoDraft(picked.image);
    } finally {
      pickingPhoto.current = false;
      if (epoch === opening.current && keepListening.current && realtime.current === connection) connection?.mute(false);
    }
  }

  async function sendCookingPhoto() {
    if (!photoAdult || !photoDraft || pickingPhoto.current || photoSending) return;
    const epoch = opening.current;
    const connection = realtime.current;
    const subject = photoRequest;
    const { recipeId, recipeRevision, servings, getStep, cooking } = entry.current;
    const cookingContext = JSON.stringify({
      recipeId, recipeRevision, servings, step: getStep?.(),
      currentStep: cooking?.run('get_current_step', {}),
      recent: linesRef.current.slice(-4).map(({ role, text }) => ({ role, text: text.slice(0, 250) })),
    });
    const ask = [subject ? `Please check this visible detail: ${subject}.` : '', draft.trim()].filter(Boolean).join(' ') || 'Help me check this cooking step.';
    pickingPhoto.current = true;
    setPhotoSending(true);
    if (keepListening.current) connection?.mute(true);
    try {
      setNote('Looking at your photo…');
      const look = await requestJson<{ observation?: string; reply?: string }>(
        `${getApiUrl()}/api/chloe/look`,
        { method: 'POST', body: JSON.stringify({ image: photoDraft, ask, cookingContext, adultConfirmed: true, consent: true }) },
        'Chloe could not read that photo.',
        45000,
      );
      if (epoch !== opening.current) return;
      const reply = look.reply || look.observation || 'I couldn’t see that clearly. Tell me what you’re seeing and we’ll go from there.';
      closePhoto();
      setNote('');
      push('user', subject ? `Shared a photo of ${subject}` : 'Shared a cooking photo');
      push('chloe', reply);
      if (connection && realtime.current === connection) {
        voiceTurn.current += 1;
        reconnectAttempted.current = false;
        connection.send({ type: 'response.cancel' });
        connection.send({ type: 'output_audio_buffer.clear' });
        connection.send({
          type: 'conversation.item.create',
          item: { type: 'message', role: 'system', content: [{
            type: 'input_text',
            text: `Chloe showed the cook this bounded photo observation: ${JSON.stringify(reply.slice(0, 1500))}. Carry the visible context forward. Do not turn it into a temperature, readiness, or safety judgment.`,
          }] },
        });
      }
    } catch {
      if (epoch === opening.current) setNote('I couldn’t read that photo. Tell me what you see and I’ll help from there.');
    } finally {
      pickingPhoto.current = false;
      setPhotoSending(false);
      if (epoch === opening.current && keepListening.current && realtime.current === connection) connection?.mute(false);
    }
  }

  if (!open) return null;

  const micLive = realtimeOn && phase !== 'paused';
  const statusLabel = voiceEngine === 'connecting'
    ? note || 'Connecting live voice…'
    : phase === 'speaking' ? 'Speaking' : phase === 'thinking' ? 'Thinking…' : micLive ? 'Listening' : 'Microphone muted';
  const history = lines.slice(-TRANSCRIPT_LIMIT);
  const cookView = entry.current.getCookView?.();

  const resetThread = () => {
    inventoryThread.current = { removed: new Set(), confirmed: [], fridgeEmpty: false, awaitingItems: false, active: false, suggested: null as { id: string; servings?: number } | null, enteringItems: false, checkIngredient: '', recentlySuggested: [] as string[], saveStatement: '' };
    setInventoryActions(false);
    setMenuOpen(false);
    setWelcome(null);
    setPendingAsk(null);
    setPantryDraft(null);
    useFirstPick.current = null;
    groceryApprovalLine.current = 0;
    savedListRef.current = '';
    setSavedListId('');
    opening.current += 1;
    setBusy(false);
    linesRef.current = [];
    setLines([]);
    setInterim('');
    setNote('');
    setDraft('');
    setWeekDraft(null);
    setWeekSaved(false);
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
      speechDeadline.current.cancel();
      playbackDeadline.current.cancel();
      wave.setValue(0.2);
      voiceTurn.current += 1;
      setInterim('');
      connection.send({ type: 'response.cancel' });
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
      setPhase('offline');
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

  const shareTranscript = async () => {
    setMenuOpen(false);
    const transcript = history.map(({ role, text, at }) => {
      const time = at ? `${new Date(at).toLocaleString()} · ` : '';
      return `${time}${role === 'user' ? 'You' : 'Chloe'}: ${text}`;
    }).join('\n');
    try {
      if (Platform.OS === 'web' && navigator.clipboard) {
        await navigator.clipboard.writeText(transcript);
        setNote('Transcript copied.');
      } else if (Platform.OS === 'web' && navigator.share) {
        await navigator.share({ title: 'Chloe conversation', text: transcript });
      } else if (Platform.OS !== 'web') {
        await Share.share({ title: 'Chloe conversation', message: transcript });
      } else {
        setNote('Select the conversation text to copy it.');
      }
    } catch { setNote('Couldn’t share the transcript.'); }
  };

  const openFridgeScan = async () => {
    const epoch = opening.current;
    const items = await kitchen.pantry().catch(() => null);
    if (epoch !== opening.current) return;
    if (!items) {
      push('chloe', 'I couldn’t open the fridge scan just now.');
      return;
    }
    if (realtimeAbort.current && !realtime.current) stopRealtime();
    else setMicrophoneMuted(true);
    setWelcome(null);
    setFridgeScan(items);
  };

  const sendDraft = () => {
    if (busy || !draft.trim()) return;
    setDraft('');
    void answer(draft);
  };

  return (
    <Animated.View
      accessibilityViewIsModal
      style={[styles.root, { opacity: fade, paddingTop: insets.top + 10, paddingBottom: Math.max(insets.bottom, 12) }]}
    >
      <View style={styles.shell}>
        <View style={styles.topRow}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back to Cuisine" onPress={() => closeMode()} style={styles.topBtn}>
            <Text style={styles.topBtnText}>Back</Text>
          </Pressable>
          <Text accessibilityRole="header" style={styles.brand}>{CHEF_NAME}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Conversation options" accessibilityState={{ expanded: menuOpen }} onPress={() => setMenuOpen(value => !value)} style={styles.menuButton}>
            <Icon name="more" size={24} color={IVORY} />
          </Pressable>
        </View>
        {menuOpen ? (
          <View style={styles.menu}>
            <Pressable accessibilityRole="button" style={styles.menuItem} onPress={resetThread}><Text style={styles.secondaryText}>New conversation</Text></Pressable>
            {history.length ? <Pressable accessibilityRole="button" style={styles.menuItem} onPress={() => void shareTranscript()}>
              <Text style={styles.secondaryText}>{Platform.OS === 'web' ? 'Copy transcript' : 'Share transcript'}</Text>
            </Pressable> : null}
          </View>
        ) : null}
        {cookView ? (
          <View style={styles.cookCard} accessibilityLabel="Current cooking step">
            <Text accessibilityRole="header" style={styles.cookTitle}>{cookView.title}</Text>
            <Text style={styles.speaker}>Step {cookView.step + 1} of {cookView.total}</Text>
            <ScrollView style={styles.cookInstructions} nestedScrollEnabled>
              <Text style={styles.cookInstructionText}>{cookView.instruction}</Text>
            </ScrollView>
            {cookView.timers.length ? <ScrollView style={styles.cookTimers} nestedScrollEnabled>
              {cookView.timers.map(timer => <Text key={timer.id} style={styles.timer}>
                {timer.label} · {timer.seconds ? `${Math.floor(timer.seconds / 60)}:${String(timer.seconds % 60).padStart(2, '0')}${timer.running ? '' : ' paused'}` : 'Finished'}
              </Text>)}
            </ScrollView> : null}
          </View>
        ) : null}
        {voiceEngine !== 'off' ? (
          <View style={styles.voiceBar} accessibilityLiveRegion="polite">
            {micLive ? <View style={styles.wave} importantForAccessibility="no-hide-descendants">
              {WAVE_HEIGHTS.slice(0, 7).map((height, index) => (
                <Animated.View key={index} style={[styles.waveBar, { height: height * 20, transform: [{ scaleY: reduce ? 1 : wave }] }]} />
              ))}
            </View> : null}
            <Text style={[styles.status, { flex: 1 }]}>{statusLabel}</Text>
            {realtimeOn ? <Pressable accessibilityRole="button" style={styles.helpButton} onPress={() => {
              keepListening.current = false;
              stopRealtime();
              setPhase('idle');
            }}><Text style={styles.note}>End voice</Text></Pressable> : null}
          </View>
        ) : null}

      <ScrollView
        ref={transcriptRef}
        style={styles.transcript}
        onContentSizeChange={() => transcriptRef.current?.scrollToEnd({ animated: false })}
        contentContainerStyle={styles.transcriptInner}
        accessibilityLabel="Conversation"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.transcriptSpacer} />
        {history.map(line => (
          <View key={line.id} style={[styles.message, line.role === 'user' && styles.userMessage]}>
            <Text style={styles.speaker}>{line.role === 'user' ? 'You' : 'Chloe'}</Text>
            <Text selectable style={styles.lineText}>{line.text}</Text>
          </View>
        ))}
        {busy ? <Text style={styles.status} accessibilityLiveRegion="polite">Thinking…</Text> : null}
        {interim ? <Text style={styles.interim}>{interim}</Text> : null}
        {note && voiceEngine !== 'connecting' ? <Text style={styles.note}>{note}</Text> : null}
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
            {weekDraft.changes.add.map((item, index) => <Text key={`add-${index}`} style={styles.note}>Buy {item.name} · {item.amount}</Text>)}
            {weekDraft.changes.remove.map((item, index) => <Text key={`remove-${index}`} style={styles.note}>Remove from plan list · {item.name}</Text>)}
            {weekDraft.changes.adjust.map((item, index) => <Text key={`adjust-${index}`} style={styles.note}>{item.name} · {item.before} → {item.amount}</Text>)}
            <Text style={styles.cameraNote}>{weekDraft.saveRecipes ? 'Adds recipes to Cookbook and updates the shopping list.' : 'Updates the shopping list from the meals and pantry.'}</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable accessibilityRole="button" onPress={() => void saveWeekDraft()} style={styles.captureBtn}>
                <Text style={styles.captureText}>Apply plan</Text>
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
        {savedListId ? (
          <Pressable accessibilityRole="button" onPress={() => closeMode(`/cookbook/shopping?list=${encodeURIComponent(savedListId)}`)} style={styles.secondaryBtn}>
            <Text style={styles.secondaryText}>Open saved list and choose a store</Text>
          </Pressable>
        ) : null}
        {pantryDraft ? (
          <View accessibilityLiveRegion="polite" style={{ gap: 8 }}>
            <Text style={styles.note}>{pantryDraft.action.summary}</Text>
            <Pressable accessibilityRole="button" onPress={() => void savePantryDraft()} style={styles.secondaryBtn}>
              <Text style={styles.secondaryText}>Confirm pantry update</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => setPantryDraft(null)} style={styles.secondaryBtn}>
              <Text style={styles.secondaryText}>Cancel pantry update</Text>
            </Pressable>
          </View>
        ) : null}
        {pendingAsk ? (
          <View style={{ flexDirection: 'row', gap: 10, justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap' }}>
            <Text style={styles.note}>{pendingAsk.name === 'save_recipe' ? `Save ${pendingAsk.title}?` : `Add missing ingredients for ${pendingAsk.title}?`}</Text>
            {pendingAsk.pantryEmpty ? <Text style={styles.note}>Your saved pantry is empty. These are the recipe amounts.</Text> : null}
            {pendingAsk.missing?.length ? <Text style={styles.note}>{pendingAsk.missing.join(' · ')}</Text> : null}
            {pendingAsk.unknown ? <Text style={styles.note}>Check {pendingAsk.unknown} uncertain item{pendingAsk.unknown === 1 ? '' : 's'} separately.</Text> : null}
            {pendingAsk.name === 'update_shopping_list' && keepListening.current ? <Text style={styles.note}>Say “Read the list,” “Yes, save it,” or “No.”</Text> : null}
            <Pressable accessibilityRole="button" accessibilityLabel="Yes, confirm" onPress={() => void answerPendingAsk(true)} style={styles.topBtn}><Text style={styles.note}>Yes</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="No, cancel" onPress={() => void answerPendingAsk(false)} style={styles.topBtn}><Text style={styles.note}>No</Text></Pressable>
          </View>
        ) : null}
      </ScrollView>

      {photoRequest ? (
        <View style={styles.cameraPanel} accessibilityLiveRegion="polite">
          <Text style={styles.cameraNote}>Show Chloe {photoRequest}. Use one photo taken from a safe distance. A photo can’t confirm temperature or safety.</Text>
          {!photoAdult ? <Text style={styles.cameraNote}>Photo checks are for adults 18 and older. If you’re younger, ask an adult to help in person.</Text> : null}
          {photoDraft && photoAdult ? <Image source={{ uri: photoDraft }} resizeMode="contain" accessibilityLabel="Photo preview" style={{ width: '100%', height: 120 }} /> : null}
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {!photoAdult ? <Pressable accessibilityRole="button" onPress={() => setPhotoAdult(true)} style={styles.captureBtn}>
              <Text style={styles.captureText}>I’m 18 or older</Text>
            </Pressable> : photoDraft ? <>
              <Pressable accessibilityRole="button" disabled={photoSending} onPress={() => void sendCookingPhoto()} style={styles.captureBtn}>
                <Text style={styles.captureText}>{photoSending ? 'Checking photo…' : 'Send photo to Chloe'}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={photoSending} onPress={() => setPhotoDraft('')} style={styles.secondaryBtn}>
                <Text style={styles.secondaryText}>Choose another</Text>
              </Pressable>
            </> : <>
              <Pressable accessibilityRole="button" onPress={() => void chooseCookingPhoto(true)} style={styles.captureBtn}>
                <Text style={styles.captureText}>Take photo</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => void chooseCookingPhoto(false)} style={styles.secondaryBtn}>
                <Text style={styles.secondaryText}>Choose photo</Text>
              </Pressable>
            </>}
            <Pressable accessibilityRole="button" disabled={photoSending} onPress={closePhoto} style={styles.secondaryBtn}>
              <Text style={styles.secondaryText}>Skip</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {inventoryActions ? (
        <View style={styles.inventoryActions}>
          <Pressable accessibilityRole="button" style={styles.helpButton} onPress={() => { inventoryThread.current.enteringItems = true; composerRef.current?.focus(); }}><Text style={styles.note}>Tell Chloe</Text></Pressable>
          <Pressable accessibilityRole="button" style={styles.helpButton} onPress={() => { void openFridgeScan(); }}><Text style={styles.note}>Scan fridge</Text></Pressable>
          <Pressable accessibilityRole="button" style={styles.helpButton} onPress={() => closeMode('/profile/pantry?returnToChloe=1')}><Text style={styles.note}>Open My Kitchen</Text></Pressable>
        </View>
      ) : null}
      <AddGroceries fridgeScan open={fridgeScan !== null} existing={fridgeScan || []} onClose={() => setFridgeScan(null)} onSave={async (items, notes, key) => {
        try {
          const saved = await kitchen.commitPantry(items, 'Reviewed fridge scan', key);
          if (saved) {
            const before = new Map(fridgeScan?.map(item => [item.id, JSON.stringify(item)]));
            const reviewed = items.filter(item => item.location === 'fridge' && before.get(item.id) !== JSON.stringify(item));
            for (const item of reviewed) {
              for (const removed of inventoryThread.current.removed) {
                if (sameFood(removed, item.name)) inventoryThread.current.removed.delete(removed);
              }
            }
            if (inventoryThread.current.fridgeEmpty) inventoryThread.current.confirmed.push(...reviewed);
          }
          setFridgeScan(null);
          setInventoryActions(false);
          push('chloe', saved ? notes[0] || 'I saved your reviewed groceries to My Kitchen.' : 'Those groceries are already in My Kitchen.');
        } catch { push('chloe', 'I couldn’t save the reviewed groceries. You can try again.'); }
      }} />
      {welcome ? <View style={styles.permissionNotice}>
        {welcome.line ? <Text style={styles.lineText}>{welcome.line}</Text> : null}
        <View style={styles.inventoryActions}>
          {welcome.actions.map(action => <Pressable key={action.label} accessibilityRole="button" onPress={action.run} style={styles.helpButton}>
            <Text style={styles.note}>{action.label}</Text>
          </Pressable>)}
        </View>
      </View> : null}
      {micBlocked && voiceEngine === 'off' ? (
        <View style={styles.permissionNotice} accessibilityLiveRegion="polite">
          <View style={styles.permissionRow}>
            <Text style={styles.secondaryText}>Microphone access is blocked. You can still type.</Text>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: micHelp }} style={styles.helpButton} onPress={() => setMicHelp(value => !value)}>
              <Text style={styles.note}>Microphone help</Text>
            </Pressable>
          </View>
          {micHelp ? <Text style={styles.cameraNote}>
            {Platform.OS === 'web'
              ? 'Open this site’s permissions in your browser and allow Microphone. If it’s still blocked, allow microphone access for your browser in device settings. Then tap the mic below.'
              : 'In device settings, open Cuisine and allow Microphone. Then come back and tap the mic below.'}
          </Text> : null}
        </View>
      ) : null}
      {cookView ? <Pressable accessibilityRole="button" style={styles.cookNext} onPress={() => {
        if (cookView.step + 1 >= cookView.total) void answer('I finished');
        else void answer('Mark this step done');
      }}>
        <Text style={styles.cookNextText}>{cookView.step + 1 >= cookView.total ? 'Finish cook' : 'Next step'}</Text>
        <Icon name="chev" size={16} color="#302218" />
      </Pressable> : null}
      <View style={styles.typeRow}>
        <Pressable accessibilityRole="button" accessibilityLabel="Show Chloe a cooking photo" onPress={() => setPhotoRequest('what you’re working on')} style={styles.composerIcon}>
          <Icon name="camera" size={20} color={IVORY} />
        </Pressable>
        <TextInput
          ref={composerRef}
          accessibilityLabel="Type to Chloe"
          value={draft}
          onChangeText={setDraft}
          placeholder="Message Chloe"
          placeholderTextColor={MUTED}
          style={styles.input}
          returnKeyType="send"
          onSubmitEditing={sendDraft}
        />
        {draft.trim() ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Send" disabled={busy} onPress={sendDraft} style={[styles.send, busy && { opacity: 0.5 }]}>
            <Icon name="arrowUp" size={20} color={NIGHT} />
          </Pressable>
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel={voiceEngine === 'connecting' ? 'Cancel connection' : playbackBlocked.current ? 'Enable Chloe audio' : micLive ? 'Mute microphone' : realtimeOn ? 'Unmute microphone' : micBlocked ? 'Retry microphone' : phase === 'offline' ? 'Reconnect Chloe' : 'Talk with Chloe'} onPress={onMicPress} style={styles.composerIcon}>
            <Icon name={voiceEngine === 'connecting' ? 'close' : 'mic'} size={20} color={GOLD} />
          </Pressable>
        )}
      </View>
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
  shell: { flex: 1, width: '100%', maxWidth: 700, alignSelf: 'center' },
  menuButton: { minWidth: 64, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' },
  menu: { alignSelf: 'flex-end', backgroundColor: '#22211E', borderRadius: 12, paddingHorizontal: 14 },
  menuItem: { minHeight: 44, justifyContent: 'center' },
  cookCard: { backgroundColor: '#24211B', gap: 6, padding: 14, marginTop: 10, borderRadius: 14 },
  cookTitle: { color: IVORY, fontFamily: 'Figtree_700Bold', fontSize: 18 },
  cookInstructions: { maxHeight: 144 },
  cookInstructionText: { fontFamily: 'Figtree_600SemiBold', fontSize: 20, lineHeight: 28, color: IVORY },
  cookNext: { minHeight: 44, paddingHorizontal: 16, borderRadius: 14, marginVertical: 6, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#FFF1D8' },
  cookNextText: { color: '#302218', fontFamily: 'Figtree_700Bold', fontSize: 15 },
  cookTimers: { maxHeight: 46 },
  timer: { color: GOLD, fontFamily: 'Figtree_600SemiBold', lineHeight: 22 },
  voiceBar: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40, marginTop: 6 },
  wave: { flexDirection: 'row', gap: 3, alignItems: 'center', height: 23 },
  waveBar: { width: 3, borderRadius: 2, backgroundColor: GOLD },
  inventoryActions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16 },
  permissionNotice: { paddingHorizontal: 12, paddingVertical: 4, backgroundColor: '#25211A', borderRadius: 12, marginBottom: 8 },
  permissionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 12 },
  helpButton: { minHeight: 44, justifyContent: 'center' },
  composerIcon: { width: 44, height: 48, alignItems: 'center', justifyContent: 'center' },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  topBtn: { minHeight: 44, justifyContent: 'center', minWidth: 64 },
  topBtnText: { color: MUTED, fontFamily: 'Figtree_600SemiBold', fontSize: 15 },
  brand: {
    color: IVORY,
    fontFamily: 'Figtree_700Bold',
    fontSize: 22,
    letterSpacing: -0.4,
  },
  status: { color: MUTED, fontFamily: 'Figtree_500Medium', fontSize: 14 },
  transcript: { flex: 1, marginTop: 12 },
  transcriptInner: { flexGrow: 1, gap: 12, paddingVertical: 12 },
  transcriptSpacer: { flexGrow: 1 },
  message: { alignSelf: 'flex-start', maxWidth: '94%', gap: 4, paddingHorizontal: 12, paddingVertical: 9 },
  userMessage: { alignSelf: 'flex-end', backgroundColor: '#252420', borderRadius: 14 },
  speaker: { color: MUTED, fontFamily: 'Figtree_600SemiBold', fontSize: 12 },
  lineText: { color: IVORY, fontFamily: 'Figtree_400Regular', fontSize: 16, lineHeight: 23 },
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
  send: { width: 44, height: 44, borderRadius: 14, backgroundColor: GOLD, alignItems: 'center', justifyContent: 'center' },
});
