import { IntelligenceSphere } from '@/features/assistant/IntelligenceSphere';
import { LiveCameraPreview } from '@/features/cook/LiveCameraPreview';
import { Photo } from '@/kit/Photo';
import { scheduleConfirmedLeftovers } from '@/lib/weekVoice';
import { familyRecipeCapture } from '../../../shared/family-recipe-capture.js';
import { recipeDrafts, saveRecipeDraft } from '@/lib/recipeDrafts';
import { studioYou } from '@/lib/studio';
import { everydayReply } from '../../../shared/chloe-everyday.js';
import { requestKrogerReview } from '@/lib/krogerHandoff';
import { pantryMealProgress, pantryProgressIntent } from '../../../shared/chloe-pantry-progress.js';
import { reviewedDraftCommand, asksForActionHistory, asksForChloeActions, chloeActions, dictatedGroceryItems, groceryDictationPrompt, restoreDictatedList } from '../../../shared/chloe-actions';
import { kitchenReadSpeech } from '../../../shared/kitchen-read.js';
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
import { declaredMeal, chloeRecipeRequest, contextualGrocerySave, drivingIntent, groceryReadback, groceryReadbackIntent, soupContextConflict, ingredientQuestion, namedGroceryRequest, namedIngredientRequest, retailerRequest, selectedDishName } from '../../../shared/chloe-grocery-intent';
import { askedForZip, groceryPriceIntent, groceryPriceIngredient, groceryPriceItems, groceryPriceSpeech, validZip, zipRememberIntent } from '../../../shared/grocery-prices';
import { composeGrocerySpeech } from '../../../shared/grocery-compare';
import { groceryOrderIntent, groceryOrderSpeech, krogerMatchedItemSpeech, shouldOpenKrogerReview } from '../../../shared/grocery-order';
import { amountLabel } from '../../../shared/quantity-display';
import { convertForDisplay } from '../../../shared/units';
import { useUnitSystem } from '@/lib/units';
import { diningIntent } from '../../../shared/dining-intent';
import { applyStatement, parseQuickAdd, parseStatement } from '@/lib/pantry';
import { createLiveReplyQueue } from '../../../shared/live-reply-queue';
import { conversationInventory, inventoryCorrections, restoreInventoryCorrections, pantryMealBrief, inventoryIntent, inventoryStatus, clarifiedStockItem, stockQuestion, stockAnswer, stockHistoryQuestion, stockHistoryAnswer, pantryContext, savedInventoryReply, spokenPantryStatement } from '../../../shared/chloe-inventory';
import { completedPlan, cookHref, pendingPlanMeals } from '../../../shared/cook-flow';
import { chloeOpening, cookReturnIntent, cookingHistoryReply, cookingMemoryIntent, cookingStepReply, suggestionPreference } from '../../../shared/chloe-return';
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
  Linking,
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
import { kitchen, type CookOutcome, type CookSession, type PantryItem, type SavedGroceryList } from '@/lib/kitchen';
import { getApiUrl } from '@/utils/api';
import { writtenRecipeFor } from '@/lib/catalog';
import { chefApi, type Recipe } from '@/lib/chefApi';
import { createVoiceTransport } from '@/lib/voiceTransport';
import type { VoiceTransport } from '@/lib/voiceTypes';
import { carryOut, makeLiveHandlers, readPantryExpiries, type PendingAsk } from '@/features/voice/liveToolBridge';
import { completedVoiceCalls, runLiveTool, toolReplyEvents } from '../../../shared/live-tools';
import { clarifyingQuestion, emptyChloeSession, mergeChloeSession, shouldOfferAllergyAsk } from '../../../shared/chloe-session.js';
import { wantsStudioRecording } from '../../../shared/studio-facts';
import { foodSafetyReply, resumeAfterDisconnect, returnFromAside, steakSaltMeasure, toolFailureReply, topicAside } from '../../../shared/chloe-production.js';
import { GREETING, CHEF_NAME, categoryIdeasLine, chefLine, clarifyHearOrEatLine, isCasualHello, isEmergencyTalk, isFakeHearDish, isMicCheck, isSeriousTalk, isSocialConversation, mealIdeasLine, micCheckLine, seriousLine, splitMicCheckRequest } from '../../../shared/chef-voice.js';
import { advanceCookGuide, confirmedGuideUpdate, restoreCookGuide } from '../../../shared/cook-guide.js';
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
import { confirmsSingleInstruction } from '../../../shared/chloe-cook-progress.js';
import { admitChloeAudio, isLikelyTtsEcho, isChloeBackchannel, canDispatchRecipeLookup, chloePantryStatement, groceryFollowUp, isUseFirstAsk } from '../../../shared/chloe-voice-gate.js';
import { needsTrustedStage1Lookup, pendingConfirmIntent } from '../../../shared/chloe-voice-stage1.js';

type VoicePhase = 'idle' | 'listening' | 'thinking' | 'speaking' | 'paused' | 'camera' | 'offline';
type Line = { id: number; role: 'user' | 'chloe'; text: string; at?: string };
const THREAD_KEY = 'cuisine.chloe.mode.thread.v1';
const HISTORY_LIMIT = 40;
/** Drops during one cook. A heard turn resets the count. */
const VOICE_RECONNECTS = 8;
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
  const threadKey = accountId ? `${THREAD_KEY}.${accountId}` : THREAD_KEY;
  const sessionKey = accountId ? `${SESSION_KEY}.${accountId}` : SESSION_KEY;
  const suggestionKey = sessionKey + '.welcomeSuggestions';
  useExpiryAlerts(accountId, suggestionKey);
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const [unitSystem] = useUnitSystem();
  const [shoppingLink, setShoppingLink] = useState('');
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<VoicePhase>('idle');
  const [lines, setLines] = useState<Line[]>([]);
  const [draft, setDraft] = useState('');
  const [interim, setInterim] = useState('');
  const [actionsOpen, setActionsOpen] = useState(false);
  type ActionReceipt = { description: string; at?: string; listId?: string };
  const [activity, setActivity] = useState<ActionReceipt[]>([]);
  const activityRef = useRef<ActionReceipt[]>([]);
  const recordAction = (description: string, listId?: string) => {
    activityRef.current = [{ description, at: new Date().toISOString(), listId }, ...activityRef.current].slice(0, 10);
    setActivity(activityRef.current);
  };
  const [menuOpen, setMenuOpen] = useState(false);
  const [welcome, setWelcome] = useState<{ line: string; recipe?: { image?: string; minutes?: number; detail?: string; reply?: string }; actions: { label: string; run: () => void }[] } | null>(null);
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
  const reconnects = useRef(0);
  const voiceSeenAt = useRef(Date.now());
  const playbackBlocked = useRef(false);
  const opening = useRef(0);
  const restored = useRef<Promise<void> | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [weekDraft, setWeekDraft] = useState<WeekDraft | null>(null);
  const weekDraftRef = useRef(weekDraft);
  weekDraftRef.current = weekDraft;
  const [weekSaved, setWeekSaved] = useState(false);
  const savingWeek = useRef(false);
  type MessageDraft = { lookup: string; id: string; to: string; body: string; requestId?: string };
  const [messageDraft, renderMessageDraft] = useState<MessageDraft | null>(null);
  const messageDraftRef = useRef<MessageDraft | null>(null);
  const setMessageDraft = (value: MessageDraft | null) => {
    messageDraftRef.current = value;
    renderMessageDraft(value);
  };
  const sendingMessage = useRef(false);
  const [savedListId, setSavedListId] = useState('');
  const [priceDetails, setPriceDetails] = useState<{
    zip: string;
    quotes: { store?: string; url?: string; flyer?: boolean; item?: string; product?: string; size?: string; amount?: number; regular?: number; advertisedPromo?: number; purchase?: { packages: number; total: number; unitCost: number; unit: string; surplus?: { amount: number; unit: string } | null } }[];
    places?: { id: string; name: string; label?: string }[];
    baskets: { complete: boolean; store: string; subtotal: number; missing: string[] }[];
  } | null>(null);
  const [savedReceipt, setSavedReceipt] = useState<SavedGroceryList | null>(null);
  useEffect(() => {
    let active = true;
    if (savedListId) void kitchen.groceryLists().then(lists => {
      if (active) setSavedReceipt(lists.find(list => list.id === savedListId) || null);
    }).catch(() => undefined);
    else setSavedReceipt(null);
    return () => { active = false; };
  }, [savedListId, accountId]);
  const savedListRef = useRef('');
  const confirmationBusy = useRef(false);
  const retailerAfterReview = useRef<{ draft: object; store: string } | null>(null);
  const savingDictation = useRef(false);
  const dictatedDraftRef = useRef<SavedGroceryList | null>(null);
  const [dictatedDraft, showDictatedDraft] = useState<SavedGroceryList | null>(null);
  const setDictatedDraft = (value: SavedGroceryList | null) => {
    dictatedDraftRef.current = value;
    showDictatedDraft(value);
  };
  const awaitingGroceries = useRef(false);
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
  const [cameraChoices, setCameraChoices] = useState(false);
  const [scanFridgeOnly, setScanFridgeOnly] = useState(true);
  const [liveCookingCamera, setLiveCookingCamera] = useState(false);
  const [photoRequest, setPhotoRequest] = useState<string | null>(null);
  const [photoAdult, setPhotoAdult] = useState(false);
  const [photoDraft, setPhotoDraft] = useState('');
  const [photoSending, setPhotoSending] = useState(false);
  const closePhoto = () => { setPhotoRequest(null); setPhotoDraft(''); setLiveCookingCamera(false); };
  const pickingPhoto = useRef(false);
  const sessionRef = useRef(emptyChloeSession());
  /** Device ZIP only after the cook said yes to remember. Empty means ask again. */
  const preferredZipRef = useRef('');
  const nearbyZipPending = useRef(false);
  const returnRef = useRef<AssistantRequest['returnTo'] | null>(null);
  const nextId = useRef(1);
  const keepListening = useRef(true);
  // Voice callbacks outlive the render that created them, so they read the conversation from a ref.
  const linesRef = useRef<Line[]>([]);
  const greetingFallback = useRef<ReturnType<typeof setTimeout> | null>(null);
  const greetingFallbackTurn = useRef(-1);
  const actionMotion = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!actionsOpen || reduce) {
      actionMotion.setValue(actionsOpen ? 1 : 0);
      return;
    }
    const animation = Animated.timing(actionMotion, { toValue: 1, duration: 190, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [actionsOpen, reduce, actionMotion]);
  const welcomeMotion = useRef(new Animated.Value(1)).current;
  const choosingWelcome = useRef(false);
  const chooseWelcome = (run: () => void) => {
    if (choosingWelcome.current) return;
    choosingWelcome.current = true;
    const finish = () => {
      setWelcome(null);
      welcomeMotion.setValue(1);
      choosingWelcome.current = false;
      run();
    };
    if (reduce) finish();
    else Animated.timing(welcomeMotion, { toValue: 0, duration: 140, useNativeDriver: true }).start(({ finished }) => {
      if (finished) finish();
      else choosingWelcome.current = false;
    });
  };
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
        if (rows[1]?.[1]) {
          const session = JSON.parse(rows[1][1]);
          sessionRef.current = mergeChloeSession(emptyChloeSession(), session);
          setDictatedDraft(restoreDictatedList(session.dictatedDraft));
          activityRef.current = Array.isArray(session.activity) ? session.activity.slice(0, 10).flatMap((line: string | ActionReceipt) => {
            if (typeof line === 'string') return [{description:line}];
            return line && typeof line.description === 'string' ? [line] : [];
          }) : [];
          setActivity(activityRef.current);
        }
      } catch { /* fresh */ }
      setPendingAsk(sessionRef.current.pendingGrocery as PendingAsk | null);
      savedListRef.current = sessionRef.current.savedListId;
      setSavedListId(savedListRef.current);
      sessionRef.current.lastTurn = restoreCookGuide(sessionRef.current.lastTurn, linesRef.current);
      Object.assign(inventoryThread.current, restoreInventoryCorrections(sessionRef.current.constraints));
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
      [sessionKey, JSON.stringify({ ...sessionRef.current, pendingGrocery: pendingAskRef.current, dictatedDraft: dictatedDraftRef.current, activity: activityRef.current, savedListId: savedListRef.current })],
    ]).catch(() => undefined);
  }, [lines, open, pendingAsk, dictatedDraft, savedListId, activity, hydrated]);

  useEffect(() => {
    if (!open || !realtimeOn || phase !== 'speaking' || reduce) return;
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
    const openCook = entry.current.getCookView?.();
    return {
      task: JSON.stringify({
        goal: sessionRef.current.goal,
        constraints: sessionRef.current.constraints,
        minutes: sessionRef.current.timeMinutes,
        mealTask: sessionRef.current.mealTask,
        selectedRecipeId: entry.current.recipeId || sessionRef.current.activeRecipeId,
        selectedServings: sessionRef.current.activeServings || entry.current.servings,
        confirmedStep: entry.current.getStep?.() ?? sessionRef.current.activeStep,
        openDish: openCook?.title || '',
        openStep: openCook ? openCook.step + 1 : undefined,
        openInstruction: openCook?.instruction || '',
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

  const saveWeekDraft = async (spoken = false) => {
    const weekDraft = weekDraftRef.current;
    if (!weekDraft || savingWeek.current) return;
    const epoch = opening.current;
    savingWeek.current = true;
    try {
      const result = await saveVoiceWeek(weekDraft);
      if (epoch !== opening.current) return;
      // Only show a shopping-list success after the write result confirms it.
      setWeekSaved(true);
      recordAction('Applied the meal plan. ' + (result.grocery ? 'Updated the shopping list.' : 'The shopping list update failed.'));
      if (result.grocery) sessionRef.current = mergeChloeSession(sessionRef.current, { constraints: { approvedWeekGroceries: true } });
      if (spoken) replyWithRecipeFacts(result.grocery
        ? 'I applied the plan and updated the shopping list. Say “add these to my Kroger cart” when you want Review cart — you still approve products, then place the order at Kroger.'
        : 'I applied the plan, but the shopping list could not be updated.', true);
      setNote(result.grocery
        ? `Your meals are on the calendar. Shopping list updated.${weekDraft.saveRecipes ? (result.saved ? ' Recipes saved to Cookbook.' : ' Cookbook saves did not finish.') : ''}`
        : `Your meals are on the calendar. Shopping list could not update.${weekDraft.saveRecipes ? (result.saved ? ' Recipes saved to Cookbook.' : ' Cookbook saves did not finish.') : ''}`);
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

  const sendMessage = async (spoken = false) => {
    const draft = messageDraftRef.current;
    if (!draft || sendingMessage.current) return;
    sendingMessage.current = true;
    const epoch = opening.current;
    setMessageDraft(null);
    try {
      const result = await requestJson<{ sent?: boolean; reply?: string }>(
        `${getApiUrl()}/api/chloe/message`,
        { method: 'POST', body: JSON.stringify({ name: draft.lookup, body: draft.body, confirm: true, expectedRecipientId: draft.id, requestId: draft.requestId }) },
        'Could not confirm delivery.',
      );
      if (epoch !== opening.current) return;
      if (result.sent) recordAction(`Sent a Cuisine message to ${draft.to}.`);
      const line = result.sent
        ? `Sent to ${draft.to} in Cuisine.`
        : result.reply || 'Cuisine could not confirm delivery. I will not say it was sent.';
      if (!result.sent) setMessageDraft(draft);
      replyWithRecipeFacts(line, spoken);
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

  const weatherTurnId = useRef(0);
  const openRequestedStore = (draft: object, id: string) => {
    const next = retailerAfterReview.current;
    if (next?.draft !== draft || !id) return;
    retailerAfterReview.current = null;
    closeMode('/cookbook/shopping?list=' + encodeURIComponent(id) + '&store=' + encodeURIComponent(next.store));
  };
  const saveDictation = async (list: SavedGroceryList, spoken: boolean) => {
    if (savingDictation.current) return;
    const epoch = opening.current;
    savingDictation.current = true;
    try {
      await kitchen.saveGroceryList(list);
      if (epoch !== opening.current) return;
      savedListRef.current = list.id;
      setSavedListId(list.id);
      setSavedReceipt(list);
      recordAction(`Saved ${list.title} with ${list.items.length} grocery items.`, list.id);
      setDictatedDraft(null);
      replyWithRecipeFacts('I saved ' + list.title + ' in Grocery Lists. You can read it back or choose a store.', spoken);
      openRequestedStore(list, list.id);
    } catch {
      if (epoch === opening.current) replyWithRecipeFacts('I couldn’t confirm the save. Your draft is here. Say “Yes, save it” to retry.', spoken);
    } finally { savingDictation.current = false; }
  };
  const availableActions = () => chloeActions({
    groceryDraft: Boolean(dictatedDraftRef.current || pendingAskRef.current?.name === 'update_shopping_list'),
    recipe: Boolean(entry.current.recipeId || sessionRef.current.activeRecipeId),
    savedList: Boolean(savedListRef.current),
    otherDraft: Boolean(pendingAskRef.current || sessionRef.current.pendingMessage),
    message: Boolean(messageDraftRef.current), week: Boolean(weekDraftRef.current), pantry: Boolean(pantryDraftRef.current),
  });
  const diningRequest = diningIntent;
  const productionTurn = async (message: string, spoken: boolean) => {
    const weatherId = ++weatherTurnId.current;
    const epoch = opening.current;
    const dining = diningIntent(message);
    if (dining) {
      push('user', message);
      if (sessionRef.current.constraints?.driving) { replyWithRecipeFacts('I can help you explore restaurants when you are parked.', spoken); return true; }
      closeMode('/home/dining?q='+encodeURIComponent(dining.query)+'&area='+encodeURIComponent(dining.area)+'&mode='+encodeURIComponent(dining.mode));
      return true;
    }
    if (asksForActionHistory(message)) {
      setMenuOpen(false);
      push('user', message);
      setActionsOpen(true);
      replyWithRecipeFacts(activityRef.current.length ? activityRef.current.slice(0, 3).map(receipt => receipt.description).join(' ') : 'There are no confirmed actions recorded in this conversation yet.', spoken);
      return true;
    }
    if (asksForChloeActions(message)) {
      push('user', message);
      setMenuOpen(false);
      setActionsOpen(true);
      const options = availableActions();
      replyWithRecipeFacts(options.length ? 'You can ask me to ' + options.slice(0, 3).map(action => action.label.toLowerCase()).join(', or ') + '.' : 'Your draft is ready for review below.', spoken);
      return true;
    }
    setActionsOpen(false);
    if (/^help me make a grocery list[.!]?$/i.test(message)) {
      push('user', message);
      awaitingGroceries.current = true;
      replyWithRecipeFacts(groceryDictationPrompt, spoken);
      return true;
    }
    const competingDraft = messageDraftRef.current || pendingAskRef.current || pantryDraftRef.current || weekDraftRef.current || sessionRef.current.pendingMessage;
    const command = reviewedDraftCommand(message);
    if (command) {
      push('user', message);
      const msg = messageDraftRef.current;
      if (command === 'send-message' && msg) await sendMessage(spoken);
      else if (command === 'read-message' && msg) replyWithRecipeFacts('To ' + msg.to + ': ' + msg.body, spoken);
      else if (command === 'cancel-message' && msg) { setMessageDraft(null); replyWithRecipeFacts('Message draft discarded.', spoken); }
      else if (command === 'cancel-plan' && weekDraftRef.current) { setWeekDraft(null); replyWithRecipeFacts('Plan draft discarded.', spoken); }
      else if (command === 'cancel-pantry' && pantryDraftRef.current) { setPantryDraft(null); replyWithRecipeFacts('Pantry draft discarded.', spoken); }
      else replyWithRecipeFacts('There is no matching draft to act on.', spoken);
      return true;
    }
    const existingDraft = competingDraft ? null : dictatedDraftRef.current;
    if (competingDraft && dictatedDraftRef.current) setDictatedDraft(null);
    const choice = existingDraft ? pendingConfirmIntent(message) || (/^(?:please )?save (?:it|the list)[.!]?$/i.test(message.trim()) ? 'yes' : '') : '';
    if (existingDraft && (choice || /^(?:confirm|cancel)[.!]?$/i.test(message.trim()) || groceryReadbackIntent(message))) {
      push('user', message);
      if (choice === 'no' || /^cancel[.!]?$/i.test(message.trim())) {
        if (!savingDictation.current) setDictatedDraft(null);
        replyWithRecipeFacts(savingDictation.current ? 'The save is already in progress.' : 'I discarded the grocery draft.', spoken);
      } else if (groceryReadbackIntent(message)) {
        replyWithRecipeFacts(existingDraft.items.map(item => [item.amount, item.name].filter(Boolean).join(' ')).join(', ') + '. Say “Yes, save it” to keep this list.', spoken);
      } else await saveDictation(existingDraft, spoken);
      return true;
    }
    const answering = awaitingGroceries.current;
    awaitingGroceries.current = false;
    const items = dictatedGroceryItems(message, answering);
    if (items) {
      if (savingDictation.current) return true;
      push('user', message);
      if (existingDraft || competingDraft) {
        replyWithRecipeFacts('There is a draft waiting for your decision. Save or cancel it first.', spoken);
        return true;
      }
      const now = new Date();
      const list = { id: 'chloe-list-' + now.getTime() + '-' + Math.random().toString(36).slice(2, 8),
        title: 'Groceries: ' + items.slice(0, 3).map(item => item.name).join(', ').slice(0, 150),
        savedAt: now.toISOString(), items };
      setDictatedDraft(list);
      if (answering) replyWithRecipeFacts('I have ' + items.map(item => [item.amount, item.name].filter(Boolean).join(' ')).join(', ') + '. Save this list?', spoken);
      else await saveDictation(list, spoken);
      return true;
    }
    const direct = everydayReply(message);
    if (direct) {
      push('user', message);
      replyWithRecipeFacts(direct, spoken);
      return true;
    }
    if (wantsStudioRecording(message)) {
      push('user', message);
      if (sessionRef.current.constraints?.driving) {
        replyWithRecipeFacts('I can open the recorder when you’re parked.', spoken);
        return true;
      }
      const recipeId = entry.current.recipeId || sessionRef.current.activeRecipeId;
      push('chloe', 'Opening the Studio recorder. Choose Start recording when you’re ready.');
      closeMode('/studio/create?mode=record' + (recipeId ? '&recipe=' + encodeURIComponent(recipeId) : ''));
      return true;
    }
    const historyQuery = stockHistoryQuestion(message);
    if (historyQuery) {
      const turn = voiceTurn.current;
      push('user', message);
      const inventory = await readConversationInventory();
      const log = inventory.saved ? await kitchen.pantryLog().catch(() => null) : null;
      if (epoch === opening.current && turn === voiceTurn.current) replyWithRecipeFacts(stockHistoryAnswer(historyQuery, log, inventory.saved), spoken);
      return true;
    }
    const previousLine = linesRef.current.at(-1);
    const namedFood = clarifiedStockItem(message, previousLine?.role === 'chloe' ? previousLine.text : '');
    const stockQuery = stockQuestion(message) || namedFood;
    if (stockQuery) {
      const turn = voiceTurn.current;
      const lastCheck = sessionRef.current.constraints?.stockCheck;
      const priorFood = previousLine?.role === 'chloe' && previousLine.text === lastCheck?.reply ? lastCheck.food : '';
      const food = stockQuery === 'reference' ? priorFood : stockQuery;
      push('user', message);
      if (!food) {
        replyWithRecipeFacts('Which ingredient should I check?', spoken);
        return true;
      }
      const inventory = await readConversationInventory();
      if (epoch !== opening.current || turn !== voiceTurn.current) return true;
      const reply = stockAnswer(food, inventory.rows, inventory.status);
      sessionRef.current = mergeChloeSession(sessionRef.current, { constraints: { stockCheck: { food, reply } } });
      replyWithRecipeFacts(reply, spoken);
      return true;
    }
    if (pantryDraftRef.current && !pendingAskRef.current && !weekDraftRef.current && !sessionRef.current.pendingMessage &&
      /^(?:(?:yes|yeah|yep)[, ]+)?(?:save (?:it|that)|confirm (?:the |my )?pantry update)[.!]?$/i.test(message.trim())) {
      push('user', message);
      await savePantryDraft();
      return true;
    }
    const session = {
      ...sessionRef.current,
      goal: sessionRef.current.goal || (inventoryThread.current.active || pantryDraftRef.current || /\bpantry\b/i.test(message) ? 'pantry' : ''),
    };
    const previous = [...linesRef.current].reverse().find(line => line.role === 'chloe')?.text || '';
    const aside = topicAside(message, {
      ...session, activeRecipeId: entry.current.getCookView?.()?.title || session.activeRecipeId,
    }, previous);
    const back = !aside && returnFromAside(message, session);
    if (back) {
      push('user', message);
      sessionRef.current = mergeChloeSession(sessionRef.current, { returnTo: '' });
      const cook = entry.current.getCookView?.();
      replyWithRecipeFacts(back.kind === 'meal' && cook?.instruction ? `Back to ${cook.title}, step ${cook.step + 1}. ${cook.instruction}` : back.say, spoken);
      return true;
    }
    if (aside) {
      push('user', message);
      if (aside.returnTo) sessionRef.current = mergeChloeSession(sessionRef.current, { returnTo: aside.returnTo });
      if (aside.unsupportedPeriod) {
        replyWithRecipeFacts('I can check this hour or tomorrow during the day. Ask for one of those forecasts with a US ZIP code.', spoken);
        return true;
      }
      if (!aside.zip) {
        replyWithRecipeFacts(aside.say, spoken);
        return true;
      }
      const result = await requestJson<{say: string}>(`${getApiUrl()}/api/chloe/weather?zip=${aside.zip}&day=${aside.tomorrow ? 'tomorrow' : 'today'}`, {}, 'Weather lookup unavailable.', 10500).catch(() => null);
      if (epoch === opening.current && weatherId === weatherTurnId.current) replyWithRecipeFacts(result?.say || 'I couldn’t get a current forecast for that ZIP.', spoken);
      return true;
    }
    return false;
  };

  const repeatActiveStep = (message: string, spoken: boolean) => {
    const view = entry.current.getCookView?.();
    const text = message.trim().replace(/^(?:hey[, ]+)?chloe[, ]+/i, '');
    if (!view?.instruction || !/^(?:(?:can|could|would) you )?(?:repeat(?: (?:that|(?:the |this |current )?step|the current step))?|say that again|what(?: is|'s) (?:the |this )?(?:current )?step)(?: please)?[.!?]*$/i.test(text)) return false;
    push('user', message);
    replyWithRecipeFacts(view.instruction, spoken);
    return true;
  };

  const greetingReply = () => {
    const cook = entry.current.getCookView?.();
    if (cook?.instruction) return `Hey! We’re on step ${cook.step + 1} of ${cook.title}. ${cook.instruction}`;
    const prior = sessionRef.current.lastTurn;
    if (!entry.current.recipeId && prior?.cook?.dish && prior.cook.lastStepSay) {
      if (prior.cook.paused) return `I’m here. We paused while making ${prior.cook.dish}. Ready to pick up there?`;
      const continuation = advanceCookGuide('hey', prior);
      if (continuation?.say) return continuation.say;
    }
    const session = {
      ...sessionRef.current,
      returnTo: sessionRef.current.returnTo || (inventoryThread.current.active || pantryDraftRef.current ? 'pantry' : null),
    };
    const line = resumeAfterDisconnect(session, Date.now() - voiceSeenAt.current);
    return line.resume ? line.say : 'Hey, I’m here.';
  };

  const handleSuggestionPreference = async (message: string, spoken: boolean) => {
    const preference = suggestionPreference(message);
    if (!preference) return false;
    const epoch = opening.current;
    push('user', message);
    try {
      await AsyncStorage.setItem(suggestionKey, preference);
      if (epoch === opening.current) replyWithRecipeFacts(preference === 'quiet'
        ? 'I’ll pause welcome suggestions and pantry date alerts. You can still ask for ideas.'
        : 'Welcome suggestions and pantry date alerts are enabled.', spoken);
    } catch {
      if (epoch === opening.current) replyWithRecipeFacts('I couldn’t save that preference on this device.', spoken);
    }
    return true;
  };

  const handleConfirmedGuideUpdate = (content: string, spoken: boolean) => {
    if (entry.current.recipeId) return false;
    const update = confirmedGuideUpdate(content, sessionRef.current.lastTurn);
    if (!update) return false;
    sessionRef.current.lastTurn = update.turn;
    push('user', content);
    replyWithRecipeFacts(update.say, spoken);
    return true;
  };

  const [familyDraftKey, setFamilyDraftKey] = useState('');
  const captureFamilyRecipe = async (message: string, spoken: boolean) => {
    const recipe = familyRecipeCapture(message);
    if (!recipe) return false;
    push('user', message);
    if (!recipe.title) {
      replyWithRecipeFacts('Say “Save my family recipe,” then give me the recipe name, say “colon,” or type a colon, and tell me how you make it. I’ll keep your wording in a private draft.', spoken);
      return true;
    }
    try {
      const owner = await studioYou();
      const key = `family-${Date.now()}`;
      await saveRecipeDraft({ key, ownerId: owner.id, updatedAt: new Date().toISOString(), recipe: { ...recipe, privacy: 'private' } });
      setFamilyDraftKey(key);
      replyWithRecipeFacts(`I saved ${recipe.title} as a private draft with your original notes. Open it to fill in the ingredient amounts and steps before sharing.`, spoken);
    } catch {
      replyWithRecipeFacts('I couldn’t save the family recipe draft. Your notes are still in this conversation.', spoken);
    }
    return true;
  };

  const handleAdaptation = async (message: string, spoken: boolean) => {
    const save = message.match(/^(?:save|remember) (?:this|my) (?:adaptation|cooking notes)(?:[,: ]+(.+))?$/i);
    const recall = /^(?:open|read|show me|recall) (?:my |the )?(?:last |latest )?(?:adaptation|cooking notes)[.!?]*$/i.test(message);
    if (!save && !recall) return false;
    push('user', message);
    try {
      const owner = await studioYou();
      if (recall) {
        const draft = (await recipeDrafts(owner.id)).find(item => item.key.startsWith('adaptation-'));
        if (draft) setFamilyDraftKey(draft.key);
        replyWithRecipeFacts(draft ? `${draft.recipe.title}. ${draft.recipe.description || ''}` : 'I don’t have a saved cooking adaptation yet.', spoken);
        return true;
      }
      const notes = save?.[1]?.trim();
      const cook = await kitchen.cook();
      const recent = cook && !cook.timersOnly ? cook : await kitchen.cookOutcome();
      if (!notes || !recent?.title) {
        replyWithRecipeFacts('Tell me what you changed during or after a cook, and I’ll save those notes with the dish.', spoken);
        return true;
      }
      const key = `adaptation-${Date.now()}`;
      await saveRecipeDraft({
        key, ownerId: owner.id, updatedAt: new Date().toISOString(),
        recipe: { title: `${recent.title} · My adaptation`, description: notes, servings: recent.servings, privacy: 'private' },
      });
      setFamilyDraftKey(key);
      replyWithRecipeFacts(`I saved your notes for ${recent.title} as a private draft you can edit.`, spoken);
    } catch {
      replyWithRecipeFacts('I couldn’t open or save your cooking notes. Your message is still here.', spoken);
    }
    return true;
  };

  const pendingLeftovers = useRef<{ meal: 'breakfast' | 'lunch' | 'dinner'; title: string } | null>(null);
  const handleLeftovers = async (message: string, spoken: boolean) => {
    const match = message.match(/^(?:plan|schedule|add) (\d{1,2}|one|two|three|four) portions? of (?:the )?(?:refrigerated|frozen) (.+?)(?: leftovers)? for tomorrow(?:'s|’s)? (breakfast|lunch|dinner)[.!?]*$/i);
    const short = message.match(/^(?:(?:plan|schedule|add|save|put) (?:the )?)?leftovers? for tomorrow(?:'s|’s)? (breakfast|lunch|dinner)[.!?]*$/i);
    const follow = message.match(/^(\d{1,2}|one|two|three|four)(?: portions?)?[, ]+(?:in the (?:fridge|freezer)|refrigerated|frozen)[.!?]*$/i);
    const pending = pendingLeftovers.current;
    if (!match && !short && !(pending && follow)) return false;
    push('user', message);
    if (short) {
      const recent = await kitchen.cookOutcome().catch(() => null);
      if (!recent?.title || recent.status !== 'finished') {
        replyWithRecipeFacts('Which dish did you save? Tell me the dish, portions, and whether you refrigerated or froze it.', spoken);
        return true;
      }
      pendingLeftovers.current = { title: recent.title, meal: short[1].toLowerCase() as 'breakfast' | 'lunch' | 'dinner' };
      replyWithRecipeFacts(`How many portions of ${recent.title} did you refrigerate or freeze?`, spoken);
      return true;
    }
    const count = (match?.[1] || follow?.[1] || '').toLowerCase();
    const servings = ['one', 'two', 'three', 'four'].indexOf(count) + 1 || Number(count);
    const meal = match ? match[3].toLowerCase() as 'breakfast' | 'lunch' | 'dinner' : pending!.meal;
    const title = match?.[2] || pending!.title;
    if (servings < 1 || servings > 24) {
      replyWithRecipeFacts('How many portions did you set aside? I can plan between one and twenty-four.', spoken);
      return true;
    }
    try {
      await scheduleConfirmedLeftovers(title, servings, meal);
      pendingLeftovers.current = null;
      replyWithRecipeFacts(`I added ${servings} leftover ${servings === 1 ? 'portion' : 'portions'} of ${title} to tomorrow’s ${meal}. Your grocery list stays the same.`, spoken);
    } catch (error) {
      replyWithRecipeFacts(error instanceof Error ? error.message : 'I couldn’t save the leftovers in Plan Week.', spoken);
    }
    return true;
  };

  const answer = async (asked: string) => {
    const spoken = false;
    const content = asked.trim();
    if (!content) return;
    welcomeVersion.current += 1;
    setWelcome(null);
    if (await handleLeftovers(content, false) || await handleAdaptation(content, false) || await captureFamilyRecipe(content, false) || await handleSuggestionPreference(content, false) || await productionTurn(content, false) || offerCameraCheck(content, false)) return;
    if (repeatActiveStep(content, false)) return;
    const typedConfirm = pendingAskRef.current ? pendingConfirmIntent(content) : '';
    if (typedConfirm) {
      push('user', content);
      await answerPendingAsk(typedConfirm === 'yes', false);
      return;
    }
    if (await handleCookingMemory(content, false) || await handleCookReturn(content, false) || confirmCookStep(content, false) || handleConfirmedGuideUpdate(content, false)) return;
    const micCheck = splitMicCheckRequest(content);
    if (micCheck && !micCheck.rest) {
      push('user', content);
      push('chloe', micBlockedRef.current ? BLOCKED_MIC_REPLY : 'I got your text.');
      return;
    }
    if (await handleMealDecision(content, false)) return;
    if (isChloeBackchannel(content, [...linesRef.current].reverse().find(line => line.role === 'chloe')?.text || '', Boolean(
      dictatedDraftRef.current || pendingAskRef.current || pantryDraftRef.current || weekDraftRef.current || inventoryThread.current.suggested || sessionRef.current.pendingMessage
    ))) {
      // Typed acknowledgments belong in the conversation even when no reply is needed.
      push('user', content);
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
      const [inventory, life] = await Promise.all([
        readConversationInventory().catch(() => ({ rows: [], status: 'unavailable' })),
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
            pantry: inventory.rows,
            pantryStatus: inventory.status,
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
        const stock = await makeLiveHandlers({
          statedFoods: inventoryThread.current.confirmed.map((item) => item.name),
          ask: () => undefined,
        }).kitchen?.();
        if (turnOpening !== opening.current) return;
        finish(kitchenReadSpeech(stock), prior || turn);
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
      const safety = foodSafetyReply(askText);
      if (safety) {
        finish(safety, prior || turn);
        return;
      }
      const salt = steakSaltMeasure(askText);
      if (salt?.say) {
        finish(salt.say, prior || turn);
        return;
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

  const connectionClearAudio = (connection: { send: (event: unknown) => void } | null) => {
    connection?.send({ type: 'input_audio_buffer.clear' });
  };

  const voiceUnavailable = (reason: string) => {
    stopRealtime();
    keepListening.current = false;
    setPhase('offline');
    setNote(reason);
  };

  const recoverLiveVoice = () => {
    if (!keepListening.current) return;
    if (reconnects.current >= VOICE_RECONNECTS) {
      voiceUnavailable('Voice disconnected. Tap to reconnect and pick up here.');
      return;
    }
    reconnects.current += 1;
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
        // VAD also hears the room. The admitted transcript below interrupts playback.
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
        connectionClearAudio(realtime.current);
        setPhase('listening');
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
          connectionClearAudio(connection);
          setPhase('listening');
          setNote('I caught sound but couldn’t make out the words. You can try again or type.');
        }
        return;
      }
      const last = [...linesRef.current].reverse().find((line) => line.role === 'chloe');
      if (isChloeBackchannel(said, last?.text || '', Boolean(
        dictatedDraftRef.current || pendingAskRef.current || pantryDraftRef.current || weekDraftRef.current || inventoryThread.current.suggested || sessionRef.current.pendingMessage
      ))) {
        connection.send({ type: 'response.cancel' });
        if (respondingRef.current || playingRef.current) connection.send({ type: 'output_audio_buffer.clear' });
        if (id) connection.send({ type: 'conversation.item.delete', item_id: id });
        logVoice('backchannel-ignored');
        return;
      }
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
        hasPendingConfirm: Boolean(dictatedDraftRef.current || pendingAskRef.current || pantryDraftRef.current),
        hasPendingGrocery: Boolean(dictatedDraftRef.current) || pendingAskRef.current?.name === 'update_shopping_list' || Boolean(savedListRef.current),
      }) || Boolean(groceryOrderIntent(said)) || Boolean(nearbyZipPending.current && /^\s*\d{5}\s*[.!]?\s*$/.test(said)) || Boolean(priceTalk) || Boolean(inventoryThread.current.active && pantryProgressIntent(said) &&
        !(playingRef.current && isLikelyTtsEcho(said, last?.text || ''))) || (inventoryThread.current.awaitingItems && (isIngredientList(said)
        || /^(?:i|we) (?:still )?have /i.test(said)
        || (inventoryThread.current.checkIngredient && /^(?:\d|one\b|two\b|three\b|four\b|five\b)/i.test(said)))));
      if (!directed) {
        connection.send({ type: 'response.cancel' });
        if (respondingRef.current || playingRef.current) connection.send({ type: 'output_audio_buffer.clear' });
        if (id) connection.send({ type: 'conversation.item.delete', item_id: id });
        logVoice('room-audio-ignored');
        return;
      }
      voiceSeenAt.current = Date.now();
      voiceTurn.current += 1;
      playbackDeadline.current.cancel();
      reconnects.current = 0;
      logVoice('user-caption');
      setPhase('thinking');
      if (!playbackBlocked.current) setNote('');
      welcomeVersion.current += 1;
      setWelcome(null);
      if (repeatActiveStep(said, true)) return;
      const confirmChoice = pendingAskRef.current ? pendingConfirmIntent(said) : '';
      if (confirmChoice) {
        push('user', said);
        await answerPendingAsk(confirmChoice === 'yes', true);
        return;
      }
      if (await handleLeftovers(said, true) || await handleAdaptation(said, true) || await captureFamilyRecipe(said, true) || await handleSuggestionPreference(said, true) || await productionTurn(said, true) || offerCameraCheck(said, true)) return;
      if (await handleCookingMemory(said, true)) return;
      if ((cookReturnIntent(said) && await handleCookReturn(said, true)) || confirmCookStep(said, true) || handleConfirmedGuideUpdate(said, true)) return;
      if (await handleMealDecision(said, true)) return;
      if (await handleGroceryFollowUp(said, true) || await handleInventoryTurn(said, true) || await handleKitchenFollowUp(said) || await captureSelectedDish(said, true)) return;
      const prior = sessionRef.current.lastTurn;
      const greeting = isCasualHello(said.replace(/…/g, '.'));
      const guided = entry.current.recipeId || groceryFollowUp(said) ? null : advanceCookGuide(said, prior);
      if (guided?.turn?.cook?.dish && !greeting) sessionRef.current.lastTurn = guided.turn;
      if (guided?.say && /\b(?:too|still) (?:watery|thin|runny)\b/i.test(said)) {
        push('user', said);
        connection.send({ type: 'response.cancel' });
        if (respondingRef.current || playingRef.current) connection.send({ type: 'output_audio_buffer.clear' });
        connection.send({ type: 'response.create', response: { instructions: spokenInstructions('The cook is correcting this dish. Stay on the current step. Say these cooking facts in your own words, and do not add a step: ' + JSON.stringify(guided.say)) } });
        return;
      }
      if (greeting) {
        push('user', said);
        const turn = voiceTurn.current;
        if (greetingFallback.current) clearTimeout(greetingFallback.current);
        greetingFallback.current = setTimeout(() => {
          greetingFallback.current = null;
          if (realtime.current !== connection || turn !== voiceTurn.current || playingRef.current) return;
          greetingFallbackTurn.current = turn;
          push('chloe', greetingReply());
          setNote('Live audio hasn’t replied. You can keep talking or type here.');
        }, 2500);
        if (!respondingRef.current) {
          connection.send({
            type: 'response.create',
            response: { instructions: spokenInstructions('The cook just greeted you. Answer in your own words. If a dish or step is already open, resume it without advancing.') },
          });
        }
        return;
      }
      // Stage 1 trusted path: same Cuisine agent / published cards as typed chat — never invent.
      if (needsTrustedStage1Lookup(said, { previous: prior }) || priceTalk) {
        const turn = voiceTurn.current;
        connection.send({ type: 'response.cancel' });
        if (respondingRef.current || playingRef.current) connection.send({ type: 'output_audio_buffer.clear' });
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
                pantryStatus: inventory.status,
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
      if (!respondingRef.current) connection.send({ type: 'response.create' });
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
      logVoice(type.endsWith('cleared') ? 'audio-playback-cleared' : 'audio-playback-ended');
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
        logVoice('realtime-error');
        setNote('The voice service reported an error. You can keep typing here.');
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
        statedFoods: inventoryThread.current.confirmed.map((item) => item.name),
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
    let failedTool = '';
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
      if (result.output?.ok === false) failedTool = call.name;
    }
    if (groceryOffered && realtime.current === connection && turn === voiceTurn.current && pendingAskRef.current?.name === 'update_shopping_list') {
      const lastUser = [...linesRef.current].reverse().find(line => line.role === 'user');
      if (lastUser && lastUser.id !== groceryApprovalLine.current && groceryFollowUp(lastUser.text)?.kind === 'save') {
        groceryApprovalLine.current = lastUser.id;
        await answerPendingAsk(true);
        return;
      }
    }
    if (failedTool && realtime.current === connection && turn === voiceTurn.current) {
      sayKitchenResult(toolFailureReply(failedTool));
    } else if (hasResults && realtime.current === connection && turn === voiceTurn.current && !respondingRef.current) {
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
      let resumedAfterDrop = false;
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
            resumedAfterDrop = reconnects.current > 0;
            voiceSeenAt.current = Date.now();
            logVoice('realtime-link', state);
            return;
          }
          logVoice('realtime-link', state);
          if (!realtime.current) return; // setup failures are handled by startRealtime
          if (keepListening.current) recoverLiveVoice();
          else voiceUnavailable(resumeAfterDisconnect(sessionRef.current, Date.now() - voiceSeenAt.current).say);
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
      if (!playbackBlocked.current) setNote(resumedAfterDrop ? 'Voice reconnected. You can keep talking.' : '');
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

      const blocked = err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError'
        || err.name === 'SecurityError' || /permission denied|microphone access (?:was )?(?:denied|blocked)/i.test(err.message || '');
      if (blocked) updateMicBlocked(true);
      const micReason = blocked
        ? 'microphone access was denied. Allow it in browser or device settings'
        : err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError' ? 'no microphone was found' : '';
      const reason = /credit_balance|insufficient_quota/.test(detail)
        ? 'the voice account is out of credit'
        : (micReason || 'the live voice connection could not be established');
      logVoice('realtime-connect-failed', `${err.status || ''} ${reason}`);
      voiceUnavailable(blocked ? '' : reason === 'the voice account is out of credit'
          ? 'Live voice is out of API credit. You can keep typing here.'
          : micReason ? 'No microphone found. You can still type.' : 'Voice couldn’t connect. You can still type.');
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
        const result = await carryOut(pending, list => { if (epoch === opening.current) { savedListRef.current = list.id; setSavedListId(list.id); setSavedReceipt(list); recordAction(`Saved ${list.title} with ${list.items.length} grocery items.`, list.id); } }, inventory);
        if (epoch !== opening.current) return false;
        saved = true;
        if (pending.name === 'save_recipe') recordAction(result);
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
    if (saved && pending.name === 'update_shopping_list') openRequestedStore(pending, savedListRef.current);
    if (!connection || connection !== realtime.current) return saved;
    connection.send({ type: 'response.cancel' });
    connection.send({ type: 'output_audio_buffer.clear' });
    connection.send({ type: 'conversation.item.create', item: { type: 'message', role: 'system', content: [{ type: 'input_text', text }] } });
    connection.send({ type: 'response.create', response: { instructions: spokenInstructions('Read the recorded result plainly. Report a save only when the result confirms it.') } });
    return saved;
  };

  const sayKitchenResult = (message: string) => {
    const connection = realtime.current;
    if (!connection) {
      push('chloe', message);
      return;
    }
    const exact = /\$\s?\d|\b(?:saved|already recorded|didn.?t confirm|couldn.?t confirm|My Kitchen is updated|discarded|Review cart)\b/i.test(message);
    connection.send({ type: 'response.cancel' });
    if (respondingRef.current || playingRef.current) connection.send({ type: 'output_audio_buffer.clear' });
    connection.send({
      type: 'response.create',
      response: {
        instructions: spokenInstructions(exact
          ? 'Say exactly these words, then stop: ' + JSON.stringify(message)
          : 'Tell the cook this in your own words. Keep every amount, time, temperature, dish name, and result. Do not add a price, a save, or an order that is not written here: ' + JSON.stringify(message)),
      },
    });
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
      if (saved) recordAction('Updated My Kitchen. ' + result.summary);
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
    const brief = pantryMealBrief(message);
    let intent = brief ? { kind: 'ideas' as const } : inventoryIntent(message);
    const memory = inventoryThread.current;
    const progression = memory.active && !intent ? pantryProgressIntent(message) : '';
    const task = sessionRef.current.constraints?.pantryMeal;
    const progress = progression ? pantryMealProgress(memory.confirmed, progression, task, message) : null;
    if (progress) {
      push('user', message);
      sessionRef.current = mergeChloeSession(sessionRef.current, { constraints: { pantryMeal: progress.task } });
      replyWithRecipeFacts(progress.reply, spoken);
      return true;
    }
    if (progression === 'small' && memory.confirmed.length) {
      const item = memory.confirmed[memory.confirmed.length - 1];
      item.uncertain = true;
      item.amount = '';
      sessionRef.current = mergeChloeSession(sessionRef.current, { constraints: inventoryCorrections(memory) });
      push('user', message);
      replyWithRecipeFacts(`Got it. I’ll plan around a little ${item.name.toLowerCase()}.`, spoken);
      return true;
    }
    if (progression === 'easy') intent = { kind: 'ideas' };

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
    const wasAwaitingItems = memory.awaitingItems;
    const lastChloe = [...linesRef.current].reverse().find(line => line.role === 'chloe');
    const statement = spokenPantryStatement(message, {
      inKitchenConversation: memory.active || memory.awaitingItems ||
        /\b(?:ingredients|pantry|fridge|what (?:you|do you) have)\b/i.test(lastChloe?.text || ''),
    });
    const amountOnly = (statement || message).trim().match(/^([0-9]+(?:\.[0-9]+)?|one|two|three|four|five|six|seven|eight|nine|ten)(?: (g|kg|grams?|lbs?|pounds?|oz|ounces?|cups?|pieces?))?[.!]?$/i);
    const supplied = memory.checkIngredient && amountOnly
      ? [amountOnly[1], amountOnly[2], memory.checkIngredient].filter(Boolean).join(' ')
      : statement || undefined;
    const entered = brief?.foods || supplied || (!intent && memory.awaitingItems
      && (isIngredientList(message) || (memory.enteringItems && /^[\p{L}\d ]+$/u.test(message))) ? message : '');
    const startSuggested = /^(?:yes(?:,? please)?|walk me through it|start cooking)[.!]?$/i.test(message.trim()) ? memory.suggested : null;
    const saveCorrection = /^save (?:that|the correction|this change)(?: (?:to|in) my kitchen)?[.!]?$/i.test(message.trim()) ? memory.saveStatement : '';
    const readback = memory.active && /^(?:(?:can|could) you )?(?:speak to that|read that (?:out|aloud)|say that again)[?!.]*$/i.test(message.trim());
    if (!intent && !entered && !startSuggested && !saveCorrection && !readback) return false;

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
    if (readback && lastChloe?.text) {
      reply(lastChloe.text);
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
      sessionRef.current = mergeChloeSession(sessionRef.current, { constraints: inventoryCorrections(memory) });
      reply(`Got it. I’ll leave out ${foods.join(', ')} for this conversation.`);
      return true;
    }
    if (intent?.kind === 'empty') {
      memory.fridgeEmpty = true;
      memory.confirmed = memory.confirmed.filter(item => item.location !== 'fridge');
      sessionRef.current = mergeChloeSession(sessionRef.current, { constraints: inventoryCorrections(memory) });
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
      sessionRef.current = mergeChloeSession(sessionRef.current, { constraints: inventoryCorrections(memory) });
      memory.saveStatement = additions.length === 1 && additions[0].amount
        ? `I actually have ${additions[0].amount} ${additions[0].unit} ${additions[0].name}` : '';
      if (!intent && !wasAwaitingItems && additions.length) {
        reply(`Got it. I’ll keep ${additions.map(item => item.name.toLowerCase()).join(' and ')} in mind for this meal.`);
        return true;
      }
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
      const servings = brief?.servings || sessionRef.current.activeServings || entry.current.servings || undefined;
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
          body: JSON.stringify({ inventory: rows.slice(0, 100), life, servings, maxMinutes: brief?.minutes, assumeStaples: false }),
        }, 'Could not match your kitchen ingredients.', 8000);
      const ranked = progression === 'easy' ? [...result.matches].sort((a, b) =>
        a.readiness.missing.length - b.readiness.missing.length || (a.recipe.minutes || 999) - (b.recipe.minutes || 999)) : result.matches;
      const eligible = ranked.filter(({ recipe }) => !recipe.ingredients.some(ingredient =>
        [...memory.removed].some(food => sameFood(food, ingredient.name))));
      if (brief) {
        if (epoch !== opening.current || turn !== voiceTurn.current) return true;
        const inputs = parseQuickAdd(brief.foods);
        const overlap = (recipe: Recipe) => inputs.filter(input =>
          recipe.ingredients.some(item => !item.optional && sameFood(item.name, input.name)));
        const matches = eligible.filter(({ recipe }) => overlap(recipe).length)
          .sort((a, b) => overlap(b.recipe).length - overlap(a.recipe).length
            || a.readiness.missing.length - b.readiness.missing.length)
          .slice(0, 3);
        if (!matches.length) {
          const foodsQuery = encodeURIComponent(inputs.map(item => item.name).join(','));
          reply(`I couldn’t match those ingredients to a published recipe within ${brief.minutes} minutes. You can give me more time, add an ingredient, or open Match by ingredients.`);
          setWelcome({
            line: 'No timed matches yet',
            actions: [{
              label: 'Match by ingredients',
              run: () => closeMode(`/home/ingredients-discovery?ingredients=${foodsQuery}&servings=${servings || 2}&maxMinutes=${brief.minutes}`),
            }],
          });
          return true;
        }
        const pickServings = servings || matches[0].recipe.servings;
        if (epoch === opening.current && turn === voiceTurn.current) {
          memory.suggested = { id: matches[0].recipe.id, servings: pickServings };
          sessionRef.current = mergeChloeSession(sessionRef.current, {
            activeRecipeId: matches[0].recipe.id,
            activeRecipeRevision: matches[0].recipe.revision,
            activeServings: pickServings,
          });
        }
        const lines = matches.map(({ recipe, readiness }) => {
          const available = readiness.lines.filter(item => item.state === 'available').map(item => item.name);
          const unknownQty = readiness.unknown.length
            ? `Check quantity (amount unknown): ${readiness.unknown.map(item => item.name).join(', ')}.`
            : '';
          const groups = [
            available.length ? `On hand: ${available.join(', ')}.` : '',
            unknownQty,
            readiness.missing.length ? `Still needed: ${readiness.missing.map(item => item.name).join(', ')}.` : '',
          ].filter(Boolean);
          const why = [
            Number(recipe.minutes) > 0 ? `${recipe.minutes} minutes, inside your ${brief.minutes}` : '',
            `uses ${overlap(recipe).map(item => item.name.toLowerCase()).join(', ')} from what you named`,
            servings ? `amounts for ${servings}` : '',
          ].filter(Boolean).join('; ');
          return `${recipe.title}. Why: ${why}. ${groups.join(' ')}`;
        });
        reply(lines.join('\n\n') + '\nOpen one, or say walk me through it for the first match.');
        setWelcome({
          line: servings ? `Recipes for ${servings}` : 'Recipe matches',
          actions: [
            ...matches.map(({ recipe }) => ({
              label: `Open ${recipe.title}`,
              run: () => closeMode(`/home/recipe/${encodeURIComponent(recipe.id)}?servings=${servings || recipe.servings}`),
            })),
            {
              label: `Cook ${matches[0].recipe.title}`,
              run: () => closeMode(cookHref(matches[0].recipe.id, undefined, pickServings)),
            },
          ],
        });
        return true;
      }
      const [pick] = eligible;
      if (!pick) {
        reply(`I can work with ${names.join(', ')}. I couldn’t find a recipe match in Cuisine yet. Want to add another ingredient?`);
      } else if (pick.readiness.ready) {
        const used = pick.readiness.lines.filter(item => item.state === 'available').map(item => item.name).slice(0, 4);
        reply(`You’ve got ${used.join(', ')}. I’d make ${pick.recipe.title}. Want me to walk you through it?`);
        if (epoch === opening.current && turn === voiceTurn.current) {
          memory.recentlySuggested = used;
          memory.suggested = { id: pick.recipe.id, servings: servings || pick.recipe.servings };
          sessionRef.current = mergeChloeSession(sessionRef.current, { constraints: { pantryMeal: { title: pick.recipe.title, question: 'Want me to walk you through it?' } } });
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
    const declared = declaredMeal(message);
    const name = declared?.dish || selectedDishName(message) || chloeRecipeRequest(message) || resolveCookDish(message)?.name;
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
      const servings = declared?.servings || recipe.servings;
      setPendingAsk(null);
      if (sessionRef.current.activeRecipeId !== recipe.id || sessionRef.current.activeServings !== servings) {
        savedListRef.current = '';
        setSavedListId('');
      }
      sessionRef.current = mergeChloeSession(sessionRef.current, {
        mealTask: sessionRef.current.mealTask ? { ...sessionRef.current.mealTask, recipeId: recipe.id, revision: recipe.revision || '', servings, ingredientsMissing: false } : null,
        activeRecipeId: recipe.id, activeRecipeRevision: recipe.revision, activeServings: servings, activeStep: null,
        lastTurn: { kind: 'recipe', dish: recipe.title, recipeId: recipe.id, recipeRevision: recipe.revision, servings },
      });
      replyWithRecipeFacts(`Let’s make ${recipe.title}. ${servings ? `I’ll use the amounts for ${servings}.` : ''} I can show you the ingredients and walk you through the steps.`, spoken);
    } catch (error) {
      if (epoch === opening.current && turn === voiceTurn.current) replyWithRecipeFacts(error instanceof Error ? error.message : 'I couldn’t load that recipe.', spoken);
    }
    return true;
  };

  const showMealActions = (recipeId: string, title: string, recipe?: { image?: string; minutes?: number; detail?: string; reply?: string }) => {
    setWelcome({ line: title, recipe, actions: [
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
      activeRecipeId: recipe.id,
      activeRecipeRevision: recipe.revision || '',
      activeServings: recipe.servings,
      activeStep: null,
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
    const reply = recommendation.replace(/^dinner\.\s+/i, '');
    replyWithRecipeFacts(reply, spoken);
    showMealActions(recipe.id, recipe.title, { image: recipe.image, minutes: option.minutes, detail: kitchenAside.trim(), reply });
    return true;
  };

  const handleGroceryFollowUp = async (message: string, spoken = false) => {
    const plan = weekDraftRef.current;
    if (plan && /^(?:yes[, ]+)?(?:apply|save|confirm) (?:my |this |the )?(?:plan|week)[.!]?$/i.test(message.trim())) {
      push('user', message);
      await saveWeekDraft(spoken);
      return true;
    }
    if (plan && /\b(?:what s a quantity|what is the quantity|how many servings|enough for two days)\b/i.test(message.replace(/[’']/g, ' '))) {
      const [meal] = plan.placements;
      if (plan.placements.length === 1 && meal) {
        push('user', message);
        replyWithRecipeFacts(`The draft has ${meal.cookFor} servings of ${meal.recipe.title}. That’s ${meal.cookFor} individual portions. If two people each want a portion on both days, plan four servings.`, spoken);
        return true;
      }
    }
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
        const updated = { ...list, items: [...list.items, { id: `extra-${Date.now()}`, name: extra, amount: '', done: false }] };
        await kitchen.saveGroceryList(updated);
        if (epoch === opening.current) setSavedReceipt(updated);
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
      dealActive: Boolean(sessionRef.current.constraints?.pricingItem) || /verified|Advertised deal|weekly ad|ZIP \d{5}/i.test(lastChloe?.text || ''),
    });
    if (price && !nearbyZipPending.current && !groceryOrderIntent(message)?.item && groceryOrderIntent(message)?.kind !== 'nearby-retailers') {
      const epoch = opening.current;
      const turn = voiceTurn.current;
      push('user', message);
      const namedItem = groceryPriceIngredient(message);
      const pricingItem = namedItem || (/\b(?:whole list|what i.m missing|missing ingredients)\b/i.test(message) ? '' : sessionRef.current.constraints?.pricingItem || '');
      sessionRef.current = mergeChloeSession(sessionRef.current, { constraints: { pricingItem } });
      if (price.kind === 'need-zip') {
        sessionRef.current = mergeChloeSession(sessionRef.current, {
          location: price.clearZip ? '' : sessionRef.current.location,
          constraints: { awaitingZip: true, awaitingZipRemember: false },
        });
        replyWithRecipeFacts('addressHeld' in price && price.addressHeld
          ? "I can shop from a ZIP code. I won't send a street address out to search for prices. What ZIP code should I use?"
          : groceryPriceSpeech({}), spoken);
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
      const items = pricingItem ? [pricingItem] : groceryPriceItems(preview, list);
      setPriceDetails(null);
      const query = new URLSearchParams({
        zip: price.zip,
        items: items.join(','),
        channel: price.channel || 'pickup',
        stops: String(price.stops || 1),
        retailers: (price.stores || []).join(','),
      });
      const fallback = groceryPriceSpeech({
        zip: price.zip,
        coverage: {
          places: [],
          quotes: [],
          unavailable: [],
          notConnected: ['Kroger'],
          incomplete: [],
          unsupported: ['Walmart', 'Publix', 'ALDI', 'Target', 'Costco'],
          checkedAt: new Date().toISOString(),
        },
        zipSource: price.zipSource,
        offerRemember,
      });
      const result = await requestJson<{
        speech?: string;
        places?: NonNullable<typeof priceDetails>['places'];
        quotes?: NonNullable<typeof priceDetails>['quotes'];
        baskets?: { complete: boolean; store: string; subtotal: number; missing: string[] }[];
        unavailable?: string[];
        notConnected?: string[];
        incomplete?: string[];
        unsupported?: string[];
        checkedAt?: string;
        connected?: { kroger?: boolean };
        comparison?: {
          channel?: string;
          winner?: { store: string; total: number } | null;
          advertised?: { store?: string; link?: string; product?: string; channel?: string; checkoutPrice?: number | null; advertisedPrice?: number | null; conditional?: boolean; priceUnit?: string; packages?: number | null; unitPrice?: number | null; total?: number | null; label?: string }[];
          partials?: { store: string; total: number; missing: string[] }[];
        };
      }>(
        `${getApiUrl()}/api/shopping/prices?${query}`,
        {},
        'Could not check prices.',
        20000,
      ).catch(() => null);
      if (epoch !== opening.current || turn !== voiceTurn.current) return true;
      const advertised = (result?.comparison?.advertised || []).filter((offer) => price.channel !== 'in-store' || offer.channel === 'in-store');
      if (result && (advertised.length || result.quotes?.length || result.places?.length)) {
        setPriceDetails({
          zip: price.zip,
          places: result.places,
          quotes: [
            ...advertised.map((offer) => ({
              store: offer.store,
              url: offer.link,
              flyer: true,
              product: offer.product,
              amount: offer.checkoutPrice || undefined,
              regular: offer.checkoutPrice || undefined,
              advertisedPromo: offer.conditional ? offer.advertisedPrice || undefined : undefined,
              purchase: offer.total && offer.packages && offer.unitPrice
                ? { packages: offer.packages, total: offer.total, unitCost: offer.unitPrice, unit: offer.priceUnit || 'pkg' }
                : undefined,
            })),
            ...(price.channel === 'in-store' ? [] : (result.quotes || [])),
          ],
          baskets: [
            ...(result.comparison?.winner ? [{ complete: true, store: result.comparison.winner.store, subtotal: result.comparison.winner.total, missing: [] }] : []),
            ...(result.baskets || []),
            ...(result.comparison?.partials || []).map((basket) => ({ complete: false, store: basket.store, subtotal: basket.total, missing: basket.missing })),
          ],
        });
      }
      const speech = result?.speech
        ? result.speech
        : result
          ? composeGrocerySpeech({
            zip: price.zip,
            coverage: {
              places: Array.isArray(result.places) ? result.places as { label?: string; name?: string }[] : [],
              quotes: result.quotes,
              baskets: result.baskets,
              unavailable: Array.isArray(result.unavailable) ? result.unavailable : [],
              notConnected: Array.isArray(result.notConnected) ? result.notConnected : [],
              incomplete: Array.isArray(result.incomplete) ? result.incomplete : [],
              unsupported: Array.isArray(result.unsupported) ? result.unsupported : [],
              checkedAt: typeof result.checkedAt === 'string' ? result.checkedAt : undefined,
              connected: result.connected,
            },
            comparison: result.comparison,
            zipSource: price.zipSource,
            offerRemember,
          })
          : fallback;
      replyWithRecipeFacts(speech, spoken);
      return true;
    }
    setShoppingLink('');
    const followupZip = nearbyZipPending.current && /^\s*\d{5}\s*[.!]?\s*$/.test(message) ? message.match(/\d{5}/)?.[0] : undefined;
    const orderIntent = groceryOrderIntent(followupZip ? 'Find grocery stores near ' + followupZip : message);
    nearbyZipPending.current = false;
    if (orderIntent) {
      const epoch = opening.current;
      const turn = voiceTurn.current;
      push('user', message);
      if (sessionRef.current.constraints?.driving) {
        replyWithRecipeFacts('I’ll keep your list here so you can review the cart when you’re parked.', spoken);
        return true;
      }
      if (orderIntent.kind === 'nearby-retailers') {
        const zip = orderIntent.zip || preferredZipRef.current;
        if (!/^\d{5}$/.test(zip || '')) {
          nearbyZipPending.current = true;
          replyWithRecipeFacts('What is your five-digit ZIP code? I can check participating Instacart retailers.', spoken);
          return true;
        }
        try {
          const result = await requestJson<{ retailers: { key: string; name: string }[] }>(
            `${getApiUrl()}/api/shopping/retailers?zip=${encodeURIComponent(zip)}&country=US`, {}, 'Could not check nearby retailers.', 12000);
          if (epoch === opening.current && turn === voiceTurn.current) {
            const names = result.retailers.slice(0, 8).map(store=>store.name);
            replyWithRecipeFacts(names.length ? 'Instacart lists ' + names.join(', ') + ' near ' + zip + '. Ask me to open Instacart with your grocery list. Check available products, pickup or delivery and final prices there.' : 'Instacart returned no retailers for that ZIP code. Try another ZIP or use your saved list.', spoken);
          }
        } catch (error) {
          if (epoch === opening.current && turn === voiceTurn.current) replyWithRecipeFacts(error instanceof Error ? error.message : 'I could not check nearby stores.', spoken);
        }
        return true;
      }
      const activeDraft = dictatedDraftRef.current || (pendingAskRef.current?.name === 'update_shopping_list' ? pendingAskRef.current : null);
      if (activeDraft && !orderIntent.item) {
        if (orderIntent.store && (orderIntent.kind === 'store-handoff' || orderIntent.kind === 'open-kroger-review')) {
          retailerAfterReview.current = { draft: activeDraft, store: orderIntent.store };
          replyWithRecipeFacts('I can open ' + orderIntent.store + ' options for this draft. Say “Yes, save it” to save this list and continue.', spoken);
        } else {
          replyWithRecipeFacts('Your current grocery list is still a draft. Say “Read the list” to review it or “Yes, save it” to keep it.', spoken);
        }
        return true;
      }
      const flags = await requestJson<{ stores?: { id: string; mode: string; browse?: string; name?: string }[] }>(
        `${getApiUrl()}/api/shopping/handoff?zip=${encodeURIComponent(message.match(/\b\d{5}\b/)?.[0] || preferredZipRef.current)}`,
        {},
        'Could not check store handoff.',
        12000,
      ).catch(() => null);
      if (epoch !== opening.current || turn !== voiceTurn.current) return true;
      const kroger = Boolean(flags?.stores?.some((store) => store.id === 'kroger' && store.mode === 'review-cart'));
      const instacart = Boolean(flags?.stores?.some((store) => store.id === 'instacart' && store.mode === 'shopping-list'));
      const listReady = Boolean(savedListRef.current || pendingAskRef.current?.name === 'update_shopping_list'
        || sessionRef.current.constraints?.approvedWeekGroceries);
      if (orderIntent.kind === 'store-handoff' && orderIntent.store) {
        const choice = flags?.stores?.find((store) => store.id === orderIntent.store);
        if (choice?.mode !== 'shopping-list' || (!listReady && !orderIntent.item)) replyWithRecipeFacts(groceryOrderSpeech({ intent: orderIntent, kroger, instacart, listReady }), spoken);
        if (choice?.mode === 'shopping-list' && (listReady || orderIntent.item)) {
          try {
            const listId = savedListRef.current;
            const list = listId ? (await kitchen.groceryLists()).find((item) => item.id === listId) : undefined;
            const checklist = list?.items || (!listId && sessionRef.current.constraints?.approvedWeekGroceries
              ? (await kitchen.shop()).filter(item => item.source === 'plan') : []);
            const items = orderIntent.item ? [orderIntent.item] : checklist.filter((item) => !item.done && !item.inKitchen).map(({ name, amount }) => ({ name, amount }));
            if (items.length) {
              const sent = await requestJson<{ url: string }>(`${getApiUrl()}/api/shopping/instacart`, {
                method: 'POST', body: JSON.stringify({ items, title: list?.title }),
              }, 'Couldn’t prepare that Instacart list.', 16000);
              if (epoch === opening.current && turn === voiceTurn.current && sent.url) {
                setShoppingLink(sent.url);
                replyWithRecipeFacts('Your Instacart list is ready to review. Nothing has been purchased.', spoken);
              }
            } else if (epoch === opening.current && turn === voiceTurn.current) {
              replyWithRecipeFacts('I need a saved list with items left to buy before I can send it to Instacart.', spoken);
            }
          } catch (error) {
            if (epoch === opening.current) replyWithRecipeFacts(error instanceof Error ? error.message : 'I couldn’t send that list to Instacart.', spoken);
          }
        } else if (choice?.browse && !listReady) {
          void Linking.openURL(choice.browse).catch(()=>undefined);
        } else if (listReady && savedListRef.current) {
          closeMode(`/cookbook/shopping?list=${encodeURIComponent(savedListRef.current)}&store=${encodeURIComponent(orderIntent.store)}`);
        }
        return true;
      }
      // On web with Kroger Review cart connected, open OAuth so the cook can approve a real cart add.
      // Placing and paying for the order still happen in the Kroger cart after that confirmation.
      if (shouldOpenKrogerReview(orderIntent, { kroger }) && Platform.OS === 'web' && kroger) {
        if (confirmationBusy.current) return true;
        confirmationBusy.current = true;
        try {
          const listId = savedListRef.current;
          const list = !orderIntent.item && listId ? (await kitchen.groceryLists()).find(item => item.id === listId) : undefined;
          const checklist = list?.items || (!listId && sessionRef.current.constraints?.approvedWeekGroceries
            ? (await kitchen.shop()).filter(item => item.source === 'plan') : []);
          const items = orderIntent.item ? [orderIntent.item] : checklist.filter(item => !item.done && !item.inKitchen).map(({ name, amount }) => ({ name, amount: amount || '' }));
          if (!items.length) {
            replyWithRecipeFacts(groceryOrderSpeech({ intent: orderIntent, kroger, instacart, listReady: false }), spoken);
            return true;
          }
          const mode = orderIntent.fulfillment === 'pickup' || orderIntent.fulfillment === 'delivery'
            ? orderIntent.fulfillment : undefined;
          const zip = orderIntent.zip || preferredZipRef.current;
          let matched = '';
          if (orderIntent.item && /^\d{5}$/.test(zip || '')) {
            const priced = await requestJson<{ quotes?: { product?: string; upc?: string; amount?: number; size?: string; store?: string }[] }>(
              `${getApiUrl()}/api/shopping/prices?zip=${encodeURIComponent(zip)}&items=${encodeURIComponent(orderIntent.item.name)}`,
              {},
              'Could not check that Kroger product.',
              8000,
            ).catch(() => null);
            const quote = priced?.quotes?.find((item) => item?.product && item?.upc);
            if (quote) matched = krogerMatchedItemSpeech(quote);
          }
          replyWithRecipeFacts([matched, groceryOrderSpeech({ intent: { ...orderIntent, kind: 'open-kroger-review', store: 'kroger' }, kroger: true, listReady: true })].filter(Boolean).join(' '), spoken);
          const next = await requestKrogerReview(items, mode, orderIntent.zip || preferredZipRef.current);
          if (epoch === opening.current && turn === voiceTurn.current) window.location.assign(next);
        } catch (error) {
          if (epoch === opening.current && turn === voiceTurn.current) {
            replyWithRecipeFacts(error instanceof Error ? error.message : toolFailureReply('Kroger cart', 'The basket is still here.'), spoken);
          }
        } finally {
          confirmationBusy.current = false;
        }
        return true;
      }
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
            const shown = convertForDisplay(item.amount, item.unit, unitSystem);
            return shown.converted ? [shown.amount, shown.unit, item.name].filter(Boolean).join(' ') : amountLabel(shown.amount, shown.unit, item.name);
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
      || confirmsSingleInstruction(message, view.instruction);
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
    const [{ active, guide, outcome }, week, inventory, suggestions] = await Promise.all([
      returnCook().catch(() => ({ active: null, guide: null, outcome: null })),
      kitchen.mealPlan().catch(() => null) as Promise<Week | null>,
      checkKitchen,
      AsyncStorage.getItem(suggestionKey).catch(() => 'quiet'),
    ]);
    if (epoch !== opening.current || welcomeVersion.current !== version || suggestions === 'quiet') return;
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
    reconnects.current = 0;
    returnRef.current = request.returnTo || { pathname };
    sessionRef.current = mergeChloeSession(sessionRef.current, { returnTo: returnRef.current });
    setMenuOpen(false);
    setActionsOpen(false);
    awaitingGroceries.current = false;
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
    awaitingGroceries.current = false;
    setPantryDraft(null);
    setPriceDetails(null);
    setFridgeScan(null);
    setCameraChoices(false);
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
        reconnects.current = 0;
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

  async function sendCookingPhoto(frame?: string) {
    const image = frame || photoDraft;
    if (!photoAdult || !image || pickingPhoto.current || photoSending) return;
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
        { method: 'POST', body: JSON.stringify({ image, ask, cookingContext, adultConfirmed: true, consent: true }) },
        'Chloe could not read that photo.',
        45000,
      );
      if (epoch !== opening.current) return;
      const reply = look.reply || look.observation || 'I couldn’t see that clearly. Tell me what you’re seeing and we’ll go from there.';
      if (!frame) closePhoto();
      setNote('');
      push('user', subject ? `Shared a photo of ${subject}` : 'Shared a cooking photo');
      push('chloe', reply);
      if (connection && realtime.current === connection) {
        voiceTurn.current += 1;
        reconnects.current = 0;
        connection.send({ type: 'response.cancel' });
        connection.send({ type: 'output_audio_buffer.clear' });
        connection.send({
          type: 'conversation.item.create',
          item: { type: 'message', role: 'assistant', content: [{
            type: 'output_text',
            text: `Photo observation previously shared with the cook: ${JSON.stringify(reply.slice(0, 1500))}`,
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
    : phase === 'offline' ? 'Disconnected'
      : phase === 'camera' ? 'Waiting for a photo'
        : micBlocked ? 'Microphone blocked'
          : phase === 'speaking' ? 'Speaking'
            : phase === 'thinking' ? 'Thinking…'
              : micLive ? 'Listening'
                : 'Microphone muted';
  const history = lines.slice(-TRANSCRIPT_LIMIT);
  const cookView = entry.current.getCookView?.();

  const resetThread = () => {
    inventoryThread.current = { removed: new Set(), confirmed: [], fridgeEmpty: false, awaitingItems: false, active: false, suggested: null as { id: string; servings?: number } | null, enteringItems: false, checkIngredient: '', recentlySuggested: [] as string[], saveStatement: '' };
    setInventoryActions(false);
    setMenuOpen(false);
    setActionsOpen(false);
    awaitingGroceries.current = false;
    setDictatedDraft(null);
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
    activityRef.current = [];
    setActivity([]);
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
      reconnects.current = 0;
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

  const openFridgeScan = async (fridgeOnly = true) => {
    const epoch = opening.current;
    const items = await kitchen.pantry().catch(() => null);
    if (epoch !== opening.current) return;
    if (!items) {
      push('chloe', 'I couldn’t open My Kitchen just now.');
      return;
    }
    if (realtimeAbort.current && !realtime.current) stopRealtime();
    else setMicrophoneMuted(true);
    setWelcome(null);
    setScanFridgeOnly(fridgeOnly);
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
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Chloe actions" accessibilityState={{ expanded: actionsOpen }}
              onPress={() => { setMenuOpen(false); setActionsOpen(value => !value); }} style={styles.topBtn}>
              <Text style={styles.topBtnText}>Actions</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Conversation options" accessibilityState={{ expanded: menuOpen }} onPress={() => { setActionsOpen(false); setMenuOpen(value => !value); }} style={styles.menuButton}>
              <Icon name="more" size={24} color={IVORY} />
            </Pressable>
          </View>
        </View>
        {shoppingLink ? <Pressable accessibilityRole="link" style={[styles.actionTile,{width:'auto',alignSelf:'center'}]} onPress={()=>void Linking.openURL(shoppingLink).catch(()=>setShoppingLink(''))}><Text style={styles.secondaryText}>Review shopping list ↗</Text></Pressable> : null}
        {actionsOpen ? (
          <Animated.View style={[styles.actionPanel, { opacity: reduce ? 1 : actionMotion, transform: [{ translateY: reduce ? 0 : actionMotion.interpolate({ inputRange: [0, 1], outputRange: [-10, 0] }) }] }]}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel="Available Chloe actions" contentContainerStyle={styles.actionRail}>
            {availableActions().length ? availableActions().map(action => (
              <Pressable key={action.label} accessibilityRole="button" disabled={busy || confirmationBusy.current}
                onPress={() => { setActionsOpen(false); void answer(action.request); }} style={styles.actionTile}>
                <Text style={styles.secondaryText}>{action.label}</Text>
              </Pressable>
            )) : <Text style={styles.note}>Review the current draft below.</Text>}
            </ScrollView>
            {activity.length ? <View style={{ paddingVertical: 8, gap: 6 }}>
              <Text style={styles.speaker}>Recent actions</Text>
              {activity.slice(0, 3).map((receipt, index) => (
                <View key={index} style={{ gap: 2 }}>
                  {receipt.at ? <Text style={styles.speaker}>{new Date(receipt.at).toLocaleTimeString([], {hour:'numeric', minute:'2-digit'})}</Text> : null}
                  {typeof receipt.listId === 'string' ? <Pressable accessibilityRole="button" style={styles.menuItem}
                    onPress={() => closeMode('/cookbook/shopping?list=' + encodeURIComponent(receipt.listId!))}>
                    <Text style={styles.secondaryText}>{receipt.description}</Text>
                  </Pressable> : <Text style={styles.note}>{receipt.description}</Text>}
                </View>
              ))}
            </View> : null}
          </Animated.View>
        ) : null}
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
            <Text style={styles.cookProgressLabel}>Step {cookView.step + 1} of {cookView.total}</Text>
            {cookView.total > 0 ? <View style={styles.cookProgress} accessible={false}>
              <View style={[styles.cookProgressFill, { width: `${Math.min(100, (cookView.step + 1) * 100 / cookView.total)}%` }]} />
            </View> : null}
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
            <IntelligenceSphere phase={phase} size={68}/>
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
        {history.map((line, index) => (line.role === 'chloe' && index === history.length - 1 && welcome?.recipe?.reply === line.text ? null : (
          <View key={line.id} style={[styles.message, line.role === 'user' && styles.userMessage]}>
            <Text style={[styles.speaker, line.role === 'chloe' && styles.chloeSpeaker]}>{line.role === 'user' ? 'You' : 'Chloe'}</Text>
            <Text selectable style={styles.lineText}>{line.text}</Text>
          </View>
        )))}
        {busy ? <Text style={styles.status} accessibilityLiveRegion="polite">Thinking…</Text> : null}
        {interim ? <Text style={styles.interim}>{interim}</Text> : null}
        {note && voiceEngine !== 'connecting' && !/^Voice couldn’t connect\./.test(note) ? <Text style={styles.note}>{note}</Text> : null}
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
        {familyDraftKey ? <View style={styles.savedListCard}>
          <Text style={styles.marketTitle}>{familyDraftKey.startsWith('adaptation-') ? 'Cooking adaptation' : 'Family recipe draft'}</Text>
          <Pressable accessibilityRole="button" onPress={() => closeMode(`/cookbook/create?draft=${encodeURIComponent(familyDraftKey)}`)} style={styles.cookNext}>
            <Text style={styles.cookNextText}>Review private draft</Text>
          </Pressable>
        </View> : null}
        {savedListId && !dictatedDraft && pendingAsk?.name !== 'update_shopping_list' ? (
          <View style={styles.savedListCard} accessibilityLiveRegion="polite">
            {savedReceipt?.id === savedListId ? <>
              <Text style={styles.speaker}>Saved to Grocery Lists</Text>
              <Text style={styles.lineText}>{savedReceipt.title}</Text>
              <Text style={styles.note}>{savedReceipt.items.length} {savedReceipt.items.length === 1 ? 'item' : 'items'} · {new Date(savedReceipt.savedAt).toLocaleString()}</Text>
            </> : null}
          <Pressable accessibilityRole="button" onPress={() => closeMode(`/cookbook/shopping?list=${encodeURIComponent(savedListId)}`)} style={styles.cookNext}>
            <Text style={styles.cookNextText}>Open grocery list</Text>
          </Pressable>
          </View>
        ) : null}
        {dictatedDraft && !pendingAsk && !pantryDraft && !weekDraft && !messageDraft ? <View style={styles.cameraPanel} accessibilityLiveRegion="polite">
          <Text style={styles.secondaryText}>Grocery list to review</Text>
          {dictatedDraft.items.map(item => <Text key={item.id} style={styles.note}>{[item.amount, item.name].filter(Boolean).join(' ')}</Text>)}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable accessibilityRole="button" style={styles.captureBtn} onPress={() => void answer('Yes, save it')}><Text style={styles.captureText}>Save list</Text></Pressable>
            <Pressable accessibilityRole="button" style={styles.secondaryBtn} onPress={() => void answer('No')}><Text style={styles.secondaryText}>Cancel</Text></Pressable>
          </View>
        </View> : null}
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
            {pendingAsk.pantryEmpty ? <Text style={styles.note}>No pantry quantities were deducted from these recipe amounts.</Text> : null}
            {pendingAsk.missing?.length ? <Text style={styles.note}>{pendingAsk.missing.join(' · ')}</Text> : null}
            {pendingAsk.unknown ? <Text style={styles.note}>Check {pendingAsk.unknown} uncertain item{pendingAsk.unknown === 1 ? '' : 's'} separately.</Text> : null}
            {pendingAsk.name === 'update_shopping_list' && keepListening.current ? <Text style={styles.note}>Say “Read the list,” “Yes, save it,” or “No.”</Text> : null}
            <Pressable accessibilityRole="button" accessibilityLabel="Yes, confirm" onPress={() => void answerPendingAsk(true)} style={styles.topBtn}><Text style={styles.note}>Yes</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="No, cancel" onPress={() => void answerPendingAsk(false)} style={styles.topBtn}><Text style={styles.note}>No</Text></Pressable>
          </View>
        ) : null}
      </ScrollView>

      {cameraChoices ? <View style={styles.welcomePanel}>
        <View style={styles.permissionRow}>
          <Text accessibilityRole="header" style={styles.welcomeTitle}>What are we looking at?</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close camera choices" style={styles.composerIcon} onPress={() => setCameraChoices(false)}>
            <Icon name="close" size={18} color={IVORY} />
          </Pressable>
        </View>
        <View style={styles.cameraChoiceRow}>
          <Pressable accessibilityRole="button" style={styles.cameraChoice} onPress={() => {
            setCameraChoices(false);
            setWelcome(null);
            setPhotoRequest('what you’re working on');
          }}>
            <Icon name="camera" size={20} color={GOLD} />
            <Text style={styles.secondaryText}>Check my cooking</Text>
            <Text style={styles.cameraNote}>Show Chloe a technique or a step.</Text>
          </Pressable>
          <Pressable accessibilityRole="button" style={styles.cameraChoice} onPress={() => {
            setCameraChoices(false);
            void openFridgeScan(false);
          }}>
            <Icon name="camera" size={20} color={GOLD} />
            <Text style={styles.secondaryText}>Scan groceries</Text>
            <Text style={styles.cameraNote}>Review items before saving to My Kitchen.</Text>
          </Pressable>
        </View>
      </View> : null}
      {photoRequest ? (
        <View style={styles.cameraPanel} accessibilityLiveRegion="polite">
          <Text style={styles.cameraNote}>Show Chloe {photoRequest}. Use one photo taken from a safe distance. A photo can’t confirm temperature or safety.</Text>
          {!photoAdult ? <Text style={styles.cameraNote}>Photo checks are for adults 18 and older. If you’re younger, ask an adult to help in person.</Text> : null}
          {liveCookingCamera && photoAdult ? <View style={{ height: 260, borderRadius: 16, overflow: 'hidden' }}>
            <LiveCameraPreview checking={photoSending} onFrame={frame => { void sendCookingPhoto(frame); }} />
          </View> : null}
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
              {Platform.OS === 'web' ? <Pressable accessibilityRole="button" onPress={() => setLiveCookingCamera(value => !value)} style={styles.secondaryBtn}>
                <Text style={styles.secondaryText}>{liveCookingCamera ? 'Close live camera' : 'Use live camera'}</Text>
              </Pressable> : null}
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
      <AddGroceries fridgeScan={scanFridgeOnly} open={fridgeScan !== null} existing={fridgeScan || []} onClose={() => setFridgeScan(null)} onSave={async (items, notes, key) => {
        try {
          const saved = await kitchen.commitPantry(items, scanFridgeOnly ? 'Reviewed fridge scan' : 'Reviewed grocery scan', key);
          if (saved) {
            const before = new Map(fridgeScan?.map(item => [item.id, JSON.stringify(item)]));
            const reviewed = items.filter(item => item.location === 'fridge' && before.get(item.id) !== JSON.stringify(item));
            for (const item of reviewed) {
              for (const removed of inventoryThread.current.removed) {
                if (sameFood(removed, item.name)) inventoryThread.current.removed.delete(removed);
              }
            }
            if (inventoryThread.current.fridgeEmpty) inventoryThread.current.confirmed.push(...reviewed);
            sessionRef.current = mergeChloeSession(sessionRef.current, { constraints: inventoryCorrections(inventoryThread.current) });
          }
          setFridgeScan(null);
          setInventoryActions(false);
          push('chloe', saved ? notes[0] || 'I saved your reviewed groceries to My Kitchen.' : 'Those groceries are already in My Kitchen.');
        } catch { push('chloe', 'I couldn’t save the reviewed groceries. You can try again.'); }
      }} />
      {priceDetails ? <View style={styles.marketPanel}>
        <View style={styles.permissionRow}>
          <Text accessibilityRole="header" style={styles.marketTitle}>Groceries near {priceDetails.zip}</Text>
          <Pressable accessibilityRole="button" onPress={() => setPriceDetails(null)} style={styles.helpButton}><Text style={styles.note}>Dismiss</Text></Pressable>
        </View>
        <ScrollView style={{ maxHeight: 180 }} nestedScrollEnabled>
          {priceDetails.baskets.map((basket, index) => <Text key={basket.store + index} style={styles.lineText}>
            {basket.store} · {'$' + basket.subtotal.toFixed(2)} {basket.complete ? 'complete price estimate' : 'partial subtotal'}
            {basket.missing.length ? ` · Unverified: ${basket.missing.join(', ')}` : ''}
          </Text>)}
          {priceDetails.quotes.map((quote, index) => <View key={index} style={styles.marketQuote}>
            <Text style={styles.note}>{quote.store}</Text>
            <View style={styles.permissionRow}>
              <Text style={styles.marketProduct}>{quote.product || quote.item}</Text>
              <Text style={styles.marketPrice}>{quote.purchase ? `$${quote.purchase.total.toFixed(2)}` : quote.amount ? `$${(quote.regular || quote.amount).toFixed(2)}` : 'Price unverified'}</Text>
            </View>
            {quote.size || quote.purchase || quote.amount ? <Text style={styles.note}>
              {[quote.size, quote.purchase ? `${quote.purchase.packages} packages · $${quote.purchase.unitCost.toFixed(2)}/${quote.purchase.unit}` : quote.amount ? 'Per package' : ''].filter(Boolean).join(' · ')}
            </Text> : null}
            {quote.purchase?.surplus ? <Text style={styles.note}>
              About {quote.purchase.surplus.amount} {quote.purchase.surplus.unit} left after this list
            </Text> : null}
            {quote.url && /^https:\/\/(?:www\.kroger\.com|flipp\.com)\//i.test(quote.url) ? <Pressable accessibilityRole="link" style={styles.marketAction} onPress={() => {
              void Linking.openURL(quote.url || '').catch(() => push('chloe', 'I couldn’t open that source.'));
            }}><Text style={styles.marketPrice}>{quote.flyer ? 'View advertised offer' : 'View Kroger product'}</Text></Pressable> : null}
            {quote.advertisedPromo ? <Text style={styles.note}>Advertised ${'$' + quote.advertisedPromo.toFixed(2)} · Terms unverified</Text> : null}
          </View>)}
          {(priceDetails.places || []).filter(place => place.label && place.label !== place.name).map(place => (
            <Pressable key={place.id} accessibilityRole="link" style={styles.marketAction} onPress={() => {
              const url = new URL('https://www.google.com/maps/dir/');
              url.searchParams.set('api', '1');
              url.searchParams.set('destination', place.label || place.name);
              void Linking.openURL(url.href).catch(() => push('chloe', 'I couldn’t open directions.'));
            }}>
              <Text style={styles.marketPrice}>Directions</Text>
              <Text style={styles.note}>{place.label}</Text>
            </Pressable>
          ))}
          <Text style={styles.note}>Availability, taxes, and fulfillment fees are unverified.</Text>
        </ScrollView>
      </View> : null}
      {welcome ? <Animated.View style={[styles.welcomePanel, {
        opacity: welcomeMotion,
        transform: [{ translateY: welcomeMotion.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
      }]}>
        {welcome.recipe ? <View style={styles.recommendationHeader}>
          {welcome.recipe.image ? <Photo uri={welcome.recipe.image} width={72} style={styles.recommendationPhoto} accessible={false} /> : null}
          <View style={styles.recommendationCopy}>
            <Text accessibilityRole="header" style={styles.welcomeTitle}>{welcome.line}</Text>
            {welcome.recipe.minutes ? <Text style={styles.note}>{welcome.recipe.minutes} min</Text> : null}
            {welcome.recipe.detail ? <Text style={styles.cameraNote}>{welcome.recipe.detail}</Text> : null}
          </View>
        </View> : welcome.line ? <Text style={styles.welcomeTitle}>{welcome.line}</Text> : null}
        {welcome.recipe ? <View style={styles.recommendationActions}>
          {welcome.actions.map((action, index) => <Pressable key={action.label} accessibilityRole="button"
            onPress={() => chooseWelcome(action.run)} style={index === 0 ? styles.recipePrimary : styles.helpButton}>
            <Text style={index === 0 ? styles.cookNextText : styles.note}>{action.label}</Text>
          </Pressable>)}
        </View> : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel="Start with Chloe" contentContainerStyle={styles.actionRail}>
          {welcome.actions.map(action => <Pressable key={action.label} accessibilityRole="button" onPress={() => chooseWelcome(action.run)}
            style={({ pressed }) => [styles.actionTile, styles.welcomeTile, action.label === 'View recipe' && styles.primaryWelcomeTile, pressed && styles.welcomePressed]}>
            <Icon name={action.label === 'Scan my fridge' ? 'camera' : 'arrowUp'} size={16} color={action.label === 'View recipe' ? NIGHT : GOLD} />
            <Text style={action.label === 'View recipe' ? styles.cookNextText : styles.secondaryText}>{action.label}</Text>
          </Pressable>)}
        </ScrollView>
        )}
      </Animated.View> : null}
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
      {note.startsWith('Voice couldn’t connect.') && voiceEngine === 'off' && !micBlocked ? (
        <Text style={styles.voiceFallback} accessibilityLiveRegion="polite">Voice unavailable · Tap the mic to retry</Text>
      ) : null}
      <View style={styles.typeRow}>
        <Pressable accessibilityRole="button" accessibilityLabel="Open Chloe camera options" accessibilityState={{ expanded: cameraChoices }} onPress={() => setCameraChoices(value => !value)} style={styles.composerIcon}>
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
          <Pressable accessibilityRole="button" accessibilityLabel={voiceEngine === 'connecting' ? 'Cancel connection' : playbackBlocked.current ? 'Enable Chloe audio' : micLive ? 'Mute microphone' : realtimeOn ? 'Unmute microphone' : micBlocked ? 'Retry microphone' : phase === 'offline' ? 'Reconnect Chloe' : 'Talk with Chloe'} onPress={onMicPress} style={[styles.composerIcon, micLive && styles.liveMic]}>
            {micLive && !reduce ? <Animated.View pointerEvents="none" style={[styles.micRing, {
              opacity: wave.interpolate({ inputRange: [0, 1], outputRange: [0.25, 0.85] }),
              transform: [{ scale: wave.interpolate({ inputRange: [0, 1], outputRange: [1, 1.16] }) }],
            }]} /> : null}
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
  actionPanel: { backgroundColor: '#211B16', borderColor: '#4A3C2D', borderWidth: 1, borderRadius: 18, padding: 10, marginVertical: 8 },
  cameraChoiceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cameraChoice: { flex: 1, minWidth: 126, padding: 12, gap: 5, borderRadius: 13, backgroundColor: '#332820' },
  welcomePanel: { backgroundColor: '#211B16', borderColor: '#4A3C2D', borderWidth: 1, borderRadius: 18, padding: 12, marginBottom: 8, gap: 10 },
  welcomeTitle: { color: IVORY, fontFamily: 'Fraunces_600SemiBold', fontSize: 25, lineHeight: 31 },
  recommendationHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  recommendationPhoto: { width: 72, height: 72, borderRadius: 12 },
  voiceFallback: { color: MUTED, textAlign: 'right', fontFamily: 'Figtree_500Medium', fontSize: 12, marginBottom: 5 },
  recommendationActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 14 },
  recipePrimary: { minHeight: 44, paddingHorizontal: 16, borderRadius: 12, backgroundColor: '#FFF1D8', justifyContent: 'center' },
  recommendationCopy: { flex: 1, gap: 3 },
  primaryWelcomeTile: { backgroundColor: '#FFF1D8' },
  welcomeTile: { gap: 6, justifyContent: 'space-between' },
  welcomePressed: { backgroundColor: '#493829' },
  actionRail: { gap: 8 },
  actionTile: { width: 148, minHeight: 68, borderRadius: 13, padding: 12, justifyContent: 'center', backgroundColor: '#332820' },
  liveMic: { borderRadius: 24, backgroundColor: '#332820' },
  micRing: { position: 'absolute', width: 38, height: 38, borderRadius: 19, borderWidth: 1, borderColor: GOLD },
  menuButton: { minWidth: 64, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' },
  menu: { alignSelf: 'flex-end', backgroundColor: '#22211E', borderRadius: 12, paddingHorizontal: 14 },
  menuItem: { minHeight: 44, justifyContent: 'center' },
  cookCard: { backgroundColor: '#211B16', borderColor: '#4A3C2D', borderWidth: 1, gap: 8, padding: 16, marginTop: 10, borderRadius: 18 },
  cookProgressLabel: { color: GOLD, fontFamily: 'Figtree_600SemiBold', fontSize: 13 },
  cookProgress: { height: 3, borderRadius: 3, backgroundColor: '#4A3C2D', overflow: 'hidden' },
  cookProgressFill: { height: '100%', backgroundColor: GOLD },
  savedListCard: { backgroundColor: '#211B16', borderColor: '#4A3C2D', borderWidth: 1, gap: 4, padding: 14, borderRadius: 18 },
  cookTitle: { color: IVORY, fontFamily: 'Figtree_700Bold', fontSize: 18 },
  cookInstructions: { maxHeight: 144 },
  cookInstructionText: { fontFamily: 'Figtree_600SemiBold', fontSize: 20, lineHeight: 28, color: IVORY },
  cookNext: { minHeight: 44, paddingHorizontal: 16, borderRadius: 14, marginVertical: 6, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#FFF1D8' },
  cookNextText: { color: '#302218', fontFamily: 'Figtree_700Bold', fontSize: 15 },
  cookTimers: { maxHeight: 46 },
  timer: { color: GOLD, fontFamily: 'Figtree_600SemiBold', lineHeight: 22 },
  voiceBar: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, marginTop: 8, paddingHorizontal: 12, borderRadius: 14, backgroundColor: '#211B16' },
  wave: { flexDirection: 'row', gap: 3, alignItems: 'center', height: 23 },
  waveBar: { width: 3, borderRadius: 2, backgroundColor: GOLD },
  inventoryActions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16 },
  marketPanel: { paddingHorizontal: 14, paddingBottom: 12, backgroundColor: '#211B16', borderColor: '#4A3C2D', borderWidth: 1, borderRadius: 18, marginBottom: 8 },
  marketTitle: { color: IVORY, fontFamily: 'Figtree_700Bold', fontSize: 18, flexShrink: 1 },
  marketAction: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', paddingVertical: 6 },
  marketQuote: { paddingVertical: 9, marginTop: 4, marginBottom: 4, borderTopWidth: 1, borderTopColor: '#4A3C2D', gap: 3 },
  marketProduct: { color: IVORY, fontFamily: 'Figtree_600SemiBold', fontSize: 15, flexShrink: 1 },
  marketPrice: { color: GOLD, fontFamily: 'Figtree_700Bold', fontSize: 15 },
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
  message: { alignSelf: 'flex-start', maxWidth: '94%', gap: 5, paddingHorizontal: 15, paddingVertical: 12, borderRadius: 17, borderTopLeftRadius: 5, backgroundColor: '#211B16', borderWidth: 1, borderColor: '#3D3127' },
  userMessage: { alignSelf: 'flex-end', backgroundColor: '#32291F', borderTopLeftRadius: 17, borderTopRightRadius: 5, borderColor: '#4A3C2D' },
  chloeSpeaker: { color: GOLD },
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
  typeRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 10, paddingHorizontal: 6, borderRadius: 23, borderWidth: 1, borderColor: '#4A3C2D', backgroundColor: '#211B16' },
  input: {
    flex: 1,
    minHeight: 52,
    borderRadius: 16,
    paddingHorizontal: 8,
    color: IVORY,
    fontFamily: 'Figtree_400Regular',
    fontSize: 16,
    backgroundColor: 'transparent',
  },
  send: { width: 44, height: 44, borderRadius: 14, backgroundColor: GOLD, alignItems: 'center', justifyContent: 'center' },
});
