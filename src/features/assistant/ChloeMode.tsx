import { chloeNavigationIntent } from '../../../shared/chloe-navigation.js';
import {ChloeCommerceCard} from '@/features/commerce/ChloeCommerceCard';
import {previewChloeCommerceIntent,runChloeCommerceTurn} from '@/lib/chloeCommerce';
import { voiceCatalogMatches, hostingIntent, hostingRecipeMatches, kitchenProactiveSuggestion } from '../../../shared/chloe-voice-outcomes.js';
import { blockedReason } from '@/lib/safety';
import { dinnerDraftIntent, chooseDinnerDraft, nextDinnerWeekStart, dinnerPreviewEdit } from '../../../shared/chloe-dinner-draft.js';
import { allergyDinnerCheck, allergyDisclosure, captureAllergySession, allergyMealDecision, allergyScopeReply, allergyReviewReply, allergyRecipeIsScreened, allergyListRequest } from '../../../shared/chloe-allergy-session.js';
import { createLocalVoiceStore, executeLocalPreference, localPreferenceIntent, proactiveEnabled } from '../../../shared/chloe-local-preferences.js';
import { useLocalVoiceReminders } from '@/features/assistant/useLocalVoiceReminders';
import { confirmForgetZipAsk, dinnerOnDate, lastTuesdayAsk, lastTuesdayDate } from '../../../shared/chloe-repairs';
import { budgetZipReply } from '../../../shared/chloe-voice-pack';
import { BasketGlance, KitchenGlance } from '@/features/assistant/ChloeBoard';
import { currentCanvasLines } from '../../../shared/chloe-canvas';
import { LiveCameraPreview } from '@/features/cook/LiveCameraPreview';
import { Photo } from '@/kit/Photo';
import { useWindowDimensions } from '@/kit/appWindow';
import { Rise } from '@/kit/Motion';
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
import { acceptTranscript, foreignScriptNoise, normalizeSpokenZip, commandsAfterTranscript, playbackInterruptEvents } from '../../../shared/voice-session-clock.js';
import { transcriptionUpdate } from '../../../shared/chloe-transcription.js';
import { phase3Ask, phase3CreoleAck, phase3CreoleStep, phase3DiscoveryLine, phase3EruLine, phase3MbongoLine, phase3PantryLine, phase3Second, phase3Shortlist } from '../../../shared/chloe-phase3.js';
import { phase4Ask, phase4PhotoAsk, phase4Subject } from '../../../shared/chloe-phase4.js';
import { cookFactsPrompt } from '../../../shared/chloe-cook-facts.js';
import { namedTimerRequest } from '../../../shared/chloe-voice-pack.js';
import { cookFollowUp, foodTalk, interpretCookingRequest } from '../../../shared/cooking-intent.js';
import {
  mealDecision,
  mealFamily,
  mealKitchenAside,
  mealPlanningIntent,
  mealRecommendationLine,
  mealTaskOptions,
  selectMealOption,
  mealTaskAllowsPreview,
  mealTaskCardMatches,
  effectiveMealTask,
  welcomeKitchenLine,
} from '../../../shared/chloe-meal-task.js';
import { resolvePublicRecipe } from '@/lib/resolveRecipe';
import { chloePhotoSubject } from '../../../shared/chloe-photo-intent';
import { declaredMeal, chloeRecipeRequest, contextualGrocerySave, drivingIntent, groceryReadback, groceryReadbackIntent, soupContextConflict, ingredientQuestion, namedGroceryRequest, namedIngredientRequest, retailerRequest, selectedDishName } from '../../../shared/chloe-grocery-intent';
import { askedForZip, buyTwoQuestion, buyTwoReply, couponFollowUp, groceryPriceIntent, groceryPriceFoods, groceryPriceIngredient, groceryPriceItems, groceryPriceSpeech, validZip, zipRememberIntent } from '../../../shared/grocery-prices';
import { couponPrice, couponQuantityLabel, couponWhen } from '../../../shared/coupon-terms.js';
import { mealDealIntent, openingLine, reduceMealSearch } from '../../../shared/meal-basket';
import { catalogLine, conciergeAsk } from '../../../shared/chloe-concierge.js';
import { japaneseLunchRecipes } from '../../../shared/chloe-repairs.js';
import { isMealSide } from '../../../shared/catalog-search.js';
import { MeetChloe } from '@/features/assistant/MeetChloe';
import { searchPublishedCatalog } from '@/lib/catalog';
import { MealSearchPanel, type MealPanel } from '@/features/assistant/MealSearchPanel';
import { readMealEvents } from '@/lib/mealSearch';
import { composeGrocerySpeech } from '../../../shared/grocery-compare';
import { diningIntent } from '../../../shared/dining-intent';
import { convertForDisplay } from '../../../shared/units';
import { useUnitSystem } from '@/lib/units';
import { groceryOrderIntent, groceryOrderSpeech, krogerMatchedItemSpeech, shouldOpenKrogerReview } from '../../../shared/grocery-order';
import { amountLabel } from '../../../shared/quantity-display';
import { applyStatement, parseQuickAdd, parseStatement } from '@/lib/pantry';
import { createLiveReplyQueue } from '../../../shared/live-reply-queue';
import { conversationInventory, inventoryCorrections, restoreInventoryCorrections, pantryMealBrief, inventoryIntent, inventoryStatus, clarifiedStockItem, stockQuestion, stockAnswer, adjacentPantryDecision, stockHistoryQuestion, stockHistoryAnswer, pantryContext, savedInventoryReply, spokenPantryStatement } from '../../../shared/chloe-inventory';
import { completedPlan, cookHref, pendingPlanMeals } from '../../../shared/cook-flow';
import { chloeOpening, cookReturnIntent, cookingHistoryReply, cookingMemoryIntent, cookingStepReply, suggestionPreference } from '../../../shared/chloe-return';
import { chefMemory } from '@/lib/chefMemory';
import { cookSync } from '@/lib/cookSync';
import { AddGroceries } from '@/features/pantry/AddGroceries';
import { resolveCookDish } from '../../../shared/world';
import { foodKey, pantryReadiness, recipeForServings, sameFood, type PantryReview } from '../../../shared/pantry-match';
import { parseWeekPlanSave } from '@/lib/chloePlan';
import { draftVoiceWeek, readVoiceWeek, saveVoiceWeek, budgetDinnerIds, suggestVoiceWeek, type WeekDraft } from '@/lib/weekVoice';
import { addToPlan, isoDay, startOf, type Meal, type Week } from '@/lib/plan';
import { useExpiryAlerts } from '@/features/assistant/useExpiryAlerts';
import { useDinnerPlan } from '@/features/assistant/useDinnerPlan';
import { pickPhoto } from '@/lib/photo';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { usePathname, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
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
import { speakEnglish, stopEnglishVoice } from '@/lib/englishVoice';
import { useReduceMotion } from '@/kit/useReduceMotion';
import { useTheme } from '@/theme/ThemeProvider';
import type { ThemeColors } from '@/theme/tokens';
import { requestJson } from '@/lib/http';
import { emptyKitchenAsk, extraGuestsAsk, lowStockAsk, lowStockReply, orderStatusAsk, partyAsk, peopleAnswer, repeatReplyAsk, stretchedDinnerReply, zipAnswer } from '../../../shared/chloe-asks.js';
import { orderReply } from '../../../shared/order-states.js';
import { budgetDinnerIntent, budgetGroceryItems } from '../../../shared/budget-dinners.js';
import { kitchen, type CookOutcome, type CookSession, type PantryItem, type SavedGroceryList } from '@/lib/kitchen';
import { getApiUrl } from '@/utils/api';
import { writtenRecipeById, writtenRecipeFor } from '@/lib/catalog';
import { requestedVersionMiss } from '../../../shared/dish-version.js';
import { chefApi, type Recipe } from '@/lib/chefApi';
import { createVoiceTransport } from '@/lib/voiceTransport';
import type { VoiceTransport } from '@/lib/voiceTypes';
import { carryOut, makeLiveHandlers, readPantryExpiries, type PendingAsk } from '@/features/voice/liveToolBridge';
import { completedVoiceCalls, runLiveTool, toolReplyEvents } from '../../../shared/live-tools';
import { clarifyingQuestion, emptyChloeSession, mergeChloeSession, beginChloeTurn, chloeTurnMatches, singleNamedTimerIntent, pendingMealGroceryRequest, shouldOfferAllergyAsk } from '../../../shared/chloe-session.js';
import { wantsStudioRecording } from '../../../shared/studio-facts';
import { foodSafetyReply, resumeAfterDisconnect, returnFromAside, spokenGreetingContext, steakSaltMeasure, toolFailureReply, topicAside } from '../../../shared/chloe-production.js';
import { GREETING, hungerBanterLine, categoryIdeasLine, chefLine, clarifyHearOrEatLine, isCasualHello, isEmergencyTalk, isFakeHearDish, isMicCheck, isSeriousTalk, isSocialConversation, mealIdeasLine, spiceComfortCraving, spiceComfortCatalog, spiceComfortLine, micCheckLine, naturalGreeting, seriousLine, splitMicCheckRequest } from '../../../shared/chef-voice.js';
import { advanceCookGuide, confirmedGuideUpdate, restoreCookGuide } from '../../../shared/cook-guide.js';
import { LANGUAGE_NAMES, languageAsk, languageNotice, readAloud, soundsForeign } from '../../../shared/chloe-language.js';
import { useWakeLock } from '@/lib/wakeLock';
import {
  DECIDE_PROMPT,
  decideAskCuisineLine,
  decideAskGuestsLine,
  decideAskMealLine,
  decideAskTimeLine,
  interpretChefChatTurn,
  isUndecidedCookAsk,
  isSessionControl,
} from '../../../shared/chef-turn.js';
import { confirmsSingleInstruction } from '../../../shared/chloe-cook-progress.js';
import { admitChloeAudio, isLikelyTtsEcho, isChloeBackchannel, canDispatchRecipeLookup, chloePantryStatement, groceryFollowUp, isUseFirstAsk } from '../../../shared/chloe-voice-gate.js';
import { needsTrustedStage1Lookup, pendingConfirmIntent, voiceTurnRoute } from '../../../shared/chloe-voice-stage1.js';
import { activeCookRecall, asksCurrentStep, cookHowReply, cutQuestion, deniedKitchenScene, dishNamedIn, embeddedStepCoach, inventedKitchenCaption, isBareStop, isSpeechStop, nearestStoreAsk } from '../../../shared/chloe-turn-repair.js';
import { applyShopList, commerceBlock, shopUtterance } from '../../../shared/chloe-shop-list.js';
import { IntelligenceSphere } from './IntelligenceSphere';
import { Waveform } from '@/kit/Waveform';

type BudgetRequest = NonNullable<ReturnType<typeof budgetDinnerIntent>>;
type WeekRequest = NonNullable<ReturnType<typeof dinnerDraftIntent>>;
type BudgetPlan = { servings: number; speech: string; unpriced: string[]; recipes: { id: string; title: string; minutes?: number; cuisine?: string; image?: string }[]; lines: { need: string; packages: number; size: string; counted: boolean }[] };
type VoicePhase = 'idle' | 'listening' | 'thinking' | 'speaking' | 'paused' | 'camera' | 'offline';
type Line = { id: number; role: 'user' | 'chloe'; text: string; at?: string };
const THREAD_KEY = 'cuisine.chloe.mode.thread.v1';
const HISTORY_LIMIT = 40;
/** Drops during one cook. A heard turn resets the count. */
const VOICE_RECONNECTS = 8;
const TRANSCRIPT_LIMIT = 120;
const SESSION_KEY = 'cuisine.chloe.mode.session.v1';
/** Voice uses the selected appearance, including result cards and typed conversation. */
function voiceColors(colors: ThemeColors) { return { NIGHT: colors.text, IVORY: colors.text, MUTED: colors.textMuted, GOLD: colors.accent, OLIVE: colors.accent, LIME: colors.accentFill, SIGNAL: colors.accentFill, CARD: colors.surface, LINE: colors.line }; }
const BLOCKED_MIC_REPLY = 'I got your text. Your microphone is blocked, but we can keep chatting here.';
const WAVE_HEIGHTS = [0.28, 0.48, 0.72, 0.95, 0.62, 0.88, 0.4, 0.7, 0.52, 0.82, 0.35, 0.6];
const ASK_LINE: Record<string, string> = {
  'Save missing ingredients': 'Only what this dish still needs.',
  'Check recipe ingredients': 'What this dish uses.',
  'Find a recipe': 'A dish you can cook.',
  'Find deals': 'Prices we can actually check.',
  'Cook with what I have': 'Meals from the food already here.',
  'Make a grocery list': 'Items and amounts, then you confirm.',
  'Plan dinners': 'A few ideas for the week.',
  'Check my pantry': 'What is saved in My Kitchen.',
  'Use food before it expires': 'What to cook first.',
  'Record a recipe': 'Opens the recorder.',
  'What I saved': 'What I have already done.',
  'Look at what I’m cooking': 'A photo, only if you choose.',
  'Show my week': 'The meals on your calendar.',
  'Surprise me': 'I’ll choose one.',
  'Write a recipe': 'A dish that isn’t in the catalog.',
  'Friends are coming': 'I’ll ask how many.',
  'My saved recipes': 'Opens what you’ve saved.',
  'Message someone': 'I’ll ask who. Nothing sends until you confirm.',
  'Time dinner': 'I’ll ask what time you want to eat.',
  'Scan my fridge': 'What’s in the fridge, from a photo.',
};

function openExternal(url: string) {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const opened = window.open(url, '_blank', 'noopener,noreferrer');
    if (opened) return true;
  }
  return false;
}

function couponSourceLabel(url = '') {
  if (/weeklyad/i.test(url)) return 'Weekly ad';
  if (/coupons/i.test(url)) return 'Digital coupons';
  if (/\/stores\//i.test(url)) return 'Store page';
  if (/flipp/i.test(url)) return 'Flyer search';
  return 'Source';
}

/**
 * Immersive full-screen Chloe Mode, storyboard voice experience.
 * Preserves return route; does not destroy conversation on Back.
 */
function Hairline({ expanded, reduce, wave }: { expanded: boolean; reduce: boolean; wave: Animated.Value }) {
  const { colors } = useTheme();
  const styles = React.useMemo(()=>createVoiceStyles(colors),[colors]);
  const scale = reduce ? 1 : wave.interpolate({ inputRange: [0, 1], outputRange: expanded ? [1.2, 1.7] : [0.94, 1.06] });
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.hairWrap}>
      <Animated.View style={[styles.hair, { transform: [{ scaleX: scale }] }]} />
    </View>
  );
}

export function ChloeMode({ accountId }: { accountId?: string }) {
  const { colors, scheme } = useTheme();
  const { NIGHT, IVORY, MUTED, GOLD } = voiceColors(colors);
  const styles = React.useMemo(()=>createVoiceStyles(colors),[colors]);
  const dinner = useDinnerPlan(accountId);
  const threadKey = accountId ? `${THREAD_KEY}.${accountId}` : THREAD_KEY + '.guest.v2';
  const sessionKey = accountId ? `${SESSION_KEY}.${accountId}` : SESSION_KEY + '.guest.v2';
  const suggestionKey = sessionKey + '.welcomeSuggestions';
  useExpiryAlerts(accountId, suggestionKey);
  useLocalVoiceReminders(accountId);
  const localPreferencePending = useRef<any>(null);
  const localPreferenceStore = React.useMemo(() => createLocalVoiceStore(AsyncStorage, accountId), [accountId]);
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height: canvasHeight } = useWindowDimensions();
  const reduce = useReduceMotion();
  const [open, setOpen] = useState(false);
  const idlePrompts = ['“What can I make with eggs and spinach?”', '“I need dinner for two.”', '“What’s the next step?”'];
  useEffect(() => {
    if (!open || reduce) return undefined;
    const timer = setInterval(() => setIdlePrompt((value) => (value + 1) % idlePrompts.length), 5000);
    return () => clearInterval(timer);
  }, [open, reduce, idlePrompts.length]);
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
  const [chatOpen, setChatOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [meetOpen, setMeetOpen] = useState(false);
  const [idlePrompt, setIdlePrompt] = useState(0);
  const [welcome, setWelcome] = useState<{ line: string; recipe?: { image?: string; minutes?: number; detail?: string; reply?: string }; cards?: { id: string; title: string; minutes?: number; servings?: number; detail: string; image?: string }[]; actions: { label: string; run: () => void }[] } | null>(null);
  const settlingCook = useRef(false);
  const welcomeVersion = useRef(0);
  const [inventoryActions, setInventoryActions] = useState(false);
  const [fridgeScan, setFridgeScan] = useState<PantryItem[] | null>(null);
  const [kitchenGlance, setKitchenGlance] = useState<PantryItem[] | null>(null);
  const [historyQuery, setHistoryQuery] = useState('');
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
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
  const playbackStartedAt = useRef(0);
  const voiceRetried = useRef(false);
  const speechDeadline = useRef(voiceDeadline());
  const preparedVoiceReply = useRef<{ turn: number; text: string } | null>(null);
  const ownedVoice = useRef<{ turn: number; text: string } | null>(null);
  const dropModelCaption = useRef(false);
  const roomSpeech = useRef({ awaiting: false, earlierPlayback: false, responseStartedForSpeech: false, clientCut: false, providerCut: false });
  const playingLine = useRef('');
  const lastCoached = useRef('');
  const playbackDeadline = useRef(voiceDeadline());
  const playbackTurn = useRef(-1);
  const reconnects = useRef(0);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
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
  const [mealPanel, setMealPanel] = useState<MealPanel | null>(null);
  useEffect(() => {
    if (!__DEV__) return undefined;
    const host = globalThis as { __cuisineMealPanel?: (panel: MealPanel | null) => void };
    host.__cuisineMealPanel = setMealPanel;
    return () => { delete host.__cuisineMealPanel; };
  }, []);
  const mealAbort = useRef<AbortController | null>(null);
  const mealRequest = useRef(0);
  const [priceDetails, setPriceDetails] = useState<{
    zip: string;
    quantityOffer?: { regular?: number; offer?: { retailer: string; product: string; dealNote: string } };
    quotes: { store?: string; url?: string; flyer?: boolean; evidence?: 'local' | 'online' | 'link' | 'failed'; item?: string; product?: string; size?: string; amount?: number; regular?: number; advertisedPromo?: number; purchase?: { packages: number; total: number; unitCost: number; unit: string; surplus?: { amount: number; unit: string } | null } }[];
    places?: { id: string; name: string; label?: string }[];
    baskets: { complete: boolean; store: string; subtotal: number; missing: string[] }[];
  } | null>(null);
  const [couponDetails, setCouponDetails] = useState<{
    item?: string; retailer?: string; zip?: string; verified?: boolean; ambiguous?: boolean; checkedAt?: string;
    branch?: { name?: string; street?: string; city?: string; postalCode?: string; url?: string } | null;
    checked?: { url?: string; source?: string; status?: number }[];
    offer?: { product?: string; dealNote?: string; minQuantity?: number | null; validFrom?: string; validTo?: string; link?: string; image?: string; loyalty?: string; size?: string; advertisedPrice?: number; retailer?: string } | null;
    offers?: { product?: string; dealNote?: string; minQuantity?: number | null; validFrom?: string; validTo?: string; link?: string; image?: string; loyalty?: string; size?: string; advertisedPrice?: number; retailer?: string }[];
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
  const phase4Task = useRef('');
  const phase4Draft = useRef<{ id: string; before: string; items: { name: string; amount: string; unit: string; location: string }[] } | null>(null);
  const [pantryDraft, renderPantryDraft] = useState<PantryDraft | null>(null);
  const pantrySaving = useRef(false);
  const useFirstPick = useRef<{ id: string; servings?: number } | null>(null);
  const setPantryDraft = (draft: PantryDraft | null) => {
    pantryDraftRef.current = draft;
    renderPantryDraft(draft);
  };
  const [busy, setBusy] = useState(false);
  const [commerceCardOpen,setCommerceCardOpen]=useState(false);
  useEffect(()=>setCommerceCardOpen(false),[accountId]);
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
  // One language for the whole conversation. It changes only when the cook plainly asks, never because of
  // a dish, a transcript or an old turn, and every new visit starts in English.
  const replyLanguage = useRef<'en' | 'fr' | 'ht'>('en');
  const spokenInstructions = (instructions: string) => `Answer in ${replyLanguage.current === 'en' ? 'English' : LANGUAGE_NAMES[replyLanguage.current]}. Do not mention language. You cannot see the kitchen. ${instructions}`;
  // Words spoken so far in each live reply, to stop one that drifts out of English.
  const replyWords = useRef(new Map<string, string>());
  const languageFixedTurn = useRef(-1);
  /** Device ZIP only after the cook said yes to remember. Empty means ask again. */
  const preferredZipRef = useRef('');
  // Read ingredient amounts in the cook’s chosen units, like the recipe page.
  const [unitSystem] = useUnitSystem();
  /** Chloe asked for a ZIP to list nearby retailers; a bare ZIP answers that question. */
  const nearbyZipPending = useRef(false);
  const zipRemovalRef = useRef<string | null>(null);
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
  const asksRef = useRef<{ label: string; request: string }[]>([]);
  const askOpacityA = useRef(new Animated.Value(1)).current;
  const askOpacityB = useRef(new Animated.Value(0)).current;
  const askLiftA = useRef(new Animated.Value(0)).current;
  const askLiftB = useRef(new Animated.Value(12)).current;
  const askIndexA = useRef(0);
  const askIndexB = useRef(1);
  const askVisible = useRef<'a' | 'b'>('a');
  const askHold = useRef(false);
  const askSwapping = useRef(false);
  const [, setAskFrame] = useState(0);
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
  // A sleeping screen stops the microphone and drops the call, so stay awake while she is connecting,
  // listening or talking. Pausing or closing Chloe lets the screen sleep normally again.
  useWakeLock(open && phase !== 'paused' && (voiceEngine !== 'off' || phase === 'listening' || phase === 'thinking' || phase === 'speaking'));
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
      replyLanguage: replyLanguage.current,
      cuisine: sessionRef.current.lastTurn?.constraints?.countryName || sessionRef.current.lastTurn?.cuisine || '',
      history: [...(entry.current.history || []), ...linesRef.current.map(({ role, text }) => ({
        role: role === 'chloe' ? 'assistant' as const : 'user' as const,
        text: text.slice(0, 900),
      }))].filter(({ text }) => replyLanguage.current !== 'en' || !soundsForeign(text)).slice(-HISTORY_LIMIT),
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
      const draft = await draftVoiceWeek(args.recipes as Parameters<typeof draftVoiceWeek>[0], args.save_recipes === 'yes', typeof args.start === 'string' ? args.start : '');
      if (epoch !== opening.current) return { ok: false, error: 'The plan preview is no longer active.' };
      weekDraftRef.current = draft;
      setWeekDraft(draft);
      return { ok: true, status: 'awaiting_cook_confirmation', meals: draft.placements.map((item) => ({
        title: item.recipe.title, date: item.date, meal: item.meal, servings: item.cookFor, replaces: item.replaces,
      })), grocery_changes: draft.changes };
    } catch (problem) { return { ok: false, error: problem instanceof Error ? problem.message : 'Could not prepare this week.' }; }
  };

  const saveWeekDraft = async (spoken = false) => {
    const weekDraft = weekDraftRef.current;
    if (!weekDraft || savingWeek.current) return { ok: false as const, error: weekDraft ? 'The plan is already saving.' : 'The week preview was not ready.' };
    if (sessionRef.current.constraints?.driving) { replyWithRecipeFacts('I’ll wait until you say you are parked before saving this meal plan.', spoken); return {ok:false as const,error:'Wait until parked.'}; }
    const epoch = opening.current;
    savingWeek.current = true;
    try {
      const result = await saveVoiceWeek(weekDraft);
      const readback = await readVoiceWeek();
      if (!weekDraft.placements.every(p => readback.meals.some(meal => meal.recipe_id === p.recipe.id && meal.date === p.date && meal.meal === p.meal && Number(meal.servings) === p.cookFor))) throw Error('I couldn’t confirm all meals in the saved calendar. Open Plan Week to review the current record.');
      if (epoch !== opening.current) return { ok: false as const, error: 'Chloe closed before the plan saved.' };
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
      weekDraftRef.current = null;
      setWeekDraft(null);
      return { ok: true as const, grocery: result.grocery };
    } catch (problem) {
      const error = problem instanceof Error ? problem.message : 'Could not save your week.';
      if (epoch === opening.current) setNote(error);
      return { ok: false as const, error };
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
  const weatherLocation = useRef<{ epoch: number; zip: string } | null>(null);
  const openRequestedStore = (draft: object, id: string) => {
    const next = retailerAfterReview.current;
    if (next?.draft !== draft || !id) return;
    retailerAfterReview.current = null;
    closeMode('/cookbook/shopping?list=' + encodeURIComponent(id) + '&store=' + encodeURIComponent(next.store));
  };
  const saveDictation = async (list: SavedGroceryList, spoken: boolean) => {
    if (savingDictation.current) return;
    if (sessionRef.current.constraints?.driving) { replyWithRecipeFacts('I’ll keep this draft and wait until you say you are parked before saving.', spoken); return; }
    const epoch = opening.current;
    savingDictation.current = true;
    try {
      await kitchen.saveGroceryList(list);
      const readback = (await kitchen.groceryLists()).find(item => item.id === list.id);
      if (!readback || JSON.stringify(readback.items.map(item => [item.name, item.amount, item.done])) !== JSON.stringify(list.items.map(item => [item.name, item.amount, item.done]))) throw new Error('The saved list could not be read back.');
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
  const showcaseActions = () => {
    const actions = chloeActions({
      groceryDraft: Boolean(dictatedDraftRef.current || pendingAskRef.current?.name === 'update_shopping_list'),
      recipe: Boolean(entry.current.recipeId || sessionRef.current.activeRecipeId),
      savedList: Boolean(savedListRef.current),
      otherDraft: Boolean(pendingAskRef.current || sessionRef.current.pendingMessage),
      message: Boolean(messageDraftRef.current), week: Boolean(weekDraftRef.current), pantry: Boolean(pantryDraftRef.current),
    });
    const home = actions.some((action) => action.label === 'Find a recipe');
    const seen = new Set<string>();
    return (home ? [...actions, { label: 'Scan my fridge', request: '' }] : actions).filter((action) => {
      if (seen.has(action.label)) return false;
      seen.add(action.label);
      return true;
    });
  };
  const availableActions = () => chloeActions({
    groceryDraft: Boolean(dictatedDraftRef.current || pendingAskRef.current?.name === 'update_shopping_list'),
    recipe: Boolean(entry.current.recipeId || sessionRef.current.activeRecipeId),
    savedList: Boolean(savedListRef.current),
    otherDraft: Boolean(pendingAskRef.current || sessionRef.current.pendingMessage),
    message: Boolean(messageDraftRef.current), week: Boolean(weekDraftRef.current), pantry: Boolean(pantryDraftRef.current),
  });
  const productionTurn = async (message: string, spoken: boolean) => {
    const weatherId = ++weatherTurnId.current;
    const epoch = opening.current;
    if (cookingMemoryIntent(message) === 'current-step') return false;
    const travelStatus = drivingIntent(message);
    if (travelStatus) sessionRef.current = mergeChloeSession(sessionRef.current, { constraints: { driving: travelStatus === 'driving' } });
    if (travelStatus === 'driving' && /\b(?:grocery|shopping) list\b/i.test(message)) {
      push('user', message);
      replyWithRecipeFacts(dictatedDraftRef.current
        ? 'Your existing grocery draft is still here. I will wait to change or save it until you say you are parked.'
        : 'You are driving, so I will not open a visual review or claim a list is saved. Tell me when you are parked and we can prepare it.', spoken);
      return true;
    }
    const dining = diningIntent(message);
    if (dining && !sessionRef.current.constraints?.driving) {
      push('user', message);
      const params = new URLSearchParams({ q: dining.query, area: dining.area, mode: dining.mode });
      closeMode('/home/dining?' + params.toString());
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
    // Talking through a recipe without opening Cook mode: “next step”, “previous step”, “repeat that”, “step 3”.
    const walk = !entry.current.getCookView?.() && sessionRef.current.activeRecipeId && sessionRef.current.activeStep != null
      ? message.trim().toLowerCase().replace(/^(?:ok(?:ay)?|alright|great|done)[,.! ]+/, '').replace(/[.!?]+$/, '') : '';
    const walkTo = !walk ? null
      : /^(?:(?:what'?s|what is) )?(?:the )?next(?: step| one)?(?: please)?$|^(?:then what|what now|what do i do next|i'?m done with (?:that|this) step)$/.test(walk) ? 1
      : /^(?:go back|(?:the )?previous step|(?:the )?last step|back one step)$/.test(walk) ? -1
      : /^(?:repeat(?: that| the step| this step)?|say that again|what was that step)$/.test(walk) ? 0
      : (() => { const n = walk.match(/^(?:go to |read )?step (\d{1,2})$/)?.[1]; return n ? { to: Number(n) - 1 } : null; })();
    if (walkTo !== null) {
      push('user', message);
      const current = Number(sessionRef.current.activeStep) || 0;
      const known = await chefApi.recipe(sessionRef.current.activeRecipeId).catch(() => null);
      const recipe = known?.recipe;
      const steps = recipe?.steps?.length || 0;
      const target = typeof walkTo === 'number' ? current + walkTo : walkTo.to;
      if (!recipe || !steps) replyWithRecipeFacts('I couldn’t load the written steps just now. Open the recipe card to keep going.', spoken);
      else if (target >= steps) replyWithRecipeFacts(`That was the last step of ${recipe.title}. Enjoy it.`, spoken);
      else if (target < 0) replyWithRecipeFacts(cookHowReply(recipe, { howTo: true, servings: sessionRef.current.activeServings || undefined, stepIndex: 0 }) + ' This is the first step.', spoken);
      else {
        sessionRef.current.activeStep = target;
        replyWithRecipeFacts(cookHowReply(recipe, { howTo: true, servings: sessionRef.current.activeServings || undefined, stepIndex: target }), spoken);
      }
      return true;
    }
    const singleTimer=singleNamedTimerIntent(message);
    if(singleTimer){
      push('user',message);
      if(singleTimer.kind==='ask'){replyWithRecipeFacts('How long should the timer run?',spoken);return true;}
      // “Cancel the timer” / “How much time is left?” with one timer running means that timer.
      if(singleTimer.kind!=='start'&&singleTimer.label==='Kitchen'){
        const plan=await dinner.run('get_dinner_plan',{});
        const running=plan.ok?plan.timers.filter(timer=>timer.secondsLeft>0):[];
        if(!running.some(timer=>timer.label.toLowerCase()==='kitchen')&&running.length===1)singleTimer.label=running[0].label;
      }
      const action=singleTimer.kind==='start'?'start_dinner_timer':singleTimer.kind==='cancel'?'cancel_dinner_timer':'get_dinner_plan';
      const result=await dinner.run(action,singleTimer.kind==='start'?{label:singleTimer.label,seconds:singleTimer.seconds}:singleTimer.kind==='cancel'?{label:singleTimer.label}:{});
      if(!result.ok){replyWithRecipeFacts(result.error||'The timer could not be verified.',spoken);return true;}
      const found=result.timers.find(timer=>timer.label.toLowerCase()===singleTimer.label.toLowerCase());
      if(singleTimer.kind==='start'){replyWithRecipeFacts(found?`${singleTimer.label} timer started for ${singleTimer.seconds/60>=1?`${Math.floor(singleTimer.seconds/60)} minutes${singleTimer.seconds%60?` and ${singleTimer.seconds%60} seconds`:''}`:`${singleTimer.seconds} seconds`}.`:'I couldn’t confirm that timer was started.',spoken);}
      else if(singleTimer.kind==='read'){replyWithRecipeFacts(found?`${singleTimer.label} timer: ${Math.floor(found.secondsLeft/60)} minutes and ${found.secondsLeft%60} seconds left.`:`I couldn’t find a ${singleTimer.label} timer.`,spoken);}
      else {replyWithRecipeFacts(!found?`${singleTimer.label} timer canceled. ${result.timers.filter(timer=>timer.secondsLeft>0).map(timer=>timer.label).join(', ')||'No other'} ${result.timers.some(timer=>timer.secondsLeft>0)?'timer(s) still running.':'running timers.'}`:`I couldn’t confirm cancellation of the ${singleTimer.label} timer.`,spoken);}
      sessionRef.current=mergeChloeSession(sessionRef.current,{lastTurn:{...(sessionRef.current.lastTurn||{}),dinnerPlan:dinner.getPlan()}});
      return true;
    }
    const timerRequest = namedTimerRequest(message);
    if (timerRequest?.start?.every((timer) => Number.isFinite(timer.seconds))) {
      push('user', message);
      const started: string[] = [];
      let failure = '';
      for (const timer of timerRequest.start) {
        const result = await dinner.run('start_dinner_timer', { label: timer.label, seconds: timer.seconds });
        if (!result?.ok) { failure = result?.error || `I couldn’t start the ${timer.label} timer.`; break; }
        started.push(timer.label);
      }
      sessionRef.current.lastTurn = { ...(sessionRef.current.lastTurn || {}), kind: sessionRef.current.lastTurn?.kind || 'timers', dinnerPlan: dinner.getPlan() };
      replyWithRecipeFacts(failure || `The timer service has the ${started.join(' and ')} timers.`, spoken);
      return true;
    }
    if (timerRequest?.start) {
      push('user', message);
      replyWithRecipeFacts('How many minutes should each timer run? I won’t start either until I have a time.', spoken);
      return true;
    }
    if (timerRequest?.cancel) {
      push('user', message);
      const result = await dinner.run('cancel_dinner_timer', { label: timerRequest.cancel });
      const rice = result.ok && result.timers.some(timer => /rice/i.test(timer.label));
      sessionRef.current.lastTurn = { ...(sessionRef.current.lastTurn || {}), kind: sessionRef.current.lastTurn?.kind || 'timers', dinnerPlan: dinner.getPlan() };
      replyWithRecipeFacts(result?.ok ? `The ${timerRequest.cancel} timer is canceled.${rice ? ' The rice timer is still running.' : ''}` : (result?.error || `I couldn’t cancel the ${timerRequest.cancel} timer.`), spoken);
      return true;
    }
    if (spiceComfortCraving(message)) {
      push('user', message);
      const turn = voiceTurn.current;
      try {
        const [found, life] = await Promise.all([searchPublishedCatalog({q:'spicy'}, 0, '', 12), kitchen.life()]);
        if (epoch !== opening.current || turn !== voiceTurn.current) return true;
        const recipes = spiceComfortCatalog(found.recipes).filter(recipe => !blockedReason(recipe, life)).slice(0,3);
        if (recipes.length) showPhaseCards(recipes);
        replyWithRecipeFacts(spiceComfortLine(recipes), spoken);
      } catch {
        if (epoch === opening.current && turn === voiceTurn.current) replyWithRecipeFacts(spiceComfortLine(), spoken);
      }
      return true;
    }
    const dinnerRequest = answeredWeek.current || dinnerDraftIntent(message);
    if (dinnerRequest) {
      push('user', message);
      const turn = voiceTurn.current;
      if (sessionRef.current.constraints?.driving) { replyWithRecipeFacts('I’ll prepare that week when you are parked.', spoken); return true; }
      if (weekDraftRef.current) { replyWithRecipeFacts('There is a week draft waiting for your review. Save or discard it first.', spoken); return true; }
      if (!dinnerRequest.servings) { lifePending.current = { kind: 'week', request: dinnerRequest }; replyWithRecipeFacts('How many people should each dinner serve? Nothing has been saved.', spoken); return true; }
      try {
        const [currentWeek, candidates, quick] = await Promise.all([readVoiceWeek(), suggestVoiceWeek('any', 'dinner', accountId), dinnerRequest.busyDays?.length ? suggestVoiceWeek('any', 'dinner', accountId, { maxMinutes: 30 }) : Promise.resolve({ recipes: [] })]);
        if (epoch !== opening.current || turn !== voiceTurn.current) return true;
        const nextStart = dinnerRequest.week === 'next' ? nextDinnerWeekStart(currentWeek.today) : '';
        if (dinnerRequest.week === 'next' && !nextStart) { replyWithRecipeFacts('I couldn’t confirm next week’s dates.', spoken); return true; }
        // The existing calendar stores one active week. Never replace a nonempty different week silently.
        if (nextStart && currentWeek.start !== nextStart && currentWeek.meals.length) { replyWithRecipeFacts('Your current calendar already has meals. I won’t overwrite it to plan a different week. Open Plan Week to review the current calendar first.', spoken); return true; }
        const week = nextStart && currentWeek.start !== nextStart ? { ...currentWeek, start: nextStart, meals: [] } : currentWeek;
        const choices = [...new Map([...candidates.recipes, ...quick.recipes].map(recipe => [recipe.id, recipe])).values()];
        const selected = chooseDinnerDraft(dinnerRequest, week, choices);
        if (!selected.ok || !selected.recipes) { replyWithRecipeFacts(selected.error || 'Could not prepare the week.', spoken); return true; }
        const result = await weekAction('draft_week_meals', { recipes: selected.recipes, save_recipes: 'no', start: nextStart });
        if (epoch !== opening.current || turn !== voiceTurn.current) return true;
        if (!result.ok || !('meals' in result) || !result.meals || result.meals.length !== selected.recipes.length) {
          replyWithRecipeFacts(('error' in result && result.error) || 'The week preview could not be verified.', spoken); return true;
        }
        const titles = result.meals.map(meal => meal.title).join(', ');
        replyWithRecipeFacts(`Your ${selected.recipes.length} dinners for ${dinnerRequest.servings} are ready to review${nextStart ? ` for the week starting ${nextStart}` : ''}: ${titles}. Nothing has been saved. ${dinnerRequest.budget ? 'I have not verified store prices against your $' + dinnerRequest.budget + ' budget. ' : ''}Choose Apply plan or say “save week” if you want to apply the preview.`, spoken);
      } catch {
        if (epoch === opening.current && turn === voiceTurn.current) replyWithRecipeFacts('I couldn’t verify the published recipes or dates for that plan. Nothing was saved.', spoken);
      }
      return true;
    }
    const host = hostingIntent(message, sessionRef.current.constraints?.hosting || null);
    if (host) {
      push('user', message);
      sessionRef.current = mergeChloeSession(sessionRef.current, { constraints: { hosting: host.state } });
      if (host.kind !== 'menu') { replyWithRecipeFacts(host.line, spoken); return true; }
      if (sessionRef.current.constraints?.driving) {
        replyWithRecipeFacts(`I’ll keep dinner for ${host.state.guests} and the ${host.state.minutes}-minute limit in mind. We can choose a recipe and review prices when you are parked.`, spoken); return true;
      }
      const turn = voiceTurn.current;
      try {
        const [found, life, remembered] = await Promise.all([
          searchPublishedCatalog({meal:'dinner', time:host.state.minutes, diet:host.state.diet, avoid:(host.state.avoid || []).join(',')},0,'',24),
          kitchen.life(), host.state.useSavedZip ? kitchen.groceryZip() : Promise.resolve(null),
        ]);
        if (epoch !== opening.current || turn !== voiceTurn.current) return true;
        if (remembered?.zip) host.state.zip = remembered.zip;
        sessionRef.current = mergeChloeSession(sessionRef.current, { constraints: { hosting: host.state } });
        const matches = hostingRecipeMatches(host.state,found.recipes || []).filter(recipe => !blockedReason(recipe,life)).slice(0,3);
        if(matches.length) showPhaseCards(matches, host.state.guests || undefined);
        const count = host.state.guests ? `Dinner for ${host.state.guests}` : 'Dinner';
        const constraints = [host.state.diet, ...(host.state.avoid || []).map(a=>a==='milk'?'dairy excluded':a+' excluded')].filter(Boolean);
        const budget = host.state.budget ? ` I have not verified local prices against $${host.state.budget}.` : '';
        const next = host.state.zip ? ` I can compare ${host.state.stores?.join(' and ') || 'supported stores'} in ZIP ${host.state.zip} after you choose the dish.` : ' What ZIP code should I use when you’re ready to compare prices?';
        replyWithRecipeFacts(matches.length ? `${count}: ${matches.map(r=>r.title).join(', ')} fit the ${host.state.minutes}-minute limit${constraints.length?' with '+constraints.join(', '):''}. Choose one to open its recipe for ${host.state.guests||'your'} servings.${budget}${next}${constraints.some(x=>x?.includes('peanuts'))?' Check labels and cross-contact for allergies.':''}` : `I couldn’t find a published dinner matching your group and time limits.${budget} Want me to widen the time or cuisine?`, spoken);
      } catch {
        if (epoch === opening.current && turn === voiceTurn.current) replyWithRecipeFacts('I couldn’t reach the recipe catalog to plan that dinner. Your guest count and constraints are still here; say “try the dinner plan again”.',spoken);
      }
      return true;
    }
    if (await startMealBasket(message, spoken)) return true;
    if (phase3Ask(message, sessionRef.current.lastTurn) || phase4Ask(message)) return false;
    const showcase = conciergeAsk(message);
    if (showcase && showcase.action !== 'recipe') {
      push('user', message);
      if (showcase.action === 'timer') {
        const started = await dinner.run('start_dinner_timer', { label: showcase.label || 'Timer', seconds: showcase.seconds || 60 });
        const timers = started.ok ? started.timers : [];
        if (started.ok) sessionRef.current.lastTurn = { ...(sessionRef.current.lastTurn || {}), kind: sessionRef.current.lastTurn?.kind || 'timers', dinnerPlan: dinner.getPlan() };
        const other = showcase.alsoShow
          ? timers.find((timer) => String(timer.label || '').toLowerCase().includes(String(showcase.alsoShow).toLowerCase()) && String(timer.label || '').toLowerCase() !== String(showcase.label || '').toLowerCase())
          : null;
        const line = started?.ok
          ? `${showcase.label} timer started for ${Math.round((showcase.seconds || 60) / 60)} minutes.${other ? ` The ${other.label} timer has ${Math.ceil(other.secondsLeft / 60)} minutes left.` : showcase.alsoShow ? ` I don’t have a running ${showcase.alsoShow} timer.` : ''} Keep Cuisine open to hear it finish.`
          : (started?.error || showcase.line);
        replyWithRecipeFacts(line, spoken);
        return true;
      }
      if (showcase.action === 'remember' || showcase.action === 'reminder') {
        replyWithRecipeFacts('Tell me exactly what to remember or remind you about, including the time and AM or PM. Nothing was saved.', spoken);
        return true;
      }
      if (showcase.action === 'camera') {
        setPhotoDraft('');
        setPhotoRequest(showcase.subject || 'the food');
        replyWithRecipeFacts(showcase.line, spoken);
        return true;
      }
      if (showcase.action === 'catalog') {
        const turn = voiceTurn.current;
        const [found, life] = await Promise.all([searchPublishedCatalog({
          q: showcase.id === '10' ? 'Japanese' : showcase.query,
          country: showcase.country,
          meal: showcase.id === '12' ? 'dinner' : showcase.meal,
          diet: showcase.diet,
          avoid: showcase.avoid,
          time: showcase.minutes,
        }, 0,'',24).catch(() => null), kitchen.life().catch(()=>null)]);
        if (epoch !== opening.current || turn !== voiceTurn.current) return true;
        if (!found || !life) {
          replyWithRecipeFacts(!found ? (showcase.id === '10' ? 'I couldn’t reach the recipe catalog just now, so I won’t say Japanese lunches are missing.' : 'I couldn’t reach the recipe catalog just now. That doesn’t mean no matching dishes exist; try the search again.') : 'I couldn’t verify your household preferences before showing recipes. Please retry.', spoken);
          return true;
        }
        const recipes = voiceCatalogMatches(showcase, found.recipes || []).filter(recipe=>!blockedReason(recipe,life));
        if(recipes.length) showPhaseCards(recipes.slice(0,3));
        if(showcase.id === '10') {
          const names=recipes.slice(0,3).map(recipe=>recipe.title);
          replyWithRecipeFacts(names.length ? `Japanese lunches: ${names.join(', ')}. Choose a recipe to open it. Dishes marked only as dinner are not in this list.` : 'I couldn’t find a published Japanese lunch in the catalog.',spoken);
        } else replyWithRecipeFacts(catalogLine(showcase, recipes),spoken);
        return true;
      }
      replyWithRecipeFacts(showcase.line, spoken);
      return true;
    }
    // The idle starter card says “Make a grocery list”; it must not depend on the model.
    if (/^(?:(?:please )?help me )?(?:make|start|create) (?:a |my )?(?:grocery|shopping) list(?: please)?[.!]?$/i.test(message.trim())) {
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
      if (answering || !/^(?:please )?save\b/i.test(message.trim())) replyWithRecipeFacts('Your list: ' + items.map(item => [item.amount, item.name].filter(Boolean).join(' ')).join(', ') + '. Save this list?', spoken);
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
    const placeForecast = topicAside(message, session, previous);
    if (placeForecast?.place && !placeForecast.zip && !placeForecast.unsupportedPeriod) return false;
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
      if (spoken) replyQueue.current?.blockForServerReply();
      push('user', message);
      if (aside.returnTo) sessionRef.current = mergeChloeSession(sessionRef.current, { returnTo: aside.returnTo });
      if (aside.unsupportedPeriod) {
        replyWithRecipeFacts('I can check this hour or tomorrow during the day. Ask for one of those forecasts with a US ZIP code.', spoken);
        return true;
      }
      const zip = aside.zip || (weatherLocation.current?.epoch === epoch ? weatherLocation.current.zip : '');
      if (!zip) {
        replyWithRecipeFacts(aside.say, spoken);
        return true;
      }
      weatherLocation.current = { epoch, zip };
      const hour = aside.hour === null ? '' : `&hour=${aside.hour}`;
      const result = await requestJson<{say: string}>(`${getApiUrl()}/api/chloe/weather?zip=${zip}&day=${aside.tomorrow ? 'tomorrow' : 'today'}${hour}`, {}, 'Weather lookup unavailable.', 10500).catch(() => null);
      if (epoch === opening.current && weatherId === weatherTurnId.current) {
        replyWithRecipeFacts(result?.say || (hour ? 'I couldn’t get a forecast for that hour.' : 'I couldn’t get a current forecast for that ZIP.'), spoken);
      }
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

  // "Do I cover it?" names no food, so it counts as cooking talk only while a recipe is active.
  const followsThisCook = (message: string) => cookFollowUp(message) && Boolean(
    entry.current.getCookView?.()?.instruction || entry.current.recipeId || sessionRef.current.activeRecipeId || sessionRef.current.lastTurn?.dish);

  // The open recipe, for a reply whose own instructions would otherwise drop it. A slow lookup falls back to the step on screen.
  const cookFactsRecipe = useRef<{ key: string; recipe: Recipe } | null>(null);
  const openCookFacts = async () => {
    const view = entry.current.getCookView?.() || null;
    const id = entry.current.recipeId || sessionRef.current.activeRecipeId || '';
    if (!id && !view?.title) return '';
    const revision = entry.current.recipeRevision || sessionRef.current.activeRecipeRevision || undefined;
    const key = `${id}:${revision || ''}`;
    if (id && cookFactsRecipe.current?.key !== key) {
      const loaded = await Promise.race([
        chefApi.recipe(id, revision).catch(() => null),
        new Promise<null>(resolve => setTimeout(() => resolve(null), 2500)),
      ]);
      if (loaded?.recipe) cookFactsRecipe.current = { key, recipe: loaded.recipe };
    }
    const recipe = cookFactsRecipe.current?.key === key ? cookFactsRecipe.current.recipe : null;
    const step = view ?? (sessionRef.current.activeStep != null ? { step: sessionRef.current.activeStep } : null);
    return cookFactsPrompt(recipe, step, Number(sessionRef.current.activeServings || entry.current.servings) || 0);
  };

  const greetingReply = () => spokenGreetingContext({ disconnected: false });

  const localVoiceLine = (message: string, kind: string) => {
    if (kind === 'hunger-banter') return hungerBanterLine;
    if (kind === 'pause') return chefLine('pause', { asked: message });
    if (kind === 'continue') {
      const dish = String(sessionRef.current.lastTurn?.dish || '');
      return dish ? `Back to ${dish}. I won’t start cooking until you ask.` : chefLine('continue', { asked: message });
    }
    if (kind === 'no-scene') return 'I can’t see your kitchen. There isn’t a pot in front of me. Tell me the dish you want.';
    if (kind === 'general' || kind === 'technique') {
      const turn = interpretChefChatTurn(message, { previous: sessionRef.current.lastTurn });
      if ((turn as { phase1?: string; phase2?: string; pack?: string }).phase1 || (turn as { phase2?: string }).phase2 || (turn as { pack?: string }).pack) {
        sessionRef.current.lastTurn = turn;
      }
      return String(turn.line || 'That’s not a recipe request, so I won’t look up a dish for it.');
    }
    return kind === 'mic_check'
      ? micCheckLine({ spoken: true, cooking: Boolean(entry.current.getCookView?.()?.instruction) })
      : naturalGreeting(message, {
        spoken: true,
        cooking: Boolean(entry.current.getCookView?.()?.instruction),
        contextual: greetingReply(),
      });
  };

  const speakLocalTurn = (message: string, kind: string) => {
    if (kind === 'quiet-wait') {
      dropModelCaption.current = true;
      replyQueue.current?.blockForServerReply();
      push('user', message);
      setPhase('listening');
      return;
    }
    const line = localVoiceLine(message, kind);
    const turn = sessionRef.current.lastTurn as { recipeId?: string; recipeRevision?: string; servings?: number; constraints?: { guests?: number } } | undefined;
    if (kind !== 'mic_check' && kind !== 'hunger-banter' && turn?.recipeId) {
      const guests = Number(turn.constraints?.guests);
      sessionRef.current = mergeChloeSession(sessionRef.current, {
        activeRecipeId: turn.recipeId,
        activeRecipeRevision: turn.recipeRevision || '',
        activeServings: Number(turn.servings) > 0 ? Number(turn.servings) : (guests > 0 ? guests : sessionRef.current.activeServings),
        lastTurn: turn,
      });
    }
    ownedVoice.current = { turn: voiceTurn.current, text: line };
    dropModelCaption.current = true;
    replyQueue.current?.blockForServerReply();
    push('user', message);
    replyWithRecipeFacts(line, true);
    const cuisine = sessionRef.current.lastTurn?.constraints?.countryName || sessionRef.current.lastTurn?.cuisine || '';
    const hint = transcriptionUpdate({
      cuisine,
      language: replyLanguage.current,
    });
    if (hint && realtime.current) {
      realtime.current.send(hint);
      logVoice('transcription-language', replyLanguage.current);
    }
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

  // Commerce uses the same account-bound controller for keyboard and admitted
  // audio transcripts. Claim the turn before any tool work to suppress generic
  // model replies. The dynamic card exposes reviewed action and price evidence.
  const handleSmartCommerce = async (message:string,spoken:boolean,mayContinue?:()=>boolean) => {
    if (mayContinue?.() === false || !previewChloeCommerceIntent(message,accountId)) return false;
    const epoch=opening.current,turn=voiceTurn.current,revision=sessionRef.current.turnRevision;
    if (spoken) {
      ownedVoice.current={turn,text:''};
      replyQueue.current?.blockForServerReply();
    }
    push('user',message);
    setCommerceCardOpen(true);
    setWelcome(null);
    setBusy(true);setPhase('thinking');
    try {
      const outcome=await runChloeCommerceTurn(message,accountId);
      if(mayContinue?.()!==false&&epoch===opening.current&&turn===voiceTurn.current&&revision===sessionRef.current.turnRevision){
        replyWithRecipeFacts(outcome?.message||'Sign in to review a private shopping basket. No order or price is confirmed.',spoken);
      }
    } catch {
      if(mayContinue?.()!==false&&epoch===opening.current&&turn===voiceTurn.current&&revision===sessionRef.current.turnRevision)replyWithRecipeFacts('I could not confirm the basket right now. No price or purchase is confirmed.',spoken);
    } finally {
      if(mayContinue?.()!==false&&epoch===opening.current&&turn===voiceTurn.current&&revision===sessionRef.current.turnRevision){setBusy(false);if(!spoken)finishTyping();}
    }
    return true;
  };

  // Requests that need one missing fact first: a ZIP code for prices, or how many people for a week.
  const lifePending = useRef<{ kind: 'budget'; request: BudgetRequest } | { kind: 'week'; request: WeekRequest } | { kind: 'empty' } | null>(null);
  const answeredWeek = useRef<WeekRequest | null>(null);
  const lifeAsk = (message: string) => Boolean(foodSafetyReply(message)) || orderStatusAsk(message) || repeatReplyAsk(message) || Boolean(budgetDinnerIntent(message))
    || extraGuestsAsk(message) > 0 || Boolean(partyAsk(message)) || lowStockAsk(message) || emptyKitchenAsk(message)
    || Boolean(lifePending.current?.kind === 'empty' && budgetDinnerIntent('dinner for ' + message))
    || Boolean(lifePending.current?.kind === 'budget' && zipAnswer(message)) || Boolean(lifePending.current?.kind === 'week' && peopleAnswer(message));
  const planBudget = async (request: BudgetRequest, zip: string, spoken: boolean) => {
    const epoch = opening.current, turn = voiceTurn.current;
    const current = () => epoch === opening.current && turn === voiceTurn.current;
    if (spoken) { ownedVoice.current = { turn, text: '' }; replyQueue.current?.blockForServerReply(); }
    setBusy(true); setPhase('thinking');
    try {
      const allergies = sessionRef.current.allergies;
      const recipeIds = await budgetDinnerIds(allergies.length ? allergyDinnerCheck(sessionRef.current) || (() => false) : undefined);
      const plan = await requestJson<BudgetPlan>(`${getApiUrl()}/api/shopping/budget-dinners`, {
        method: 'POST', body: JSON.stringify({ zip, count: request.count, servings: request.servings, budget: request.budget, recipeIds }),
      }, 'I couldn’t check store prices just now. Try again shortly.', 30000);
      if (!current()) return;
      showPhaseCards(plan.recipes, plan.servings);
      const items = budgetGroceryItems(plan);
      const speech = (request.assumedServings ? plan.speech.replace(/^For (\d+) people:/, 'I planned for $1 people, so tell me if that’s wrong:') : plan.speech)
        .replace(/ Save this list\?$/, allergies.length ? ` I left out recipes that list ${allergies.join(', ')}, but check labels and cross-contact. Save this list?` : '$&');
      if (dictatedDraftRef.current || pendingAskRef.current) {
        replyWithRecipeFacts(speech.replace(/ Save this list\?$/, '') + ' You already have a draft waiting, so I didn’t replace it.', spoken);
        return;
      }
      if (plan.lines.length) {
        const now = new Date();
        setDictatedDraft({ id: 'chloe-list-' + now.getTime() + '-' + Math.random().toString(36).slice(2, 8), title: ('Groceries: ' + plan.recipes.map((recipe) => recipe.title).join(', ')).slice(0, 150), savedAt: now.toISOString(), items });
      }
      replyWithRecipeFacts(speech, spoken);
    } catch (error) {
      if (current()) replyWithRecipeFacts((error instanceof Error && error.message) || 'I couldn’t check store prices just now. Try again shortly.', spoken);
    } finally {
      if (current()) { setBusy(false); if (!spoken) finishTyping(); }
    }
  };
  const handleLifeAsk = async (message: string, spoken: boolean) => {
    if (orderStatusAsk(message)) {
      const epoch = opening.current, turn = voiceTurn.current;
      push('user', message);
      let reply;
      try {
        const { orders } = await requestJson<{ orders: { id: string; state: string }[] }>(`${getApiUrl()}/api/orders`, {}, '', 8000);
        const open = orders.find((order) => ['SUBMITTING', 'CONFIRMED', 'CANCEL_PENDING', 'RECONCILIATION_REQUIRED'].includes(order.state));
        // The saved record still answers when the store can’t be reached.
        const fresh = open && await requestJson<{ order: typeof open }>(`${getApiUrl()}/api/orders/${open.id}/refresh`, { method: 'POST', body: '{}' }, '', 10000).catch(() => null);
        reply = orderReply(fresh ? orders.map((order) => order.id === open!.id ? fresh.order : order) : orders, message);
      } catch (error) {
        // Guests have no saved orders. Any other failure is not proof that there are none.
        reply = (error as { status?: number })?.status === 401 ? orderReply([], message) : 'I couldn’t check your orders just now. Nothing was changed. Try again shortly.';
      }
      if (epoch === opening.current && turn === voiceTurn.current) replyWithRecipeFacts(reply, spoken);
      return true;
    }
    if (repeatReplyAsk(message)) {
      const lines = linesRef.current;
      const at = lines.map((line) => line.role).lastIndexOf('chloe');
      // With nothing said yet, “repeat that” during a cook still means the step on screen.
      if (at < 0 || !lines.slice(0, at).some((line) => line.role === 'user')) return false;
      push('user', message);
      replyWithRecipeFacts(lines[at].text, spoken);
      return true;
    }
    // Foods added one at a time live on the shopping checklist. A draft or saved list in this chat has its own readback.
    const readsList = groceryReadbackIntent(message) === 'all' || /^(?:show|open|check)(?: me)? (?:my|the) (?:grocery|shopping) list[.!?]*$/i.test(message.trim());
    if (readsList && !savedListRef.current && !dictatedDraftRef.current && pendingAskRef.current?.name !== 'update_shopping_list') {
      const epoch = opening.current, turn = voiceTurn.current;
      push('user', message);
      const items = await kitchen.shop().catch(() => null);
      if (epoch !== opening.current || turn !== voiceTurn.current) return true;
      const open = (items || []).filter((item) => item?.name && !item.done).map((item) => [item.amount, item.name].filter(Boolean).join(' '));
      replyWithRecipeFacts(!items ? 'I couldn’t open your grocery list just now.' : open.length ? `On your grocery list: ${open.join(', ')}.` : 'Nothing is left to buy on your grocery list.', spoken);
      return true;
    }
    if (lowStockAsk(message)) {
      const epoch = opening.current, turn = voiceTurn.current;
      push('user', message);
      const [items, log] = await Promise.all([kitchen.pantry().catch(() => null), kitchen.pantryLog().catch(() => [])]);
      if (epoch === opening.current && turn === voiceTurn.current) replyWithRecipeFacts(items ? lowStockReply(items, log) : 'I couldn’t open My Kitchen just now.', spoken);
      return true;
    }
    const extra = extraGuestsAsk(message);
    if (extra) {
      const epoch = opening.current, turn = voiceTurn.current, id = sessionRef.current.activeRecipeId;
      push('user', message);
      const recipe = id ? (await chefApi.recipe(id).catch(() => null))?.recipe : null;
      if (epoch !== opening.current || turn !== voiceTurn.current) return true;
      const base = Number(sessionRef.current.activeServings) || Number(recipe?.servings) || 0;
      const now = recipe && base ? recipeForServings(recipe, base) : null;
      const more = recipe && base ? recipeForServings(recipe, base + extra) : null;
      replyWithRecipeFacts(!now || !more ? `I can stretch dinner for ${extra} more. Which dish are you making?`
        : base + extra > 24 ? `I can only scale a recipe to 24 people. Make a second dish for the extra guests.` : stretchedDinnerReply(now, more), spoken);
      return true;
    }
    const waiting = lifePending.current;
    lifePending.current = null;
    // The week planner does not screen allergies reported in this chat. Priced dinners do, when the allergen has a filter.
    if (sessionRef.current.allergies.length && (waiting?.kind === 'week' || !allergyDinnerCheck(sessionRef.current))) return false;
    if (waiting?.kind === 'week') {
      const people = peopleAnswer(message);
      if (!people) return false;
      answeredWeek.current = { ...waiting.request, servings: people };
      try { return await productionTurn(message, spoken); } finally { answeredWeek.current = null; }
    }
    const party = partyAsk(message);
    if (party) {
      const epoch = opening.current, turn = voiceTurn.current;
      push('user', message);
      if (!party.guests) { replyWithRecipeFacts('How many people are coming? Say it like “plan a party for 20 people”.', spoken); return true; }
      const life = await kitchen.life().catch(() => null);
      const plan = await requestJson<{ dishes: { id: string; title: string; minutes?: number }[] }>(`${getApiUrl()}/api/celebrate/plan`, { method: 'POST', body: JSON.stringify({ ...party, life }) }, '', 15000).catch(() => null);
      if (epoch !== opening.current || turn !== voiceTurn.current) return true;
      const dishes = plan?.dishes.slice(0, 3) || [];
      if (dishes.length) showPhaseCards(dishes, party.guests);
      replyWithRecipeFacts(dishes.length ? `For ${party.guests} people, here are some ideas: ${dishes.map((dish) => dish.title).join(', ')}. Recipes scale to 24 people at most. Ask your guests about allergies. Nothing is saved, bought or booked. Open a dish to see it.`
        : 'I couldn’t load party dishes just now. Nothing was saved.', spoken);
      return true;
    }
    // Any clear budget request continues below; "my fridge is empty" alone needs people and money first.
    if (emptyKitchenAsk(message) && !budgetDinnerIntent(message)) {
      push('user', message);
      lifePending.current = { kind: 'empty' };
      replyWithRecipeFacts('Let’s start fresh. How many people are eating, and what can you spend? Say it like “four people, $40”, and I’ll price a dinner.', spoken);
      return true;
    }
    const zipSaid = waiting?.kind === 'budget' ? zipAnswer(message) : '';
    // A named week or busy days belong on the calendar, so the week planner keeps those.
    const week = dinnerDraftIntent(message);
    const asked = week && (week.week || week.openDays || week.busyDays.length) ? null : budgetDinnerIntent(waiting?.kind === 'empty' ? 'dinner for ' + message : message);
    const request = asked || (zipSaid && waiting?.kind === 'budget' ? waiting.request : null);
    if (!request) return false;
    push('user', message);
    if (sessionRef.current.constraints?.driving) { replyWithRecipeFacts('I’ll price those dinners when you are parked.', spoken); return true; }
    const zip = request.zip || zipSaid || preferredZipRef.current || (/^\d{5}$/.test(sessionRef.current.location || '') ? sessionRef.current.location : '');
    if (!zip) {
      lifePending.current = { kind: 'budget', request };
      nearbyZipPending.current = false;
      replyWithRecipeFacts(`I can price ${request.count === 1 ? 'a dinner' : `${request.count} dinners`} for ${request.servings} against your $${request.budget}, using real Kroger shelf prices. What ZIP code should I check?`, spoken);
      return true;
    }
    await planBudget(request, zip, spoken);
    return true;
  };

  const runShopUtterance = async (message: string, spoken: boolean) => {
    // Cuisine never places orders (quotes only), so there is no order history to read. Say where orders live.
    if (/^(?:(?:can you |please )?(?:check|show|track|find)|where(?:'s| is| are)|what(?:'s| is) the status of)\b.*\border(?:s)?\b/i.test(message.trim()) && !/\b(?:place|make|start|submit)\b/i.test(message)) {
      if (spoken) { ownedVoice.current = { turn: voiceTurn.current, text: '' }; replyQueue.current?.blockForServerReply(); }
      push('user', message);
      replyWithRecipeFacts('Cuisine hasn’t placed any orders for you. Ordering is turned off here, so there’s nothing to track. If you checked out on Kroger or Instacart, the order is in that app. I can read your saved grocery list.', spoken);
      return true;
    }
    const blocked = commerceBlock(message);
    const edit = blocked ? null : shopUtterance(message);
    if (!blocked && !edit) return false;
    if (spoken) {
      ownedVoice.current = { turn: voiceTurn.current, text: '' };
      replyQueue.current?.blockForServerReply();
    }
    const epoch = opening.current, turn = voiceTurn.current;
    const current = () => epoch === opening.current && turn === voiceTurn.current;
    push('user', message);
    if (blocked) {
      replyWithRecipeFacts(blocked, spoken);
      return true;
    }
    try {
      const items = await kitchen.shop();
      if (!current()) return true;
      const next = applyShopList(items, edit);
      if (next.changed) await kitchen.saveShop(next.items);
      if (current()) replyWithRecipeFacts(next.say, spoken);
    } catch {
      if (current()) replyWithRecipeFacts('I couldn’t save that grocery list change.', spoken);
    }
    return true;
  };

  const handleLocalPreference = async (message: string, spoken: boolean) => {
    const intent = localPreferenceIntent(message, localPreferencePending.current);
    if (!intent) { localPreferencePending.current = null; return false; }
    localPreferencePending.current = null;
    const epoch = opening.current, turn = voiceTurn.current;
    if (spoken) {
      ownedVoice.current = { turn, text: '' };
      replyQueue.current?.blockForServerReply();
    }
    push('user', message);
    try {
      const result = await executeLocalPreference(intent, localPreferenceStore);
      if (!result || epoch !== opening.current || turn !== voiceTurn.current) return true;
      localPreferencePending.current = result.pending;
      if (result.saved && (intent.kind === 'save-dinner' || intent.kind === 'forget-dinner')) {
        sessionRef.current = mergeChloeSession(sessionRef.current, { constraints: { dinnerTime: intent.kind === 'save-dinner' && 'time' in intent ? intent.time : '' } });
      }
      replyWithRecipeFacts(result.line, spoken);
    } catch {
      if (epoch === opening.current && turn === voiceTurn.current) replyWithRecipeFacts('I couldn’t verify that local save. Nothing is confirmed.', spoken);
    }
    return true;
  };

  // chefApi.recipe intentionally supports pinned/offline cache. Allergy
  // screening for a new list requires the current published revision instead.
  const fetchCurrentAllergyCard = (id: string) => requestJson<{ recipe: Recipe }>(
    `${getApiUrl()}/api/recipes/${encodeURIComponent(id)}`,
    { cache: 'no-store' }, 'Could not verify the current recipe.', 15000,
  ).then(body => body.recipe?.id === id ? body.recipe : null).catch(() => null);

  // Do not let a disclosed allergy silently fall through to a different
  // recipe/commerce/provider router. The scoped chat can screen published
  // cards; other food actions remain explicitly unverified.
  const handleAllergyContext = async (message: string, spoken: boolean) => {
    const disclosure = allergyDisclosure(message);
    if (disclosure) {
      sessionRef.current = captureAllergySession(sessionRef.current, disclosure);
      setPendingAsk(null);
      setWelcome(null);
      setCommerceCardOpen(false);
      setWeekDraft(null);
      setDictatedDraft(null);
      savedListRef.current = '';
      setSavedListId('');
      setSavedReceipt(null);
      setPriceDetails(null);
      retailerAfterReview.current = null;
      // Explicit remember requests still use the existing consent workflow.
      if (disclosure.remember && await handleLocalPreference(message, spoken)) return true;
      push('user', message);
      replyWithRecipeFacts(allergyScopeReply(disclosure), spoken);
      return true;
    }
    if (!sessionRef.current.allergies.length) return false;
    if (allergyMealDecision(message, sessionRef.current)) return handleMealDecision(message, spoken);
    if (singleNamedTimerIntent(message)) return productionTurn(message, spoken);
    // Finding a restaurant or listing nearby stores is neither a dish suggestion nor a purchase.
    if (diningIntent(message) || groceryOrderIntent(message)?.kind === 'nearby-retailers') return productionTurn(message, spoken);
    const control = isSessionControl(message);
    if (control === 'pause' || control === 'continue') {
      push('user', message);
      keepListening.current = control === 'continue';
      if (control === 'pause') setPhase('paused');
      replyWithRecipeFacts(control === 'pause' ? 'I’ll pause here and keep your restrictions.' : 'We can continue with the same reported allergy restrictions.', spoken);
      return true;
    }
    if (isMicCheck(message)) {
      push('user', message); replyWithRecipeFacts(micCheckLine({ spoken, cooking: false }), spoken); return true;
    }
    const pending = pendingAskRef.current;
    const confirmation = pending?.name === 'update_shopping_list' ? pendingConfirmIntent(message) : '';
    if (confirmation) {
      push('user', message);
      await answerPendingAsk(confirmation === 'yes', spoken);
      return true;
    }
    if (allergyListRequest(message, sessionRef.current)) {
      // Readback and measured list editing are not checkout. The fetched card
      // is screened in handleGroceryFollowUp and again before any confirmed save.
      if (await handleGroceryFollowUp(message, spoken)) return true;
    }
    // Pantry stock readback is unrelated to recommendation safety. Use the
    // existing dedicated stock parser/answer without routing to a food action.
    const requestedStock = stockQuestion(message);
    if (requestedStock && requestedStock !== 'reference') {
      const epoch = opening.current, turn = voiceTurn.current, revision = sessionRef.current.turnRevision;
      push('user', message);
      const inventory = await readConversationInventory();
      if (epoch === opening.current && turn === voiceTurn.current && chloeTurnMatches(sessionRef.current,revision)) {
        replyWithRecipeFacts(stockAnswer(requestedStock, inventory.rows, inventory.status), spoken);
      }
      return true;
    }
    // Items the cook names, a price check, or a general kitchen question suggest no dish and buy
    // nothing, so the normal handlers answer them. Dish ideas and purchases stay screened above.
    const askedTurn = interpretChefChatTurn(message, { previous: sessionRef.current.lastTurn });
    if (/^(?:please )?(?:add|put) \S/i.test(message.trim())
      || /\b(?:what(?:'s| is)|read|show)\b.*\b(?:grocery|shopping) list\b/i.test(message)
      || dictatedGroceryItems(message)
      || /\b(?:how much (?:is|are|do|does)|price of|prices? for)\b/i.test(message)
      || (askedTurn.kind === 'chat' && ['food_question', 'technique', 'general'].includes(String(askedTurn.mode || '')))) return false;
    push('user', message);
    // The week planner does not screen allergies reported in this chat, so say what Chloe can do instead.
    if (/\bplan\b.*\b(?:week|dinners|meals|menu)\b/i.test(message)) {
      replyWithRecipeFacts(`With the ${sessionRef.current.allergies.join(', ')} allergy you mentioned, I’ll pick one screened dinner at a time instead of a whole week. Ask “what should I make tonight?” and I’ll check each recipe’s written ingredients. Labels and cross-contact still need checking.`, spoken);
      return true;
    }
    replyWithRecipeFacts(allergyReviewReply, spoken);
    return true;
  };

  // Follows a plain request to change language. Returns true when that was the whole request (back to English).
  const followLanguageAsk = (message: string, spoken: boolean) => {
    const asked = languageAsk(message);
    if (!asked) return false;
    const changed = asked !== replyLanguage.current;
    replyLanguage.current = asked;
    if (changed && realtime.current) {
      const cuisine = sessionRef.current.lastTurn?.constraints?.countryName || sessionRef.current.lastTurn?.cuisine || '';
      const hint = transcriptionUpdate({ cuisine, language: asked, relock: true });
      if (hint) realtime.current.send(hint);
      realtime.current.send(languageNotice(asked));
      logVoice('reply-language', asked);
    }
    // “Speak English. What’s for dinner?” still needs its question answered.
    if (asked !== 'en' || message.trim().split(/[.!?]+\s+\S/).length > 1) return false;
    push('user', message);
    replyWithRecipeFacts('Okay, I’ll stay in English.', spoken);
    return true;
  };

  // Use the same explicit destination handler for admitted speech and typed chat.
  // Closing the immersive overlay exposes the real screen; do not discard a pending draft.
  const handleDestination = (message: string, spoken: boolean) => {
    const destination = chloeNavigationIntent(message);
    if (!destination) return false;
    push('user', message);
    if (spoken) {
      replyQueue.current?.blockForServerReply();
      ownedVoice.current = { turn: voiceTurn.current, text: '' };
    }
    if (pendingAskRef.current || pantryDraftRef.current || weekDraftRef.current ||
        messageDraftRef.current || dictatedDraftRef.current || phase4Draft.current ||
        localPreferencePending.current || sessionRef.current.pendingMessage ||
        retailerAfterReview.current || confirmationBusy.current || savingWeek.current ||
        savingDictation.current || sendingMessage.current || pantrySaving.current) {
      const line = 'A change is waiting for review. Confirm or cancel it first, then ask me to open that page.';
      replyWithRecipeFacts(line, spoken);
      if (!spoken) finishTyping();
      return true;
    }
    closeMode(destination);
    return true;
  };

  const answer = async (asked: string, mayContinue?: () => boolean) => {
    const spoken = false;
    // A typed/action-button turn supersedes a browser-recognition session.
    if (!mayContinue && browserVoiceOn.current) stopBrowserVoice();
    const turnOpening = opening.current;
    const currentTurn = () => turnOpening === opening.current && mayContinue?.() !== false;
    const guarded = async (work: () => Promise<boolean | undefined>) => !currentTurn() || await work() || !currentTurn();
    if (!currentTurn()) return;
    const content = asked.trim();
    if (!content) return;
    sessionRef.current = beginChloeTurn(sessionRef.current, 'text');
    const activeView = entry.current.getCookView?.();
    const stepRecall = activeCookRecall(content.replace(/^(?:okay|ok)[, ]+/i,''), activeView);
    if (stepRecall) { push('user',content); replyWithRecipeFacts(stepRecall,false); return; }
    const urgent = foodSafetyReply(content);
    if (urgent) { push('user', content); replyWithRecipeFacts(urgent, false); return; }
    if (handleDestination(content, false)) return;
    if (followLanguageAsk(content, false)) return;
    if (/\b(?:captions?|voiceover|subtitles?)\b/i.test(content)) { push('user', content); replyWithRecipeFacts('That is a Studio video-editing request, not a grocery change. Open your clip in Studio for review. I haven’t edited or published any media.', false); return; }
    if (allergyDisclosure(content) && await guarded(() => handleAllergyContext(content, false))) return;
    if (await guarded(() => handleLocalPreference(content, false))) return;
    if (await guarded(() => handleLifeAsk(content, false))) return;
    if (await guarded(() => handleAllergyContext(content, false))) return;
    if (await guarded(() => confirmAdjacentPantry(content, false))) return;
    if (await guarded(() => handleDinnerPreviewEdit(content, false))) return;
    if (dinnerDraftIntent(content) && await guarded(() => productionTurn(content, false))) return;
    if(pendingMealGroceryRequest(content,sessionRef.current)){push('user',content);replyWithRecipeFacts('The revised recipe still needs verification. I’ll keep the previous shopping list as a reference, but I won’t use it for the new portions yet.',false);return;}
    if (chloePantryStatement(content) && /^(?:(?:i|we) (?:used|bought|discarded|threw away)\s+(?:\d|one\b|two\b|three\b|four\b|five\b|six\b|seven\b|eight\b|nine\b|ten\b)|add .+ to (?:my |the )?(?:pantry|my kitchen))/i.test(content) && await guarded(() => handleKitchenFollowUp(content))) return;
    if (await guarded(() => handleSmartCommerce(content, false, currentTurn))) return;
    if (await guarded(() => runPhase4(content, false))) return;
    if (/^(?:let me |i(?:'ll| will) )?type instead[.!]?$/i.test(content)) {
      push('user', content);
      setChatOpen(true);
      setTimeout(() => composerRef.current?.focus(), 60);
      push('chloe', 'The keyboard is open. Type what you want to cook.');
      return;
    }
    if (await guarded(() => runShopUtterance(content, false))) return;
    const coached = embeddedStepCoach(content);
    const openStep = asksCurrentStep(content) ? entry.current.getCookView?.() : null;
    const spokenStep = coached?.instruction || (asksCurrentStep(content) ? (openStep?.instruction || lastCoached.current) : '');
    if (coached?.instruction) lastCoached.current = coached.instruction;
    if (isBareStop(content) && !pendingAskRef.current) {
      push('user', content);
      push('chloe', isSpeechStop(content) ? 'Okay. I’ll stop.' : 'Okay. I won’t keep going with that.');
      if (!isSpeechStop(content)) sessionRef.current.lastTurn = { ...(sessionRef.current.lastTurn || {}), mode: 'stopped' };
      return;
    }
    if (coached || asksCurrentStep(content)) {
      const line = spokenStep || 'The cooking step isn’t on this screen. Open the recipe step, then ask again.';
      push('user', content);
      push('chloe', line);
      return;
    }
    welcomeVersion.current += 1;
    setWelcome(null);
    if (!(pendingAskRef.current||pantryDraftRef.current||weekDraftRef.current||messageDraftRef.current||dictatedDraftRef.current) && mealDecision(content, sessionRef.current.mealTask, false)?.natural && await guarded(() => handleMealDecision(content, false))) return;
    if (await guarded(() => handleLeftovers(content, false)) || await guarded(() => handleAdaptation(content, false)) || await guarded(() => captureFamilyRecipe(content, false)) || await guarded(() => handleSuggestionPreference(content, false)) || await guarded(() => productionTurn(content, false)) || offerCameraCheck(content, false)) return;
    if (repeatActiveStep(content, false)) return;
    const typedConfirm = pendingAskRef.current ? pendingConfirmIntent(content) : '';
    if (typedConfirm) {
      push('user', content);
      await answerPendingAsk(typedConfirm === 'yes', false);
      return;
    }
    if (await guarded(() => handleCookingMemory(content, false)) || await guarded(() => handleCookReturn(content, false)) || confirmCookStep(content, false) || handleConfirmedGuideUpdate(content, false)) return;
    const micCheck = splitMicCheckRequest(content);
    if (micCheck && !micCheck.rest) {
      if (realtime.current) {
        voiceTurn.current += 1;
        speakLocalTurn(content, 'mic_check');
        return;
      }
      push('user', content);
      push('chloe', micBlockedRef.current ? BLOCKED_MIC_REPLY : 'I got your text.');
      return;
    }
    if (await guarded(() => handleMealDecision(content, false))) return;
    if (isChloeBackchannel(content, [...linesRef.current].reverse().find(line => line.role === 'chloe')?.text || '', Boolean(
      localPreferencePending.current || dictatedDraftRef.current || pendingAskRef.current || pantryDraftRef.current || weekDraftRef.current || inventoryThread.current.suggested || sessionRef.current.pendingMessage
    ))) {
      // Typed acknowledgments belong in the conversation even when no reply is needed.
      push('user', content);
      return;
    }
    if (await guarded(() => runPhase3(content, false))) return;
    if (await guarded(() => handleGroceryFollowUp(content)) || await guarded(() => handleInventoryTurn(content, false)) || await guarded(() => handleKitchenFollowUp(content)) || await guarded(() => captureSelectedDish(content, false))) return;
    const typedPlan = voiceTurnRoute(content, { previous: sessionRef.current.lastTurn });
    if (realtime.current && typedPlan.route === 'local') {
      voiceTurn.current += 1;
      speakLocalTurn(content, typedPlan.kind);
      return;
    }
    if (realtime.current && keepListening.current && typedPlan.route !== 'agent') {
      voiceTurn.current += 1;
      logVoice('realtime-text');
      push('user', content);
      realtime.current.send({ type: 'response.cancel' });
      realtime.current.send({ type: 'output_audio_buffer.clear' });
      realtime.current.send({ type: 'conversation.item.create', item: { type: 'message', role: 'user', content: [{ type: 'input_text', text: content }] } });
      realtime.current.send({ type: 'response.create' });
      return;
    }
    if (realtime.current && typedPlan.route === 'agent') replyQueue.current?.blockForServerReply();
    if (!currentTurn()) return;
    setBusy(true);
    setPhase('thinking');
    setInterim('');
    push('user', content);

    const finish = (line: string, turn: Record<string, unknown>) => {
      if (turnOpening !== opening.current) return;
      (sessionRef.current as { lastTurn?: unknown }).lastTurn = turn;
      if (realtime.current) {
        ownedVoice.current = { turn: voiceTurn.current, text: line };
        sayKitchenResult(line, true);
      }
      push('chloe', line);
    };

    let agentTried = false;
    const askAgent = async (message: string, prior: unknown) => {
      const history = linesRef.current.slice(-HISTORY_LIMIT - 1, -1).map((line) => ({
        role: line.role === 'chloe' ? 'assistant' : 'user',
        content: line.text.slice(0, 900),
      }));
      const [inventory, life, mealPlan] = await Promise.all([
        readConversationInventory().catch(() => ({ rows: [], status: 'unavailable' })),
        kitchen.life().catch(() => null),
        kitchen.mealPlan().catch(() => null),
      ]);
      if (!currentTurn()) return '';
      const activeStep = entry.current.getStep?.() ?? sessionRef.current.activeStep;
      const result = await requestJson<{ reply?: string; error?: string; chefTurn?: unknown; recipes?: { id: string; title: string; cuisine?: string; minutes?: number | null; image?: string }[]; actions?: { type: string; recipeId: string; servings?: number }[] }>(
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
            context: { lastTurn: prior, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, mealPlan, recipeId: entry.current.recipeId || sessionRef.current.activeRecipeId, recipeRevision: entry.current.recipeRevision || sessionRef.current.activeRecipeRevision, step: activeStep == null ? undefined : activeStep + 1, guests: sessionRef.current.activeServings || entry.current.servings },
          }),
        },
        'Chloe could not answer just now.',
        22000,
      ).catch((error: { body?: { reason?: string } }) => {
        const reason = error?.body?.reason || '';
        if (!currentTurn()) return null;
        if (reason === 'ai_credit') setNote('Chloe’s AI is out of credit (OpenAI billing), so she is using short built-in answers.');
        else if (reason === 'limit') setNote('You have reached this hour’s limit for AI answers, so Chloe is using short built-in answers.');
        return null;
      });
      if (turnOpening !== opening.current) return '';
      const groceries = result?.actions?.find(action => action.type === 'add_groceries');
      if (groceries) {
        const inventory = (await readConversationInventory()).rows;
        if (!currentTurn()) return '';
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
        const selected = result.chefTurn as { recipeId?: string; recipeRevision?: string; servings?: number; lookupPurpose?: string; couponLookup?: unknown; kind?: string; focus?: string; slots?: Record<string, { date?: string }> };
        if (selected.lookupPurpose === 'coupon') {
          sessionRef.current = mergeChloeSession(sessionRef.current, { constraints: { mealDeal: null, awaitingZip: false } });
        }
        if (selected.couponLookup) setCouponDetails(selected.couponLookup as NonNullable<typeof couponDetails>);
        else if (selected.lookupPurpose !== 'coupon') setCouponDetails(null);
        if (selected.recipeId) {
          sessionRef.current.activeRecipeId = selected.recipeId;
          sessionRef.current.activeRecipeRevision = selected.recipeRevision || '';
          sessionRef.current.activeServings = selected.servings || null;
        }
        (sessionRef.current as { lastTurn?: unknown }).lastTurn = result.chefTurn;
      }
      const offered = (result?.recipes || []).filter((recipe) => recipe?.id && recipe.title).slice(0, 3);
      if (offered.length && turnOpening === opening.current) {
        const plan = result?.chefTurn as { kind?: string; focus?: string; slots?: Record<string, { date?: string }> } | undefined;
        const slot = plan?.kind === 'week-plan' && plan.focus ? plan.slots?.[plan.focus] : null;
        setWelcome({
          line: '',
          actions: [],
          cards: offered.map((recipe) => ({
            id: recipe.id,
            title: recipe.title,
            minutes: Number(recipe.minutes) || undefined,
            image: recipe.image || '',
            detail: slot?.date ? `${plan?.focus} ${slot.date}` : (recipe.cuisine || ''),
          })),
        });
      }
      // The model sometimes writes Markdown; Chloe's bubble and voice show plain text.
      return String(result?.reply || '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\((?:https?:)?[^)]*\)/g, '$1').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/^#{1,4}\s+/gm, '').replace(/^\s*[-*]\s+/gm, '• ').trim();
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
          const kept = (sessionRef.current as { lastTurn?: { kind?: string } }).lastTurn;
          finish(withAllergyAskOnce(ideas, content), kept?.kind === 'week-plan' ? kept : { kind: 'decide', mode: 'ideas', original: content });
          return;
        }
        finish(mealIdeasLine(content), {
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
      if (((turn as { phase1?: string }).phase1 || (turn as { phase2?: string }).phase2 || ((turn as { pack?: string }).pack && !(turn as { packTool?: string }).packTool)) && (turn as { line?: string }).line) {
        const line = String((turn as { line?: string }).line);
        (sessionRef.current as { lastTurn?: unknown }).lastTurn = turn;
        if (realtime.current) replyWithRecipeFacts(line, true);
        else push('chloe', line);
        return;
      }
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
        const line = mealIdeasLine(askText);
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
            : turn.mode === 'off_topic' || turn.mode === 'food_question'
              ? 'I couldn’t answer that just now. You can try again.'
              : turn.mode === 'general' || turn.mode === 'technique'
                ? String(turn.line || 'That’s not a recipe request, so I won’t look up a dish for it.')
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
          // Clear retrieval intent only, never announce a catalog card hunt. A dish the catalog has by name shows its card.
          const dishName = String(turn.dish).replace(/\b(?:chef|chloe)\b$/i, '').trim();
          const fold = (value: string) => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
          const wanted = fold(dishName);
          const listed = wanted ? await searchPublishedCatalog({ q: dishName }, 0, '', 8)
            .then(result => result.recipes || []).catch(() => [] as Recipe[]) : [];
          if (turnOpening !== opening.current) return;
          const bundled = wanted ? writtenRecipeFor(dishName) : undefined;
          const match = wanted ? listed.find(recipe => fold(recipe.title) === wanted) ||
            (bundled && fold(bundled.title) === wanted ? bundled : undefined) : undefined;
          if (match?.id) {
            replyText = `Here’s ${match.title}. Want the steps, or should I check what you’ll need?`;
            showMealActions(match.id, match.title, { image: match.image || '', minutes: Number(match.minutes) || undefined, detail: match.cuisine || '' });
          } else {
            replyText = `I couldn’t verify a published recipe for ${dishName}. Can you tell me its cuisine or main ingredients so I can narrow the search?`;
          }
        } else if (turn.kind === 'recipe') {
          replyText = mealIdeasLine(askText);
        } else if (turn.kind === 'decide') {
          replyText = mealIdeasLine(askText);
        } else {
          replyText = 'Tell me a dish, what’s in the fridge, or how much time you have, I’ll meet you there.';
        }
        if (/look up|finds the card/i.test(replyText)) replyText = mealIdeasLine(askText);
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
    if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
    reconnectTimer.current = null;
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
    logVoice('voice-off');
    respondingRef.current = false;
    playingRef.current = false;
    wave.setValue(0.2);
    closePhoto();
    setInterim('');
  };

  const connectionClearAudio = (connection: { send: (event: unknown) => void } | null) => {
    connection?.send({ type: 'input_audio_buffer.clear' });
  };

  // Browser recognition is a degraded voice fallback, not a live WebRTC session.
  // Each start owns a generation and each recognizer owns its callbacks. Stopping
  // invalidates both before aborting: late recognition, answer and TTS callbacks
  // cannot enter a newly opened microphone session.
  const browserListener = useRef<{ stop: () => void } | null>(null);
  const browserVoiceOn = useRef(false);
  const browserVoiceGeneration = useRef(0);
  const browserNoSpeechRetries = useRef(0);
  const retryLiveVoice = useRef(true);
  const unclearLiveTurns = useRef(0);
  const browserRecognition = () => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
    const scope = window as unknown as { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any };
    return scope.SpeechRecognition || scope.webkitSpeechRecognition || null;
  };
  const browserVoiceCurrent = (generation: number) =>
    browserVoiceOn.current && browserVoiceGeneration.current === generation;
  const stopBrowserVoice = () => {
    const active = browserVoiceOn.current || Boolean(browserListener.current);
    browserVoiceGeneration.current += 1;
    browserVoiceOn.current = false;
    const listener = browserListener.current;
    browserListener.current = null;
    listener?.stop();
    if (!active) return;
    // The normal text-action router already uses opening/voice-turn epochs to
    // discard stale reads and previews. Invalidate those too, not merely audio.
    opening.current += 1;
    voiceTurn.current += 1;
    sessionRef.current = beginChloeTurn(sessionRef.current, 'text');
    stopEnglishVoice();
    setBusy(false);
    setInterim('');
  };
  const browserVoiceFailed = (generation: number, note: string, blocked = false) => {
    if (!browserVoiceCurrent(generation)) return false;
    if (blocked) updateMicBlocked(true);
    stopBrowserVoice();
    setPhase('offline');
    setNote(note);
    return false;
  };
  const listenWithBrowser = (generation: number): boolean => {
    if (!browserVoiceCurrent(generation)) return false;
    const Recognition = browserRecognition();
    if (!Recognition) return browserVoiceFailed(generation, 'Browser voice is unavailable. Tap to retry live voice or keep typing.');
    let recognition: any;
    try { recognition = new Recognition(); }
    catch { return browserVoiceFailed(generation, 'Browser voice could not start. Tap to retry, or keep typing.'); }
    recognition.lang = 'en-US';
    recognition.interimResults = true;
    recognition.continuous = false;
    let heard = '';
    const owner = { stop: () => { try { recognition.abort(); } catch { /* already stopped */ } } };
    const isCurrent = () => browserVoiceCurrent(generation) && browserListener.current === owner;
    const noSpeech = () => {
      if (!isCurrent()) return;
      browserListener.current = null;
      owner.stop();
      setInterim('');
      if (browserNoSpeechRetries.current < 6) {
        browserNoSpeechRetries.current += 1;
        // Live voice may only have been slow to connect. Go back to it once instead of staying on the backup.
        if (browserNoSpeechRetries.current === 2 && retryLiveVoice.current) {
          retryLiveVoice.current = false;
          logVoice('retry-live-voice');
          stopBrowserVoice();
          setNote('Trying live voice again…');
          void startRealtimeRef.current();
          return;
        }
        setNote(browserNoSpeechRetries.current < 2 ? 'Still listening through your browser. Go ahead whenever you’re ready.'
          : 'I can’t hear you yet. Check that your browser is using the right microphone, or type here.');
        // Allow the ended recognizer to be released before opening another one.
        setTimeout(() => { if (browserVoiceCurrent(generation)) listenWithBrowser(generation); }, 150);
      } else browserVoiceFailed(generation, 'I didn’t catch that. Tap the microphone to retry, or type.');
    };
    recognition.onresult = (event: any) => {
      if (!isCurrent()) return;
      const parts = Array.from(event.results as ArrayLike<any>);
      heard = parts.filter((result: any) => result.isFinal === true).map((result: any) => String(result[0]?.transcript || '')).join(' ').trim();
      setInterim(parts.map((result: any) => String(result[0]?.transcript || '')).join(' ').trim());
    };
    recognition.onerror = (event: any) => {
      if (!isCurrent()) return;
      const error = String(event?.error || '');
      if (error === 'no-speech') { noSpeech(); return; }
      const blocked = error === 'not-allowed' || error === 'service-not-allowed';
      browserVoiceFailed(generation, blocked ? 'Browser microphone access is blocked. You can still type.'
        : error === 'audio-capture' ? 'Browser voice could not access the microphone. Check your device and retry.'
          : 'Browser speech recognition stopped. Tap to retry or keep typing.', blocked);
    };
    recognition.onend = async () => {
      if (!isCurrent()) return;
      if (!heard) { noSpeech(); return; }
      browserListener.current = null;
      browserNoSpeechRetries.current = 0;
      setInterim('');
      // Same filters as live voice: foreign-script noise and room talk get silence, and she keeps listening.
      if (foreignScriptNoise(heard, { cuisine: String(sessionRef.current.lastTurn?.constraints?.countryName || sessionRef.current.lastTurn?.cuisine || '') }) || (!languageAsk(heard) && !foodTalk(heard) && !followsThisCook(heard) && !lifeAsk(heard) && !/^(?:yes|yeah|yep|yup|no|nope|okay|ok|sure|next|repeat|back|go back|stop|pause|continue|resume|done|cancel|save|send|thanks?|thank you|hi|hello|hey|good morning|good evening|can you hear|what can you)\b/i.test(heard.trim()))) {
        logVoice('room-talk-ignored', heard.slice(0, 80));
        listenWithBrowser(generation);
        return;
      }
      const before = linesRef.current.at(-1)?.id || 0;
      setPhase('thinking');
      try { await answer(heard, () => browserVoiceCurrent(generation)); }
      catch { browserVoiceFailed(generation, 'I couldn’t finish that request. Tap to retry or type.'); return; }
      if (!browserVoiceCurrent(generation)) return;
      const reply = [...linesRef.current].reverse().find(line => line.id > before && line.role === 'chloe')?.text || '';
      if (reply) {
        setPhase('speaking');
        await speakEnglish(reply).catch(() => undefined);
      }
      if (!browserVoiceCurrent(generation)) return;
      listenWithBrowser(generation);
    };
    browserListener.current = owner;
    try { recognition.start(); }
    catch { return browserVoiceFailed(generation, 'Browser voice could not restart. Tap to retry or keep typing.'); }
    updateMicBlocked(false);
    setPhase('listening');
    return true;
  };
  const startBrowserVoice = () => {
    if (!browserRecognition()) return false;
    stopBrowserVoice();
    const generation = ++browserVoiceGeneration.current;
    browserVoiceOn.current = true;
    browserNoSpeechRetries.current = 0;
    setNote('Live voice is unavailable, so I’m listening through your browser. Speak now.');
    listenWithBrowser(generation);
    // A supported browser that failed to start has already shown its own precise error.
    return true;
  };

  // Two unclear live turns in a row (empty, noise, failed or stalled transcription) usually
  // mean this microphone and the live transcriber disagree. Chrome's own recognizer is a
  // different engine; switch to it rather than leaving the cook unheard.
  const unclearLiveTurn = () => {
    unclearLiveTurns.current += 1;
    if (unclearLiveTurns.current < 2 || !keepListening.current || !browserRecognition()) return false;
    unclearLiveTurns.current = 0;
    retryLiveVoice.current = false; // live voice connected but could not make out this microphone
    logVoice('switch-to-browser-voice');
    stopRealtime();
    keepListening.current = false;
    if (!startBrowserVoice()) return false;
    setNote('I’m having trouble hearing you clearly, so I switched to your browser’s speech recognition. Speak now.');
    return true;
  };

  useEffect(() => { if (!open) stopBrowserVoice(); }, [open]);
  useEffect(() => () => stopBrowserVoice(), []);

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
    setPhase('offline');
    setNote('Voice disconnected. Reconnecting… You can still type.');
    reconnectTimer.current = setTimeout(() => {
      reconnectTimer.current = null;
      if (keepListening.current) void startRealtime(undefined, true);
    }, Math.min(5000, 500 * 2 ** (reconnects.current - 1)));
  };

  const showPreparedVoiceReply = (turn: number) => {
    if (preparedVoiceReply.current?.turn !== turn) return false;
    const { text } = preparedVoiceReply.current;
    preparedVoiceReply.current = null;
    push('chloe', text);
    return true;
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
    if (type === 'microphone.silent') {
      const device = String(event?.device || '').replace(/^Default - /, '').slice(0, 80);
      logVoice('mic-silent', device);
      setNote(`I can’t hear anything from ${device ? `“${device}”` : 'your microphone'}. Pick a working microphone from the mic icon in your browser’s address bar, and check that your computer allows this browser to use the microphone. You can type meanwhile.`);
      return;
    }
    if (type === 'microphone.sound') {
      logVoice('mic-sound');
      setNote('I can hear you now. Go ahead.');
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
        if (type.endsWith('started')) {
          roomSpeech.current = {
            awaiting: true,
            earlierPlayback: playingRef.current || respondingRef.current,
            responseStartedForSpeech: false,
            clientCut: false,
            providerCut: false,
          };
          if (playingRef.current && Date.now() - playbackStartedAt.current >= 400) logVoice('barge-in');
        }
        if (type.endsWith('stopped')) {
          speechDeadline.current.wait(String(event.item_id || ''), 6500, () => {
            if (!keepListening.current || !realtime.current) return;
            logVoice('transcription-timeout');
            if (unclearLiveTurn()) return;
            setNote('I detected speech, but the words haven’t come through. You can speak again or type.');
          });
        }
      }
      return;
    }
    if (type === 'conversation.item.input_audio_transcription.failed') {
      speechDeadline.current.resolve(String(event.item_id || ''));
      if (keepListening.current) {
        logVoice('transcription-failed', String(event?.error?.message || event?.error?.code || event?.error?.type || 'no-detail').replace(/sk-[A-Za-z0-9_-]+/g, '').slice(0, 140));
        connectionClearAudio(realtime.current);
        if (unclearLiveTurn()) return;
        setPhase('listening');
        setNote('I caught sound but couldn’t make out the words. You can try again or type.');
      }
      return;
    }
    if (type === 'conversation.item.input_audio_transcription.completed') {
      speechDeadline.current.resolve(String(event.item_id || ''));
      const id = String(event.item_id || '');
      const heardRaw = normalizeSpokenZip(String(event.transcript || '').trim());
      const noise = foreignScriptNoise(heardRaw, { cuisine: String(sessionRef.current.lastTurn?.constraints?.countryName || sessionRef.current.lastTurn?.cuisine || '') });
      if (noise) logVoice('foreign-script-noise', heardRaw.slice(0, 60));
      const said = noise ? '' : heardRaw;
      logVoice(said ? 'transcript' : 'transcription-empty', said.slice(0, 140));
      const transcript = acceptTranscript(captions.current, id, said);
      if (!transcript.accept && transcript.reason === 'duplicate') {
        logVoice('duplicate-transcript');
        return;
      }
      if (id && transcript.accept) captions.current.add(id);
      const connection = realtime.current;
      if (!connection) return;
      if (!said) {
        if (id) connection.send({ type: 'conversation.item.delete', item_id: id });
        if (keepListening.current && !playingRef.current) {
          logVoice('transcription-empty');
          connectionClearAudio(connection);
          if (unclearLiveTurn()) return;
          setPhase('listening');
          setNote('I caught sound but couldn’t make out the words. You can try again or type.');
        }
        return;
      }
      const last = [...linesRef.current].reverse().find((line) => line.role === 'chloe');
      if (isChloeBackchannel(said, last?.text || '', Boolean(
        localPreferencePending.current || dictatedDraftRef.current || pendingAskRef.current || pantryDraftRef.current || weekDraftRef.current || inventoryThread.current.suggested || sessionRef.current.pendingMessage
      ))) {
        const heard = roomSpeech.current;
        roomSpeech.current = { awaiting: false, earlierPlayback: false, responseStartedForSpeech: false, clientCut: false, providerCut: false };
        for (const command of commandsAfterTranscript({ ...heard, admitted: false })) {
          if ('resume' in command && command.resume && playingLine.current) {
            dropModelCaption.current = true;
            ownedVoice.current = { turn: voiceTurn.current, text: playingLine.current };
            sayKitchenResult(playingLine.current, true);
            logVoice('answer-resumed');
          } else if (!('resume' in command && command.resume)) connection.send(command);
        }
        if (id) connection.send({ type: 'conversation.item.delete', item_id: id });
        logVoice('backchannel-ignored');
        return;
      }
      const awaitingZip = sessionRef.current.constraints?.awaitingZip === true || askedForZip(last?.text);
      const awaitingZipRemember = sessionRef.current.constraints?.awaitingZipRemember === true;
      const couponOwns = couponFollowUp(said, sessionRef.current.lastTurn);
      const priceTalk = couponOwns || mealDealIntent(said, sessionRef.current.constraints || {}) || groceryPriceIntent(said, {
        awaitingZip,
        preferredZip: preferredZipRef.current,
        sessionZip: sessionRef.current.location || (last?.text.match(/\bZIP (\d{5})\b/i)?.[1] || ''),
        dealActive: Boolean(priceDetails || sessionRef.current.constraints?.pricingItem) || /verified|Advertised deal|weekly ad|ZIP \d{5}/i.test(last?.text || ''),
        rememberedStores: sessionRef.current.constraints?.pricingStores || [],
        rememberedItem: sessionRef.current.constraints?.pricingItem || '',
        rememberedChannel: sessionRef.current.constraints?.pricingChannel || 'pickup',
        awaitingItems: sessionRef.current.constraints?.awaitingPriceItems === true,
      }) || zipRememberIntent(said, { awaitingRemember: awaitingZipRemember }) || confirmForgetZipAsk(said);
      const directed = keepListening.current && (Boolean(chloeNavigationIntent(said) && !(playingRef.current && isLikelyTtsEcho(said, last?.text || ''))) || Boolean(languageAsk(said) && !(playingRef.current && isLikelyTtsEcho(said, last?.text || ''))) || admitChloeAudio(said, {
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
      }) || Boolean(allergyDisclosure(said) && !(playingRef.current && isLikelyTtsEcho(said,last?.text||''))) || Boolean(singleNamedTimerIntent(said) && !(playingRef.current && isLikelyTtsEcho(said,last?.text||''))) || Boolean(localPreferenceIntent(said, localPreferencePending.current) && !(playingRef.current && isLikelyTtsEcho(said, last?.text || ''))) || Boolean(previewChloeCommerceIntent(said,accountId) && !(playingRef.current && isLikelyTtsEcho(said,last?.text||''))) || Boolean(diningIntent(said)) || (lifeAsk(said) && !(playingRef.current && isLikelyTtsEcho(said, last?.text || ''))) || (followsThisCook(said) && !(playingRef.current && isLikelyTtsEcho(said, last?.text || ''))) || Boolean(groceryOrderIntent(said)) || Boolean(nearbyZipPending.current && /^\s*\d{5}\s*[.!]?\s*$/.test(said)) || Boolean(priceTalk) || Boolean(inventoryThread.current.active && pantryProgressIntent(said) &&
        !(playingRef.current && isLikelyTtsEcho(said, last?.text || ''))) || (inventoryThread.current.awaitingItems && (isIngredientList(said)
        || /^(?:i|we) (?:still )?have /i.test(said)
        || (inventoryThread.current.checkIngredient && /^(?:\d|one\b|two\b|three\b|four\b|five\b)/i.test(said)))));
      if (!directed) {
        const heard = roomSpeech.current;
        roomSpeech.current = { awaiting: false, earlierPlayback: false, responseStartedForSpeech: false, clientCut: false, providerCut: false };
        const commands = commandsAfterTranscript({ ...heard, admitted: false });
        if (commands.some((command) => command.type === 'response.cancel')) dropModelCaption.current = true;
        for (const command of commands) {
          if ('resume' in command && command.resume && playingLine.current) {
            dropModelCaption.current = true;
            ownedVoice.current = { turn: voiceTurn.current, text: playingLine.current };
            sayKitchenResult(playingLine.current, true);
            logVoice('answer-resumed');
          } else if (!('resume' in command && command.resume)) connection.send(command);
        }
        if (id) connection.send({ type: 'conversation.item.delete', item_id: id });
        logVoice('room-audio-ignored', said);
        unclearLiveTurn();
        return;
      }
      unclearLiveTurns.current = 0;
      roomSpeech.current = { awaiting: false, earlierPlayback: false, responseStartedForSpeech: false, clientCut: true, providerCut: false };
      voiceSeenAt.current = Date.now();
      voiceTurn.current += 1;
      sessionRef.current = beginChloeTurn(sessionRef.current,'voice');
      ownedVoice.current = { turn: voiceTurn.current, text: '' };
      dropModelCaption.current = true;
      for (const interrupt of playbackInterruptEvents()) {
        if (interrupt.type === 'output_audio_buffer.clear') logVoice('client-playback-clear');
        connection.send(interrupt);
      }
      voiceRetried.current = false;
      playbackDeadline.current.cancel();
      reconnects.current = 0;
      logVoice('user-caption', said.slice(0, 140));
      setPhase('thinking');
      if (!playbackBlocked.current) setNote('');
      const urgent = foodSafetyReply(said);
      if (urgent) { push('user', said); replyWithRecipeFacts(urgent, true); return; }
      if (handleDestination(said, true)) return;
      if (followLanguageAsk(said, true)) return;
      if (/\b(?:captions?|voiceover|subtitles?)\b/i.test(said)) { push('user', said); replyWithRecipeFacts('That is a Studio video-editing request, not a grocery change. Open your clip in Studio for review. I haven’t edited or published any media.', true); return; }
      if (allergyDisclosure(said) && await handleAllergyContext(said, true)) return;
      if (await handleLocalPreference(said, true)) return;
      if (await handleLifeAsk(said, true)) return;
      if (await handleAllergyContext(said, true)) return;
      if (await confirmAdjacentPantry(said, true)) return;
      if (await handleDinnerPreviewEdit(said, true)) return;
      if (dinnerDraftIntent(said) && await productionTurn(said, true)) return;
      if(pendingMealGroceryRequest(said,sessionRef.current)){push('user',said);replyWithRecipeFacts('The revised recipe still needs verification. I’ll keep the previous shopping list as a reference, but I won’t use it for the new portions yet.',true);return;}
      if(singleNamedTimerIntent(said) && await productionTurn(said,true))return;
      if (chloePantryStatement(said) && /^(?:(?:i|we) (?:used|bought|discarded|threw away)\s+(?:\d|one\b|two\b|three\b|four\b|five\b|six\b|seven\b|eight\b|nine\b|ten\b)|add .+ to (?:my |the )?(?:pantry|my kitchen))/i.test(said) && await handleKitchenFollowUp(said)) return;
      const openCook = entry.current.getCookView?.();
      const recall = activeCookRecall(said.replace(/^(?:okay|ok)[, ]+/i,''), openCook);
      if (recall) {
        replyQueue.current?.blockForServerReply();
        ownedVoice.current = { turn: voiceTurn.current, text: recall };
        push('user', said);
        push('chloe', recall);
        sayKitchenResult(recall, true);
        return;
      }
      const route = voiceTurnRoute(said, { previous: sessionRef.current.lastTurn });
      if (route.kind === 'mic_check' || route.kind === 'hunger-banter' || route.kind === 'quiet-wait') {
        // Quick conversation keeps the active cook and recipe revision intact.
        speakLocalTurn(said, route.kind);
        return;
      }
      const kept = interpretChefChatTurn(said, { previous: sessionRef.current.lastTurn });
      const sameRecipe = Boolean(kept.recipeId && kept.recipeId === sessionRef.current.activeRecipeId);
      if (!sameRecipe) {
        welcomeVersion.current += 1;
        setWelcome(null);
      }
      const coached = embeddedStepCoach(said);
      if (coached?.instruction) lastCoached.current = coached.instruction;
      const cutting = cutQuestion(said);
      const stepAsk = asksCurrentStep(said);
      const stepLine = coached?.instruction || (stepAsk ? (openCook?.instruction || lastCoached.current) : '');
      const writtenStep = openCook?.instruction || lastCoached.current;
      if ((coached || stepAsk || cutting || (isBareStop(said) && !pendingAskRef.current))) {
        ownedVoice.current = { turn: voiceTurn.current, text: '' };
        replyQueue.current?.blockForServerReply();
        push('user', said);
        const line = isBareStop(said)
          ? (isSpeechStop(said) ? 'Okay. I’ll stop.' : 'Okay. I won’t keep going with that.')
          : cutting
            ? (writtenStep.toLowerCase().includes(cutting)
              ? writtenStep
              : `The written step doesn’t say how to cut the ${cutting}. I won’t guess a size.`)
            : (stepLine || 'The cooking step isn’t on this screen. Open the recipe step, then ask again.');
        if (stepLine) lastCoached.current = stepLine;
        if (isBareStop(said) && !isSpeechStop(said)) sessionRef.current.lastTurn = { ...(sessionRef.current.lastTurn || {}), mode: 'stopped' };
        ownedVoice.current = { turn: voiceTurn.current, text: line };
        push('chloe', line);
        sayKitchenResult(line, true);
        return;
      }
      if (/^(?:let me |i(?:'ll| will) )?type instead[.!]?$/i.test(said)) {
        push('user', said);
        setChatOpen(true);
        setTimeout(() => composerRef.current?.focus(), 60);
        keepListening.current = false;
        connection.mute(true);
        setPhase('paused');
        const line = 'The keyboard is open. Type what you want to cook.';
        ownedVoice.current = { turn: voiceTurn.current, text: line };
        push('chloe', line);
        sayKitchenResult(line, true);
        return;
      }
      if (await handleSmartCommerce(said,true)) return;
      if (await runPhase4(said, true)) return;
      if (!(pendingAskRef.current||pantryDraftRef.current||weekDraftRef.current||messageDraftRef.current||dictatedDraftRef.current) && mealDecision(said,sessionRef.current.mealTask,false)?.natural && await handleMealDecision(said,true)) return;
      if (await runPhase3(said, true)) return;
      const prior = sessionRef.current.lastTurn;
      const plan = voiceTurnRoute(said, { previous: prior });
      // Prices, store lookups and a ZIP answer belong to the grocery handler below, not to small talk.
      const groceryOwned = Boolean(priceTalk) || Boolean(groceryOrderIntent(said)) || (nearbyZipPending.current && /^\s*\d{5}\s*[.!]?\s*$/.test(said));
      if (plan.route === 'local' && !groceryOwned) {
        // Room talk that isn't food and isn't addressed to Chloe gets silence, not "not a recipe request".
        if (plan.kind === 'general' && !foodTalk(said) && !languageAsk(said)) { logVoice('room-talk-ignored', said.slice(0, 80)); return; }
        speakLocalTurn(said, plan.kind);
        return;
      }
      if (await runShopUtterance(said, true)) return;
      if (repeatActiveStep(said, true)) return;
      if (topicAside(said) || nearestStoreAsk(said) || priceTalk || /how (?:do|can) i (?:cook|make)\b/i.test(said) || /\bgrocery list\b/i.test(said)) {
        ownedVoice.current = { turn: voiceTurn.current, text: '' };
        replyQueue.current?.blockForServerReply();
      }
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
          if (realtime.current !== connection || turn !== voiceTurn.current || playingRef.current || respondingRef.current) return;
          greetingFallbackTurn.current = turn;
          push('chloe', naturalGreeting(said, { spoken: true }));
          setNote('Live audio hasn’t replied. You can keep talking or type here.');
        }, 7000);
        return;
      }
      // Stage 1 trusted path: same Cuisine agent / published cards as typed chat — never invent.
      if (needsTrustedStage1Lookup(said, { previous: prior }) || priceTalk) {
        const turn = voiceTurn.current;
        ownedVoice.current = { turn, text: '' };
        replyQueue.current?.blockForServerReply();
        push('user', said);
        if (!playbackBlocked.current) setNote('Checking that in Cuisine…');
        try {
          const [inventory, life, mealPlan] = await Promise.all([readConversationInventory(), kitchen.life().catch(() => null), kitchen.mealPlan().catch(() => null)]);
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
            recipes?: { id: string; title: string; cuisine?: string; minutes?: number | null; image?: string }[];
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
                  timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
                  mealPlan,
                  preferredZip: preferredZipRef.current || undefined,
                  zip: sessionRef.current.location || undefined,
                  awaitingZip,
                  items: items.length ? items : (typeof prior?.item === 'string' && prior.item ? [prior.item] : []),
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
                activeServings: Number(next.servings) > 0 ? Number(next.servings) : sessionRef.current.activeServings,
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
          const turnKind = String((result?.chefTurn as { kind?: string } | undefined)?.kind || '');
          if (turnKind === 'pantry' && realtime.current === connection && turn === voiceTurn.current) {
            const stored = await kitchen.pantry().catch(() => null);
            if (stored && realtime.current === connection && turn === voiceTurn.current) setKitchenGlance(stored);
          } else if (realtime.current === connection && turn === voiceTurn.current) setKitchenGlance(null);
          const offered = (result?.recipes || []).filter((recipe) => recipe?.id && recipe.title).slice(0, 3);
          if (offered.length && realtime.current === connection && turn === voiceTurn.current) {
            setWelcome({
              line: '',
              actions: [],
              cards: offered.map((recipe) => ({
                id: recipe.id,
                title: recipe.title,
                minutes: Number(recipe.minutes) || undefined,
                image: recipe.image || '',
                detail: recipe.cuisine || '',
              })),
            });
          }
          replyWithRecipeFacts(reply, true);
        } catch {
          if (realtime.current === connection && turn === voiceTurn.current) {
            sayKitchenResult('I couldn’t finish that Cuisine lookup just now. You can try again or type it.');
          }
        }
        return;
      }
      // Only food, cooking, shopping or planning talk (or her name) reaches the model. Anything else was
      // probably said to someone else in the room; answering it produced invented cooking advice.
      if (!foodTalk(said) && !followsThisCook(said) && !lifeAsk(said)) { logVoice('room-talk-ignored', said.slice(0, 80)); return; }
      push('user', said);
      ownedVoice.current = null;
      dropModelCaption.current = false;
      const factsTurn = voiceTurn.current;
      const cookFacts = await openCookFacts();
      if (realtime.current !== connection || factsTurn !== voiceTurn.current) return;
      connection.send({
        type: 'response.create',
        response: {
          instructions: spokenInstructions('Answer the cook’s last sentence about cooking in ' + LANGUAGE_NAMES[replyLanguage.current] + ' only. Do not mention language or translation. Do not say you see a pot, a stove, a sauce, or food simmering, and do not invent how long anything has cooked.' + cookFacts),
        },
      });
      return;
    } else if (type === 'response.output_audio_transcript.delta' || type === 'response.audio_transcript.delta') {
      const id = String(event.response_id || '');
      const heard = (replyWords.current.get(id) || '') + String(event.delta || '');
      replyWords.current.set(id, heard);
      const turn = responseTurns.current.get(id) ?? voiceTurn.current;
      if (replyLanguage.current !== 'en' || turn !== voiceTurn.current || languageFixedTurn.current === turn || !soundsForeign(heard)) return;
      // She was asked for English and is not speaking it: stop, and say it once more in English.
      languageFixedTurn.current = turn;
      logVoice('reply-drifted-language');
      if (event.item_id) captions.current.add(String(event.item_id));
      const owned = ownedVoice.current?.turn === turn ? ownedVoice.current.text : '';
      const connection = realtime.current;
      connection?.send({ type: 'response.cancel' });
      connection?.send({ type: 'output_audio_buffer.clear' });
      connection?.send({ type: 'response.create', response: owned ? readAloud(owned)
        : { instructions: spokenInstructions('Answer the cook’s last sentence in American English only.') } });
    } else if (type === 'response.created') {
      if (roomSpeech.current.awaiting) roomSpeech.current.responseStartedForSpeech = true;
      if (event.response?.id) {
        responseTurns.current.set(event.response.id, replyQueue.current?.activeTurn() ?? voiceTurn.current);
        replyQueue.current?.noteCreated(String(event.response.id));
      }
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
      playbackStartedAt.current = Date.now();
      voiceRetried.current = false;
      if (keepListening.current) setPhase('speaking');
    }
    else if (type === 'response.cancelled' || type === 'response.canceled') {
      respondingRef.current = false;
      logVoice('response-cancelled');
      replyQueue.current?.settleCancelled(String(event.response?.id || event.response_id || ''));
      recoverCancelledVoice();
      if (keepListening.current && !replyQueue.current?.activeTurn()) setPhase('listening');
    } else if (type === 'response.done') {
      respondingRef.current = false;
      replyWords.current.delete(String(event.response?.id || ''));
      logVoice('response-done', String(event.response?.status || ''));
      if (event.response?.status === 'cancelled' || event.response?.status === 'canceled') {
        replyQueue.current?.settleCancelled(String(event.response?.id || ''));
        recoverCancelledVoice();
        if (keepListening.current && !replyQueue.current?.activeTurn()) setPhase((current) => current === 'thinking' ? 'listening' : current);
        return;
      }
      if (keepListening.current && !replyQueue.current?.activeTurn()) setPhase((current) => current === 'thinking' ? 'listening' : current);
    } else if (type === 'output_audio_buffer.stopped' || type === 'output_audio_buffer.cleared') {
      if (type.endsWith('cleared') && roomSpeech.current.awaiting && !roomSpeech.current.clientCut && playingLine.current) {
        roomSpeech.current.providerCut = true;
      }
      logVoice(type.endsWith('cleared') ? 'audio-playback-cleared' : 'audio-playback-ended');
      if (playingRef.current) playbackStoppedAt.current = Date.now();
      playingRef.current = false;
      if (keepListening.current) setPhase('listening');
    } else if (type === 'response.output_audio_transcript.done' || type === 'response.audio_transcript.done') {
      const id = String(event.item_id || '');
      if (id && captions.current.has(id)) return;
      if (id) captions.current.add(id);
      const line = String(event.transcript || '').trim();
      if (line) playingLine.current = line;
      if (line) {
        const captionTurn = responseTurns.current.get(String(event.response_id || ''));
        if (captionTurn != null && captionTurn !== voiceTurn.current) return;
        if (greetingFallback.current && (responseTurns.current.get(String(event.response_id || '')) ?? voiceTurn.current) === voiceTurn.current) {
          clearTimeout(greetingFallback.current);
          greetingFallback.current = null;
        }
        if (preparedVoiceReply.current?.turn === (captionTurn ?? voiceTurn.current)) preparedVoiceReply.current = null;
        logVoice('assistant-caption');
        const expectedTurn = captionTurn ?? voiceTurn.current;
        if (keepListening.current && playbackTurn.current !== expectedTurn && !playbackBlocked.current) {
          playbackDeadline.current.wait(expectedTurn, 3500, () => {
            if (!keepListening.current || voiceTurn.current !== expectedTurn || playbackTurn.current === expectedTurn) return;
            logVoice('audio-playback-timeout');
            setNote('Chloe’s reply is in the chat, but audio playback hasn’t started.');
          });
        }
        if (dropModelCaption.current || (ownedVoice.current?.text && ownedVoice.current.turn === (captionTurn ?? voiceTurn.current))) return;
        if (inventedKitchenCaption(line)) {
          push('chloe', 'I can’t see your kitchen. There isn’t a pot in front of me. Tell me the dish you want.');
          return;
        }
        if (/\b(?:real-time access|online stores|guide you on how to find|visit the)\b/i.test(line)) return;
        if (greetingFallbackTurn.current !== (responseTurns.current.get(String(event.response_id || '')) ?? voiceTurn.current)) {
          push('chloe', line);
          const named = !sessionRef.current.lastTurn?.dish ? dishNamedIn(line) : null;
          if (named) sessionRef.current.lastTurn = { ...(sessionRef.current.lastTurn || {}), kind: 'recipe', dish: named.dish, recipeId: named.recipeId, displayOnly: true };
        } else {
          greetingFallbackTurn.current = -1;
          if (!playbackBlocked.current) setNote('');
        }
      }
    } else if (type === 'error') {
      const message = String(event?.error?.message || '');
      const code = String(event?.error?.code || '');
      const eventId = String(event?.error?.event_id || '');
      const detail = `${code} ${message}`;
      if (/already has an active response|conversation_already_has_active_response/i.test(detail)) {
        if (replyQueue.current?.defer(eventId)) return;
      }
      if (/no active response|response_cancel_not_active/i.test(detail)) {
        replyQueue.current?.releaseIfIdle();
        return;
      }
      if (replyQueue.current?.reject(eventId)) return;
      if (message && !/sk-|api[_-]?key|bearer|no active response/i.test(message)) {
        logVoice('realtime-error', detail.replace(/sk-[A-Za-z0-9_-]+/g, '').slice(0, 140));
        setNote('The voice service reported an error. You can keep typing here.');
      }
    }
    if (type !== 'response.done') return;
    const responseId = String(event.response?.id || '');
    const turn = responseTurns.current.get(responseId) ?? voiceTurn.current;
    responseTurns.current.delete(responseId);
    if (turn === voiceTurn.current && keepListening.current && event.response?.status === 'failed') {
      const shown = showPreparedVoiceReply(turn);
      setNote(shown ? 'The answer is here in text. Voice playback failed.' : 'I heard you, but my voice reply failed. You can keep talking or type here.');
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
      replyQueue.current?.finish(responseId);
      return;
    }
    replyQueue.current?.finish(responseId);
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
  const startRealtime = async (household = kitchen.life().catch(() => null), recovering = false) => {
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
    let startupStage = 'microphone permission';
    const deadline = setTimeout(() => {
      if (realtimeAbort.current !== abort || realtime.current) return;
      logVoice('realtime-setup-timeout', startupStage);
      if (recovering && startupStage !== 'microphone permission') { recoverLiveVoice(); return; }
      voiceUnavailable(startupStage === 'microphone permission'
        ? 'Microphone access timed out. Check browser permissions, then tap to retry or keep typing.'
        : 'Live voice connection timed out. Tap to retry or keep typing.');
    }, 70000);
    setVoiceEngine('connecting');
    setPhase('idle');
    voiceEngineRef.current = 'connecting';
    logVoice('realtime-connecting');
    setNote('Allow microphone access. You can cancel or type instead.');
    try {
      let resumedAfterDrop = false;
      const connection = await createVoiceTransport({
        token: async () => {
          const cook = (sessionRef.current as { lastTurn?: { cook?: Record<string, unknown> } })?.lastTurn?.cook || null;
          // Household preferences are optional for opening a voice session.
          let contextTimeout: ReturnType<typeof setTimeout> | undefined;
          const contextDeadline = new Promise<null>(resolve => {
            contextTimeout = setTimeout(() => resolve(null), 750);
          });
          const life = await Promise.race([household, contextDeadline]).finally(() => clearTimeout(contextTimeout));
          if (abort.signal.aborted) throw Object.assign(new Error('Voice setup was cancelled.'), { name: 'AbortError' });
          const { getStep } = entry.current;
          const recipeRevision = entry.current.recipeRevision || sessionRef.current.activeRecipeRevision;
          const recipeId = entry.current.recipeId || (recipeRevision ? sessionRef.current.activeRecipeId : undefined);
          const servings = sessionRef.current.activeServings || entry.current.servings;
          const step = getStep?.() ?? sessionRef.current.activeStep ?? undefined;
          const session = await chefApi.liveVoice({ mode: 'chloe', recipeId, recipeRevision, servings, step, cook, context: liveContext(life) }, abort.signal);
          if (!session.token) throw Error('The voice service returned an incomplete session.');
          return session.token;
        },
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
          const shown = showPreparedVoiceReply(voiceTurn.current);
          setNote(shown ? 'The answer is here in text. Voice playback failed.' : 'I heard you, but my voice reply didn’t come through. You can keep talking or type here.');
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
      retryLiveVoice.current = true;
      logVoice('realtime-ready');
      return true;
    } catch (error) {
      if (realtimeAbort.current !== abort) return false;
      realtimeAbort.current = null;
      abort.abort();
      const err = error as { name?: string; message?: string; status?: number; detail?: string };
      if (err.name === 'AbortError') return false;
      if (err.name === 'TimeoutError') {
        if (recovering && startupStage !== 'microphone permission') { recoverLiveVoice(); return false; }
        logVoice('realtime-connect-failed', startupStage);
        voiceUnavailable(startupStage === 'microphone permission'
          ? 'Microphone access timed out. Check browser permissions, then tap to retry or keep typing.'
          : 'Live voice connection timed out. Tap to retry or keep typing.');
        return false;
      }
      const detail = String(err.detail || err.message || '');
      const providerReason = String((err as {body?:{reason?:string}}).body?.reason || '');

      const blocked = err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError'
        || err.name === 'SecurityError' || /permission denied|microphone access (?:was )?(?:denied|blocked)/i.test(err.message || '');
      if (blocked) updateMicBlocked(true);
      const missingMic = err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError';
      const credit = providerReason === 'voice_credit_unavailable' || /credit_balance|insufficient_quota|out of API credit/i.test(detail);
      if (recovering && !blocked && !missingMic && !credit && (!err.status || err.status >= 500)) {
        logVoice('realtime-reconnect-failed', String(err.status || err.name || 'network'));
        recoverLiveVoice();
        return false;
      }
      const micReason = blocked
        ? 'microphone access was denied. Allow it in browser or device settings'
        : err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError' ? 'no microphone was found' : '';
      const reason = credit
        ? 'the voice account is out of credit'
        : (micReason || 'the live voice connection could not be established');
      logVoice('realtime-connect-failed', `${err.status || ''} ${reason}`);
      if (!blocked && !missingMic && err.status !== 409) {
        stopRealtime();
        keepListening.current = false;
        if (startBrowserVoice()) return false;
      }
      voiceUnavailable(blocked ? '' : reason === 'the voice account is out of credit'
          ? 'Live voice is out of API credit. You can keep typing here.'
          : micReason ? 'No microphone found. You can still type.'
            : err.status === 429 ? 'Voice is busy right now. Try again shortly, or keep typing.'
              : err.status === 409 ? 'This recipe changed. Reopen it, then try voice again.'
                : ['voice_authorization_failed','voice_request_rejected','voice_model_unavailable'].includes(providerReason) ? 'Live voice configuration needs attention. You can keep typing here.'
                  : 'Voice couldn’t connect. Tap the microphone to retry or keep typing.');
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
    if (yes && sessionRef.current.allergies.length) {
      const task = sessionRef.current.mealTask;
      const turn = voiceTurn.current;
      const loaded = pending.name === 'update_shopping_list' && pending.recipeRevision
        ? await fetchCurrentAllergyCard(pending.recipeId) : null;
      if (epoch !== opening.current || turn !== voiceTurn.current || pendingAskRef.current !== pending || task !== sessionRef.current.mealTask) return false;
      if (!loaded || !allergyRecipeIsScreened(sessionRef.current, loaded)) {
        setPendingAsk(null);
        replyWithRecipeFacts('I couldn’t verify the current ingredient revision against your reported restrictions. No list was saved.', spoken);
        return false;
      }
    }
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

  const sayKitchenResult = (message: string, exactSpeech = false) => {
    const connection = realtime.current;
    if (!connection) {
      push('chloe', message);
      return;
    }
    preparedVoiceReply.current = { turn: voiceTurn.current, text: message };
    const exact = exactSpeech || /\$\s?\d|\b(?:saved|already recorded|didn.?t confirm|couldn.?t confirm|My Kitchen is updated|discarded|Review cart)\b/i.test(message);
    if (playingRef.current) connection.send({ type: 'output_audio_buffer.clear' });
    if (!playbackBlocked.current) setNote('');
    connection.send({
      type: 'response.create',
      response: {
        ...(exact ? readAloud(message) : { instructions: spokenInstructions('Tell the cook this in your own words. Keep every amount, time, temperature, dish name, and result. Do not add a price, a save, an order, or a view of the stove that is not written here: ' + JSON.stringify(message)) }),
      },
    });
  };

  const recoverCancelledVoice = () => {
    if (replyQueue.current?.activeTurn()) return;
    const prepared = preparedVoiceReply.current;
    if (!prepared || prepared.turn !== voiceTurn.current || playbackTurn.current === voiceTurn.current) return;
    if (voiceRetried.current) {
      showPreparedVoiceReply(voiceTurn.current);
      if (keepListening.current) setNote('');
      return;
    }
    voiceRetried.current = true;
    sayKitchenResult(prepared.text);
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
      const readback = await kitchen.pantry();
      if (epoch !== opening.current) return;
      const rows = (items: PantryItem[]) => items.map(item => [item.id,item.name,String(item.amount),String(item.unit || ''),item.location || 'pantry']);
      if (JSON.stringify(rows(readback)) !== JSON.stringify(rows(result.items))) {
        setPantryDraft(null);
        sayKitchenResult('I couldn’t verify that update in My Kitchen. Please review the recorded quantities before trying again.');
        return;
      }
      setPantryDraft(null);
      if (saved) recordAction('Updated My Kitchen. ' + result.summary);
      sayKitchenResult(saved ? 'My Kitchen is updated. ' + (draft.action.type === 'batch-add' ? result.notes.join(' ') || result.summary : result.notes[0] || result.summary) : 'That pantry update was already recorded.');
    } catch {
      if (epoch === opening.current) sayKitchenResult('I couldn’t confirm the pantry update. Your preview is still here.');
    } finally { pantrySaving.current = false; }
  };

  const confirmAdjacentPantry = async (message: string, spoken: boolean) => {
    const draft = pantryDraftRef.current;
    if (!draft) return false;
    const competing = Boolean(pendingAskRef.current || weekDraftRef.current || messageDraftRef.current || dictatedDraftRef.current || phase4Draft.current || localPreferencePending.current || sessionRef.current.pendingMessage);
    const choice = adjacentPantryDecision(message, linesRef.current.at(-1), draft.action.summary, competing);
    if (!choice) return false;
    push('user', message);
    if (choice === 'no') {
      if (pantrySaving.current) replyWithRecipeFacts('The pantry save is already in progress.', spoken);
      else { setPantryDraft(null); replyWithRecipeFacts('Pantry draft discarded.', spoken); }
    } else await savePantryDraft();
    return true;
  };

  const isIngredientList = (message: string) => /^[\p{L}\d ,]+$/u.test(message) && /,|\band\b/i.test(message);

  const readConversationInventory = async () => {
    const enabled = await AsyncStorage.getItem('cuisine.chefUseKitchen').then(value => value !== 'off', () => false);
    const saved = enabled ? await kitchen.pantry().catch(() => null) : null;
    const { removed, confirmed, fridgeEmpty } = inventoryThread.current;
    return { saved, status: inventoryStatus(saved), rows: conversationInventory(saved, removed, confirmed, fridgeEmpty) as PantryItem[] };
  };

  const handleInventoryTurn = async (message: string, spoken: boolean) => {
    // "I have eggs, spinach and onions. What can I cook?" names foods and asks for ideas in one turn.
    const trailingAsk = message.match(/^(.+?)[.!,;]?\s+(?:so )?(?:what (?:can|could|should) (?:i|we) (?:cook|make)(?: with (?:that|those|them|it|these))?|any ideas|surprise (?:me|us))\s*[?.!]*$/i);
    const stated = trailingAsk ? trailingAsk[1].trim() : message;
    const brief = pantryMealBrief(message);
    let intent = brief || trailingAsk ? { kind: 'ideas' as const } : inventoryIntent(message);
    const memory = inventoryThread.current;
    const task = sessionRef.current.constraints?.pantryMeal;
    let progression = memory.active && !intent ? pantryProgressIntent(message) : '';
    if (progression === 'status' && !task?.title) progression = '';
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
    const statement = spokenPantryStatement(stated, {
      inKitchenConversation: memory.active || memory.awaitingItems ||
        /\b(?:ingredients|pantry|fridge|what (?:you|do you) have)\b/i.test(lastChloe?.text || ''),
    });
    const amountOnly = (statement || message).trim().match(/^([0-9]+(?:\.[0-9]+)?|one|two|three|four|five|six|seven|eight|nine|ten)(?: (g|kg|grams?|lbs?|pounds?|oz|ounces?|cups?|pieces?))?[.!]?$/i);
    const supplied = memory.checkIngredient && amountOnly
      ? [amountOnly[1], amountOnly[2], memory.checkIngredient].filter(Boolean).join(' ')
      : statement || undefined;
    // “eggs and spinach in my fridge”: where the food is is not part of its name.
    const entered = String(brief?.foods || supplied || (!intent && memory.awaitingItems
      && (isIngredientList(message) || (memory.enteringItems && /^[\p{L}\d ]+$/u.test(message))) ? message : ''))
      .replace(/\s+(?:in|on|inside) (?:my|the|our) (?:fridge|freezer|pantry|kitchen|cupboard|refrigerator|cabinet)s?[.!]*$/i, '');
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
        const titles = matches.map(({ recipe }) => recipe.title);
        reply(titles.length === 1 ? `I have one good option for you: ${titles[0]}.` : `I have ${titles.length} good options for you: ${titles.join(', ')}.`);
        setWelcome({
          line: '',
          cards: matches.map(({ recipe, readiness }) => ({
            id: recipe.id,
            title: recipe.title,
            minutes: Number(recipe.minutes) || undefined,
            servings: pickServings || recipe.servings,
            image: recipe.image,
            detail: readiness.missing.length
              ? `Still need ${readiness.missing.slice(0, 2).map((item) => item.name).join(', ')}`
              : readiness.unknown.length
                ? `Check ${readiness.unknown[0].name}`
                : 'Uses your kitchen ingredients',
          })),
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
    const namedSave = message.trim().match(/^save (.+) on (monday|tuesday|wednesday|thursday|friday|saturday|sunday)[.!]?$/i);
    if (namedSave) {
      const epoch = opening.current;
      const turn = voiceTurn.current;
      push('user', message);
      const title = namedSave[1].trim();
      const weekday = namedSave[2].toLowerCase();
      const index = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].indexOf(weekday);
      const dayName = weekday.charAt(0).toUpperCase() + weekday.slice(1);
      try {
        const found = await chefApi.recipes({ q: title });
        const needle = title.toLowerCase();
        const recipe = (found.recipes || []).find((item) => item.title.toLowerCase() === needle)
          || (found.recipes || []).find((item) => item.title.toLowerCase().includes(needle));
        if (!recipe?.id) {
          sayKitchenResult(`I couldn’t find a published recipe named ${title}, so I didn’t save a meal.`);
          return true;
        }
        const full = await chefApi.recipe(recipe.id);
        if (epoch !== opening.current || turn !== voiceTurn.current || !full.recipe?.id) return true;
        await addToPlan(full.recipe, index, 'dinner');
        const stored = (await kitchen.mealPlan()) as Week | null;
        const saved = (stored?.days || []).find((day) => day.day === index + 1 && (day.meal || 'dinner') === 'dinner' && day.id === full.recipe.id);
        sayKitchenResult(saved ? `${dayName} is saved as ${saved.title}. It is in the meal plan on this device.` : 'The meal plan did not keep that dinner, so I won’t say it was saved.');
      } catch {
        if (epoch === opening.current) sayKitchenResult('I couldn’t save that meal. The plan was not changed.');
      }
      return true;
    }
    if (pantryDraftRef.current && /^confirm (?:the |my )?pantry update[.!]?$/i.test(message)) {
      push('user', message);
      await savePantryDraft();
      return true;
    }
    const epoch = opening.current;
    const turn = voiceTurn.current;
    const sentence = chloePantryStatement(message.split(/[.!?]\s+/)[0]);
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
        if (!/^(?:i|we) bought\b/i.test(sentence) && /\band\s+(?:\d|one\b|two\b|three\b|four\b|five\b|six\b|seven\b|eight\b|nine\b|ten\b)/i.test(sentence)) {
          sayKitchenResult('I need to check one pantry quantity at a time, so I won’t combine those into an incorrect stock record. Tell me the first item and amount.');
          return true;
        }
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

  const startMealBasket = async (message: string, spoken: boolean) => {
    if (couponFollowUp(message, sessionRef.current.lastTurn)) return false;
    const intent = mealDealIntent(message, sessionRef.current.constraints || {});
    if (!intent) return false;
    if (intent.kind === 'sources') {
      push('user', message);
      setMealPanel((panel) => panel ? { ...panel, sourcesOpen: true } : panel);
      replyWithRecipeFacts('The sources are on the card. I only list a page I actually checked.', spoken);
      return true;
    }
    push('user', message);
    const previous = sessionRef.current.constraints?.mealDeal;
    if (previous?.dish === intent.dish) {
      intent.have = [...new Set([...(previous.have || []), ...(intent.have || [])])];
      if (previous.skipCoupon) intent.skipCoupon = true;
    }
    if (!validZip(intent.zip)) {
      sessionRef.current = mergeChloeSession(sessionRef.current, { constraints: { awaitingZip: true, mealDeal: intent } });
      replyWithRecipeFacts('What ZIP code should I use? I’ll compare pickup prices for that meal.', spoken);
      return true;
    }
    if (!intent.stores.length) {
      replyWithRecipeFacts('Name the stores to compare. I can check Kroger for a local price, and I’ll label any other price that isn’t verified for that store.', spoken);
      return true;
    }
    mealAbort.current?.abort();
    const controller = new AbortController();
    mealAbort.current = controller;
    const requestId = String(++mealRequest.current);
    const saved = { ...intent, zip: intent.zip };
    sessionRef.current = mergeChloeSession(sessionRef.current, {
      location: intent.zip,
      constraints: { awaitingZip: false, mealDeal: saved },
    });
    setPriceDetails(null);
    setMealPanel({
      requestId, running: true, title: intent.dish, servings: intent.servings, zip: intent.zip,
      fulfillment: intent.fulfillment, stores: intent.stores, rows: [], sourcesOpen: Boolean(intent.showSites), itemsOpen: false,
    });
    let announced = false;
    const stock = intent.useInventory ? await kitchen.pantry().catch(() => []) : [];
    if (requestId !== String(mealRequest.current)) return true;
    try {
      await readMealEvents(`${getApiUrl()}/api/shopping/meal`, {
        dish: intent.dish,
        servings: intent.servings,
        zip: intent.zip,
        retailers: intent.stores,
        fulfillment: intent.fulfillment,
        have: intent.have,
        useInventory: intent.useInventory,
        inventory: intent.useInventory ? conversationInventory(stock || [], inventoryThread.current.removed, inventoryThread.current.confirmed, inventoryThread.current.fridgeEmpty) : [],
        skipCoupon: intent.skipCoupon,
        recipeId: sessionRef.current.activeRecipeId || '',
        requestId,
      }, (event) => {
        if (requestId !== String(mealRequest.current)) return;
        if (event.type === 'speech' && event.speech) {
          setMealPanel(null);
          replyWithRecipeFacts(event.speech, spoken);
          return;
        }
        if (event.type === 'row' && !announced) {
          announced = true;
          replyWithRecipeFacts(openingLine(intent), spoken);
        }
        if (event.type === 'card' && event.card?.speech) replyWithRecipeFacts(event.card.speech, spoken);
        setMealPanel((panel) => reduceMealSearch(panel, event));
      }, controller.signal);
    } catch (error) {
      if (controller.signal.aborted) {
        setMealPanel((panel) => panel && panel.requestId === requestId ? { ...panel, running: false, stopped: true } : panel);
        return true;
      }
      replyWithRecipeFacts(error instanceof Error ? error.message : 'I couldn’t finish that store check.', spoken);
    }
    setMealPanel((panel) => panel && panel.requestId === requestId && panel.running ? { ...panel, running: false, stopped: true } : panel);
    return true;
  };

  const replyWithRecipeFacts = (message: string, spoken: boolean) => {
    if (spoken && realtime.current) {
      ownedVoice.current = { turn: voiceTurn.current, text: message };
      sayKitchenResult(message, true);
      push('chloe', message);
      return;
    }
    push('chloe', message);
  };

  const showPhaseCards = (recipes: { id: string; title: string; minutes?: number; cuisine?: string; servings?: number; image?: string }[], servings?: number) => {
    setWelcome({
      line: '',
      actions: [],
      cards: recipes.slice(0, 3).map((recipe) => ({
        id: recipe.id,
        title: recipe.title,
        minutes: Number(recipe.minutes) || undefined,
        servings: servings || Number(recipe.servings) || undefined,
        image: recipe.image || '',
        detail: recipe.cuisine || '',
      })),
    });
  };

  const approvePhase4Draft = async (spoken: boolean) => {
    const draft = phase4Draft.current;
    if (!draft) return false;
    phase4Draft.current = null;
    const stock = await kitchen.pantry().catch(() => null);
    if (!stock || JSON.stringify(stock) !== draft.before) {
      replyWithRecipeFacts('My Kitchen changed since that draft. Nothing was added. Take a new photo if you still want to add those groceries.', spoken);
      return true;
    }
    const ready = draft.items.filter((item) => item.amount);
    const blank = draft.items.filter((item) => !item.amount).map((item) => item.name);
    if (!ready.length) {
      replyWithRecipeFacts(`Nothing was added. ${blank.length ? `These still need a quantity: ${blank.join(', ')}.` : 'The draft had no quantities.'}`, spoken);
      return true;
    }
    const next = [...stock];
    for (const item of ready) {
      next.push({ id: `photo-${draft.id}-${item.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, name: item.name, amount: item.amount, unit: item.unit || '', location: (item.location || 'pantry') as 'fridge' | 'freezer' | 'pantry', source: 'photo' });
    }
    const saved = await kitchen.commitPantry(next, 'Approved photo groceries', draft.id);
    const names = ready.map((item) => `${item.amount} ${item.name}`).join(', ');
    replyWithRecipeFacts(saved ? `Added once: ${names}.${blank.length ? ` Still blank, not added: ${blank.join(', ')}.` : ''}` : 'That photo draft was already saved, so I didn’t add it again.', spoken);
    return true;
  };

  const runPhase4 = async (message: string, spoken: boolean) => {
    if (phase4Draft.current && /^(?:yes|yes save it|save it)[.!]?$/i.test(message.trim())) {
      push('user', message);
      await approvePhase4Draft(spoken);
      return true;
    }
    const ask = phase4Ask(message);
    if (!ask) return false;
    phase4Task.current = ask.task;
    setPhotoDraft('');
    setPhotoAdult(true);
    setPhotoRequest(phase4Subject(ask.task));
    push('user', message);
    replyWithRecipeFacts(phase4PhotoAsk(ask.task), spoken);
    return true;
  };

  const runPhase3 = async (message: string, spoken: boolean) => {
    const previous = sessionRef.current.lastTurn as { constraints?: Record<string, unknown>; options?: { id: string; title: string; minutes?: number }[]; dish?: string; recipeId?: string; servings?: number; cuisine?: string } | undefined;
    const ask = phase3Ask(message, previous);
    if (!ask) return false;
    push('user', message);
    const saveTurn = (turn: Record<string, unknown>) => {
      sessionRef.current = mergeChloeSession(sessionRef.current, {
        ...(turn.recipeId ? {
          activeRecipeId: String(turn.recipeId),
          activeServings: Number(turn.servings) > 0 ? Number(turn.servings) : sessionRef.current.activeServings,
        } : {}),
        lastTurn: turn,
      });
    };
    if (ask.id === '041' || ask.id === '043') {
      const found = await chefApi.recipes({ q: 'lunch', meal: 'lunch', time: '15' }).catch(() => null);
      if (!found) {
        replyWithRecipeFacts('I couldn’t check the published lunches just now. Try that again.', spoken);
        return true;
      }
      const exclude = ask.id === '043' ? (previous?.options || []).map((option) => option.id) : [];
      const choices: Recipe[] = phase3Shortlist(found.recipes, { vegetarian: ask.id === '043', excludeIds: exclude });
      const line = phase3DiscoveryLine(choices, { vegetarian: ask.id === '043' });
      const pick = choices[0];
      showPhaseCards(choices);
      saveTurn({
        kind: 'decide',
        phase3: ask.id,
        dish: pick?.title,
        recipeId: pick?.id,
        servings: pick?.servings,
        options: choices.map((recipe) => ({ id: recipe.id, title: recipe.title, minutes: recipe.minutes })),
        constraints: ask.constraints,
        line,
      });
      replyWithRecipeFacts(line, spoken);
      return true;
    }
    if (ask.id === '042') {
      const recipeId = previous?.recipeId || sessionRef.current.activeRecipeId;
      const loaded = recipeId ? await chefApi.recipe(recipeId).catch(() => null) : null;
      const recipe = loaded?.recipe;
      const inventory = await readConversationInventory().catch(() => ({ rows: [], status: 'unavailable' }));
      const review = recipe ? pantryReadiness(recipe, inventory.rows, { servings: recipe.servings, assumeStaples: true }) : { lines: [], assumed: [] };
      const missing = (review.lines || []).filter((line: { state?: string; name?: string }) => line.state === 'missing').map((line: { name?: string }) => line.name || '');
      const assumed = (review.assumed || []).map((name: string) => name);
      const line = phase3PantryLine(recipe, missing, assumed);
      if (recipe) showPhaseCards([recipe], Number(recipe.servings) || undefined);
      saveTurn({ ...(previous || {}), phase3: '042', constraints: { ...(previous?.constraints || {}), usePantry: true, missing }, line });
      replyWithRecipeFacts(line, spoken);
      return true;
    }
    if (ask.id === '044' || (ask.id === '045' && ask.ask === 'method')) {
      const loaded = await chefApi.recipe(String(ask.recipeId)).catch(() => null);
      const recipe = loaded?.recipe;
      if (!recipe) {
        replyWithRecipeFacts(`I couldn’t load ${ask.dish} from the catalog.`, spoken);
        return true;
      }
      const line = ask.id === '044' ? phase3MbongoLine(recipe) : phase3EruLine(recipe, 'method');
      showPhaseCards([recipe], recipe.servings);
      saveTurn({ kind: 'recipe', phase3: ask.id, dish: recipe.title, recipeId: recipe.id, servings: recipe.servings, line });
      replyWithRecipeFacts(line, spoken);
      return true;
    }
    if (ask.id === '045' && ask.ask === 'dried') {
      const loaded = await chefApi.recipe('eru').catch(() => null);
      const recipe = loaded?.recipe;
      const line = recipe ? phase3EruLine(recipe, 'dried') : 'I couldn’t load the published Eru, so I won’t invent a dried-leaf version for four.';
      if (recipe) showPhaseCards([recipe], recipe.servings);
      saveTurn({ kind: 'recipe', phase3: '045', dish: recipe?.title || 'Eru', recipeId: recipe?.id || 'eru', servings: recipe?.servings, line });
      replyWithRecipeFacts(line, spoken);
      return true;
    }
    if (ask.id === '046') {
      const second = phase3Second(previous, ask.index ?? 1);
      if (!second.recipeId) {
        replyWithRecipeFacts(second.line, spoken);
        return true;
      }
      const epoch = opening.current, turn = voiceTurn.current, revision = sessionRef.current.turnRevision;
      const loaded = await chefApi.recipe(second.recipeId).catch(() => null);
      if (epoch !== opening.current || turn !== voiceTurn.current || !chloeTurnMatches(sessionRef.current, revision)) return true;
      const recipe = loaded?.recipe;
      if (!recipe || recipe.id !== second.recipeId || recipe.quality?.status === 'blocked' || !recipe.ingredients?.length || !recipe.steps?.length || recipe.title.trim().toLocaleLowerCase() !== String(second.title || '').trim().toLocaleLowerCase()) {
        replyWithRecipeFacts(`I couldn’t verify the current card for ${second.title}. I won’t open a different dish.`, spoken);
        return true;
      }
      showPhaseCards([recipe], recipe.servings);
      saveTurn({ kind: 'recipe', phase3: '046', dish: recipe.title, recipeId: recipe.id, recipeRevision: recipe.revision, servings: recipe.servings, options: previous?.options, line: second.line });
      replyWithRecipeFacts(second.line, spoken);
      return true;
    }
    if (ask.id === '047') {
      const recipeId = previous?.recipeId || sessionRef.current.activeRecipeId;
      if (!recipeId) {
        replyWithRecipeFacts('Which recipe should I make for six?', spoken);
        return true;
      }
      const loaded = await chefApi.recipe(recipeId).catch(() => null);
      const recipe = loaded?.recipe;
      const line = `I’ll keep ${recipe?.title || previous?.dish || 'this recipe'} and use the amounts for 6.`;
      if (recipe) showPhaseCards([recipe], 6);
      saveTurn({ ...(previous || {}), phase3: '047', dish: recipe?.title || previous?.dish, recipeId, servings: 6, line });
      replyWithRecipeFacts(line, spoken);
      return true;
    }
    if (ask.id === '048') {
      const cook = entry.current.getCookView?.();
      const recipeId = entry.current.recipeId || previous?.recipeId || sessionRef.current.activeRecipeId;
      const loaded = recipeId && (!cook?.title || ask.step) ? await chefApi.recipe(recipeId).catch(() => null) : null;
      const recipe = loaded?.recipe;
      const servings = Number(entry.current.servings) || Number(previous?.servings) || Number(sessionRef.current.activeServings) || recipe?.servings;
      const title = cook?.title || recipe?.title || previous?.dish;
      const line = ask.step ? phase3CreoleStep(recipe, servings) : phase3CreoleAck(title ? { title } : recipe, servings);
      if (recipe && !cook?.title) showPhaseCards([recipe], servings);
      saveTurn({ ...(previous || {}), phase3: '048', dish: title, recipeId, servings, cuisine: recipe?.cuisine || previous?.cuisine, ...(cook?.title ? { step: cook.step } : {}), constraints: { ...(previous?.constraints || {}), replyLanguage: 'ht' }, line, displayOnly: true });
      if (spoken) replyQueue.current?.blockForServerReply();
      replyWithRecipeFacts(line, spoken);
      const hint = transcriptionUpdate({ cuisine: recipe?.cuisine || previous?.cuisine || '', language: 'ht' });
      if (hint && realtime.current) {
        realtime.current.send(hint);
        logVoice('transcription-language', 'ht');
      }
      return true;
    }
    return false;
  };

  const rememberedDishId = (message: string) => {
    const name = selectedDishName(message) || message;
    return resolveCookDish(name)?.recipeId || writtenRecipeFor(name)?.id;
  };

  const lookupChloeRecipe = async (dish: string, onWriting?: () => void) => {
    const id = rememberedDishId(dish);
    const known = id ? await chefApi.recipe(id).catch(() => null) : null;
    if (known?.recipe?.id && !requestedVersionMiss(dish, known)) return known;
    const result = await resolvePublicRecipe(dish, {}, onWriting);
    if (result.status === 'needs_clarification') {
      const choices = (result.clarifications || []).map(choice => choice.label || choice.name).join(', ');
      throw new Error(`Which version should I use?${choices ? ' ' + choices : ''}`);
    }
    if (result.status !== 'ready' || !result.recipe?.id) {
      throw new Error(result.error || `I couldn’t verify a complete recipe for ${dish}.`);
    }
    const resolved = await chefApi.recipe(result.recipe.id);
    if (!resolved?.recipe?.id) throw new Error(`I couldn’t load the verified recipe for ${dish}. Try the recipe catalog again.`);
    return resolved;
  };

  const captureSelectedDish = async (message: string, spoken: boolean) => {
    const declared = declaredMeal(message);
    const name = declared?.dish || selectedDishName(message) || chloeRecipeRequest(message) || resolveCookDish(message)?.name;
    if (!name) return false;
    const epoch = opening.current;
    const turn = voiceTurn.current;
    if (spoken) {
      ownedVoice.current = { turn, text: '' };
      replyQueue.current?.blockForServerReply();
    }
    push('user', message);
    let waitLine: ReturnType<typeof setTimeout> | undefined;
    try {
      // Writing a recipe Cuisine does not have takes minutes. Say so, instead of going quiet.
      let writing = false;
      let saidAt = 0;
      const { recipe } = await lookupChloeRecipe(name, () => {
        writing = true;
        waitLine = setTimeout(() => {
          if (epoch !== opening.current || turn !== voiceTurn.current) return;
          saidAt = Date.now();
          replyWithRecipeFacts(`I don’t have a recipe for ${name} yet, so I’m preparing one now. It can take a few minutes. You can ask me something else while you wait.`, spoken);
        }, 4000);
      });
      clearTimeout(waitLine);
      // Let that sentence finish before reading the recipe.
      if (spoken && saidAt) await new Promise((resolve) => setTimeout(resolve, Math.max(0, saidAt + 11000 - Date.now())));
      if (epoch !== opening.current) return true;
      if (turn !== voiceTurn.current) {
        if (writing) setNote(`${recipe.title} is ready. Ask for it again and I’ll open it.`);
        return true;
      }
      if (recipe.quality?.status === 'blocked' || !recipe.ingredients.length) {
        replyWithRecipeFacts(`I found ${recipe.title}, but its ingredient list needs review before we shop from it.`, spoken);
        return true;
      }
      // Naming the same dish again keeps the servings the cook already chose.
      const keptServings = sessionRef.current.activeRecipeId === recipe.id ? Number(sessionRef.current.activeServings) || 0 : 0;
      const servings = declared?.servings || keptServings || recipe.servings;
      const howTo = /how (?:do|can) i (?:cook|make)/i.test(message);
      setPendingAsk(null);
      if (sessionRef.current.activeRecipeId !== recipe.id || sessionRef.current.activeServings !== servings) {
        savedListRef.current = '';
        setSavedListId('');
      }
      sessionRef.current = mergeChloeSession(sessionRef.current, {
        mealTask: sessionRef.current.mealTask ? { ...sessionRef.current.mealTask, recipeId: recipe.id, revision: recipe.revision || '', servings, ingredientsMissing: false } : null,
        activeRecipeId: recipe.id, activeRecipeRevision: recipe.revision, activeServings: servings, activeStep: howTo && recipe.steps?.length ? 0 : null,
        lastTurn: { kind: 'recipe', dish: recipe.title, recipeId: recipe.id, recipeRevision: recipe.revision, servings, cuisine: recipe.cuisine },
      });
      const minutes = Number(recipe.minutes) || ((Number(recipe.prepMinutes) || 0) + (Number(recipe.cookMinutes) || 0)) || undefined;
      const simplified = recipe.preparationStyle === 'simplified' || (recipe.tags || []).some((tag) => /simplified/i.test(String(tag)));
      setWelcome({
        line: '',
        actions: [],
        cards: [{
          id: recipe.id,
          title: recipe.title,
          minutes,
          servings,
          image: recipe.image || '',
          detail: [recipe.cuisine, simplified ? 'Simplified' : ''].filter(Boolean).join(' · '),
        }],
      });
      const hint = transcriptionUpdate({ cuisine: recipe.cuisine || '', language: replyLanguage.current });
      if (hint && realtime.current) {
        realtime.current.send(hint);
        logVoice('transcription-hint', recipe.cuisine || '');
      }
      replyWithRecipeFacts(cookHowReply(recipe, { howTo, servings }), spoken);
    } catch (error) {
      clearTimeout(waitLine);
      if (epoch === opening.current && turn === voiceTurn.current) replyWithRecipeFacts(error instanceof Error && /^(Which version|I couldn’t verify|I couldn’t load the verified recipe)/.test(error.message) ? error.message : `I couldn’t verify the recipe for ${name} just now. Try the catalog again.`, spoken);
    }
    return true;
  };

  const showMealActions = (recipeId: string, title: string, recipe?: { image?: string; minutes?: number; detail?: string; reply?: string; servings?: number }) => {
    setWelcome({ line: title, recipe, actions: [
      ...(recipeId ? [{ label: 'View recipe', run: () => closeMode(`/home/recipe/${encodeURIComponent(recipeId)}${recipe?.servings ? `?servings=${recipe.servings}` : ""}`) }] : []),
      { label: 'Pick something else', run: () => { void answer('Pick something else'); } },
    ] });
  };

  const handleMealDecision = async (message: string, spoken: boolean) => {
    const greeting = isCasualHello(message);
    const openCook=entry.current.getCookView?.();
    if (greeting && openCook) return false;
    const current = sessionRef.current.mealTask;
    let decision = sessionRef.current.allergies.length ? allergyMealDecision(message,sessionRef.current) : mealDecision(message, current, greeting);
    if (!decision) return false;
    const epoch=opening.current, turn=voiceTurn.current, turnRevision=sessionRef.current.turnRevision;
    const sameTurn=()=>epoch===opening.current && turn===voiceTurn.current && chloeTurnMatches(sessionRef.current,turnRevision);
    push('user', message);
    if (decision.pauseAction) {
      if (decision.pauseAction==='pause') {sessionRef.current=mergeChloeSession(sessionRef.current,{mealTask:{...current,status:'paused'}});replyWithRecipeFacts(openCook ? `Of course. I’ll keep step ${openCook.step+1} of ${openCook.title}. Your active timers stay independent.` : 'Of course. I’ll keep this meal and its restrictions here.',spoken);return true;}
      if(openCook?.instruction){replyWithRecipeFacts(`We’re on step ${openCook.step+1} of ${openCook.title}. ${openCook.instruction}`,spoken);return true;}
      if(current?.awaitingTime){replyWithRecipeFacts('We were keeping dinner easy. How many minutes do you have?',spoken);return true;}
      if(current?.recipeId){
        const last=[...linesRef.current].reverse().find(row=>row.role==='chloe')?.text||'';
        if(decision.pauseAction==='show' && /^show me[.!]?$/i.test(message) && last!==current.recommendation && !last.includes(current.options?.[0]?.title||'__no_recipe__')) {replyWithRecipeFacts('Do you mean the selected recipe or the last kitchen result?',spoken);return true;}
        const loaded=await chefApi.recipe(current.recipeId).catch(()=>null);
        if(!sameTurn())return true;
        const card=loaded?.recipe;
        if(!card || card.id!==current.recipeId || !card.ingredients?.length || !card.steps?.length || card.quality?.status==='blocked'){replyWithRecipeFacts(`We selected ${current.options?.[0]?.title||'a recipe'}, but I couldn’t verify its card right now. Your meal context is still here.`,spoken);return true;}
        if(current.revision && current.revision!==card.revision){replyWithRecipeFacts('That recipe has changed since we chose it. Open the current version for review before changing ingredients or shopping.',spoken);showMealActions(card.id,card.title,{image:card.image,minutes:card.minutes,servings:current.requestedServings||current.servings});return true;}
        const reply=current.recommendation||`${card.title}, for ${current.requestedServings||current.servings||card.servings}.`;
        sessionRef.current=mergeChloeSession(sessionRef.current,{mealTask:{...current,status:'ready'}});
        replyWithRecipeFacts(reply,spoken);
        showMealActions(card.id,card.title,{image:card.image,minutes:card.minutes,reply,servings:current.requestedServings||current.servings});return true;
      }
      // A paused request before a result can resume from the same saved restrictions.
      decision={...decision,pauseAction:'',resume:false};
    }
    if(decision.awaitingTime){sessionRef.current=mergeChloeSession(sessionRef.current,{mealTask:{...decision,taskId:current?.taskId||`meal-${turnRevision}`,status:'clarifying'}});replyWithRecipeFacts('Let’s make this easy. How much time do you have: ten minutes, or almost no cooking?',spoken);return true;}
    const oldSavedList=savedListRef.current;
    const oldPreview=Boolean(pendingAskRef.current);
    setPendingAsk(null);
    const task={...decision,taskId:current?.taskId||`meal-${turnRevision}`,status:'reading',previousRecipeId:current?.recipeId||current?.previousRecipeId||'',options:[] as {id:string;title:string;minutes?:number;why?:string}[],recipeId:'',revision:'',recommendation:'',kitchenChecked:Boolean(decision.kitchenChecked||current?.kitchenChecked)};
    sessionRef.current=mergeChloeSession(sessionRef.current,{mealTask:task,...(task.natural?{activeRecipeId:'',activeRecipeRevision:'',activeServings:null}:{})});
    if(task.natural)setWelcome(null);
    const stillCurrent=()=>sameTurn()&&sessionRef.current.mealTask===task;
    if(spoken&&!playbackBlocked.current)setNote('Checking My Kitchen…');
    const [inventory,memory]=await Promise.all([readConversationInventory(),task.natural?localPreferenceStore.read().catch(()=>null):Promise.resolve(null)]);
    if(!stillCurrent())return true;
    const effective=effectiveMealTask(task,memory);
    const applied=effective.task;
    const kitchenOk = inventory.status === 'stocked' || inventory.status === 'unlogged';
    let recipe: Recipe | undefined;
    let option: {id:string;title:string;minutes?:number;why?:string} | undefined;
    let writtenCatalog = false;
    if (task.natural) {
      const life=await kitchen.life().catch(()=>null);
      if(!stillCurrent())return true;
      // Keep a previously selected verified card on count/constraint changes when it still fits.
      const retainedId=current?.recipeId||current?.previousRecipeId;const retained=retainedId?await chefApi.recipe(retainedId).catch(()=>null):null;
      if(!stillCurrent())return true;
      const prior=retained?.recipe;
      if(prior && prior.id===retainedId && mealTaskCardMatches(applied,prior) && (!life || !blockedReason(prior,life)))recipe=prior;
      if(!recipe){
        const result=await searchPublishedCatalog({q:applied.dish||'',meal:applied.meal,cuisine:applied.cuisine||'',time:applied.minutes||0,diet:applied.diets.join(','),avoid:(applied.avoid||[]).join(',')},0,'',48).catch(()=>null);
        if(!stillCurrent())return true;
        if(spoken&&!playbackBlocked.current)setNote('');
        if(!result){replyWithRecipeFacts('I couldn’t reach the recipe catalog. Your meal restrictions are still here; we can try again without changing them.',spoken);return true;}
        recipe=(result.recipes||[]).find(row=>mealTaskCardMatches(applied,row)&&(!life||!blockedReason(row,life)));
        if(!recipe){replyWithRecipeFacts(`I couldn’t find a published ${task.dish||task.meal||'meal'} matching all your restrictions. I can try another dish, but I haven’t relaxed your rules.`,spoken);return true;}
        writtenCatalog=Boolean(result.writtenCatalog);
      }
      if (sessionRef.current.allergies.length) {
        const latest = await fetchCurrentAllergyCard(recipe.id);
        if (!stillCurrent()) return true;
        if (!latest?.revision || !mealTaskCardMatches(applied, latest) || (life && blockedReason(latest,life))) {
          replyWithRecipeFacts('I couldn’t verify the current published ingredients against your restrictions. I won’t relax them or suggest this recipe.', spoken);
          return true;
        }
        recipe = latest;
      }
      if(spoken&&!playbackBlocked.current)setNote('');
      option={id:recipe.id,title:recipe.title,minutes:recipe.minutes};
    } else {
      const result = await makeLiveHandlers({groceryInventory:inventory.rows,ask:()=>undefined}).read('recommend_recipes', {
        request:['Recommend',task.cuisine,task.lateLunch?'late lunch':task.meal,'recipes',task.minutes?`under ${task.minutes} minutes`:'',...task.diets,...task.gearMissing.map((gear:string)=>`without ${gear}`)].filter(Boolean).join(' '),
        equipment_only:task.equipment || undefined,strict_cuisine:task.cuisine || undefined,
        exclude_ids:task.rejected.map((item:{id:string})=>item.id).join(',') || undefined,
        exclude_families:[...new Set(task.rejected.map((item:{title:string})=>mealFamily(item.title)).filter(Boolean))].join(',') || undefined,
      });
      if (!stillCurrent()) return true;
      if (spoken && !playbackBlocked.current) setNote('');
      [option]=mealTaskOptions(result.result?.options);
      if (!option) { const label=[task.cuisine === 'Japan'?'Japanese':task.cuisine,task.lateLunch?'late lunch':task.meal || 'meal'].filter(Boolean).join(' '); replyWithRecipeFacts(`I couldn’t find a different published ${label} recipe right now.`,spoken); return true; }
      const found=await chefApi.recipe(option.id).catch(()=>null);
      if (!stillCurrent()) return true;
      recipe=found?.recipe;
      if (!recipe?.ingredients.length || recipe.quality?.status === 'blocked') {replyWithRecipeFacts(`I found ${option.title}, but I couldn’t verify its recipe card just now.`,spoken);return true;}
    }
    const servings=applied.servings || recipe.servings;
    const changedSelection=current?.recipeId!==recipe.id || current?.servings!==servings || (current?.revision||'')!==(recipe.revision||'');
    if(changedSelection){savedListRef.current='';setSavedListId('');}
    const readiness=pantryReadiness(recipe,inventory.rows,{servings,assumeStaples:false});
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
    const requested = task.natural ? task.requestedServings : task.servings;
    const askGuests = task.natural && !requested && /\b(?:coming|guest|friend|sister|brother)\b/i.test(message);
    const restrictions = task.natural ? [...applied.diets, ...applied.gearMissing.map((gear:string)=>`without ${gear}`), ...(applied.avoid || []).map((food:string)=>`no ${food}`), ...(applied.excludedFoods||[]).map((food:string)=>`without ${food}`)] : [];
    const restrictionLine = restrictions.length ? ` I’ll keep ${restrictions.join(', ')}.` : '';
    const guestLine = task.natural && task.vegetarianGuests ? ` This vegetarian version works for ${task.vegetarianGuests} vegetarian ${task.vegetarianGuests===1?'guest':'guests'} and the rest of the table.` : '';
    const memoryLine=task.ignoreSavedDiet?' I’m not applying your saved usual diet to this meal; the saved preference is unchanged.':effective.used.length?` I used your saved ${effective.used.join(', ')} preferences on this device.${!task.requestedServings&&effective.used.includes('household size')?` I’ll use ${servings} ${servings===1?'serving':'servings'} from that setting.`:''}`:'';
    const allergyLine = task.natural && (applied.allergenExclusions||[]).length ? ` I’m excluding published recipes listing ${(applied.allergenExclusions||[]).join(', ')}, but prepared ingredients and cross-contact need label checking; I can’t guarantee an allergy-safe meal.` : task.natural && (applied.avoid || []).includes('peanuts') ? ' Check packaged ingredients and cross-contact if this is an allergy.' : '';
    const reply = recommendation.replace(/^dinner\.\s+/i, '') + restrictionLine + guestLine + memoryLine + allergyLine + (requested ? ` I’ll plan for ${requested} ${requested === 1 ? 'person' : 'people'}.` : '') + (askGuests ? ' How many people are eating?' : '') + (writtenCatalog ? ' This is from the bundled written catalog because the live catalog is unavailable.' : '');
    sessionRef.current = mergeChloeSession(sessionRef.current, {
      activeRecipeId: recipe.id,
      activeRecipeRevision: recipe.revision || '',
      activeServings: servings,
      activeStep: null,
      mealTask: {
        ...task,
        status:'ready',
        previousListId:changedSelection&&oldSavedList?oldSavedList:current?.previousListId||'',
        shoppingNeedsReview:changedSelection&&Boolean(oldSavedList||oldPreview),
        effectiveRestrictions:restrictions,
        recipeId: recipe.id,
        revision: recipe.revision || '',
        servings,
        options: [option],
        recommendation: reply,
        kitchenChecked: priorKitchen || kitchenOk,
      },
    });
    replyWithRecipeFacts(reply, spoken);
    showMealActions(recipe.id, recipe.title, { image: recipe.image, minutes: option.minutes, detail: kitchenAside.trim(), reply, servings });
    return true;
  };

  const handleDinnerPreviewEdit = async (message: string, spoken: boolean) => {
    const plan = weekDraftRef.current;
    if (!plan) return false;
    if (/^(?:yes[, ]+)?(?:apply|save|confirm) (?:my |this |the )?(?:plan|week)[.!]?$/i.test(message.trim())) {
      push('user', message);
      const result = await saveWeekDraft(spoken);
      if (!result.ok) replyWithRecipeFacts(result.error || 'I couldn’t confirm the calendar save.', spoken);
      else if (!spoken) replyWithRecipeFacts(result.grocery ? 'I applied the plan and updated the shopping list. No order was placed.' : 'I applied the plan, but the shopping list could not be updated.', false);
      return true;
    }
    const edit = dinnerPreviewEdit(message);
    if (!edit) return false;
    push('user', message);
    if (savingWeek.current) { replyWithRecipeFacts('The week is already saving. Wait for the result before editing.', spoken); return true; }
    const days = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
    const weekday = (date: string) => days[new Date(date + 'T00:00:00').getDay()];
    const selected = plan.placements.find(item => item.meal === 'dinner' && weekday(item.date) === edit.day);
    if (edit.kind === 'leftover') {
      replyWithRecipeFacts(`How many portions are left, and when was the food cooked and refrigerated? I haven’t changed ${edit.day} or saved the plan.`, spoken);
      return true;
    }
    if (!selected) { replyWithRecipeFacts(`There is no new ${edit.day} dinner in this preview. I haven’t changed the calendar.`, spoken); return true; }
    const epoch = opening.current, turn = voiceTurn.current, revision = sessionRef.current.turnRevision;
    try {
      let replacement: string | null = null;
      if (edit.kind === 'quick') {
        const used = new Set(plan.placements.map(item => item.recipe.id));
        const choices = await suggestVoiceWeek('any','dinner',accountId,{maxMinutes:30});
        if (epoch !== opening.current || turn !== voiceTurn.current || !chloeTurnMatches(sessionRef.current,revision) || weekDraftRef.current !== plan) return true;
        const quick = choices.recipes.find(recipe => !used.has(recipe.id) && Number(recipe.minutes) > 0 && Number(recipe.minutes) <= 30);
        if (!quick) { replyWithRecipeFacts('I couldn’t find another published quick dinner within your settings. The preview is unchanged.', spoken); return true; }
        replacement = quick.id;
      }
      const items = plan.placements.flatMap(item => item === selected && edit.kind === 'cancel' ? [] : [{ recipe_id: item === selected && replacement ? replacement : item.recipe.id, weekday: weekday(item.date), meal: item.meal, servings:item.cookFor }]);
      if (!items.length) { setWeekDraft(null); weekDraftRef.current = null; replyWithRecipeFacts('I discarded the last dinner from the preview. Nothing was saved.', spoken); return true; }
      const revised = await draftVoiceWeek(items, plan.saveRecipes, plan.start);
      if (epoch !== opening.current || turn !== voiceTurn.current || !chloeTurnMatches(sessionRef.current,revision) || weekDraftRef.current !== plan) return true;
      if (revised.signature !== plan.signature || revised.expired !== plan.expired) { replyWithRecipeFacts('Your saved calendar changed. Ask for a fresh preview before applying it.', spoken); return true; }
      const newPlacement = revised.placements.find(item=>item.date === selected.date && item.meal === 'dinner');
      if (edit.kind === 'quick' && (!newPlacement || !(Number(newPlacement.recipe.minutes) > 0 && Number(newPlacement.recipe.minutes) <= 30))) { replyWithRecipeFacts('The current published recipe no longer fits 30 minutes. The preview is unchanged.', spoken); return true; }
      weekDraftRef.current = revised; setWeekDraft(revised);
      replyWithRecipeFacts(edit.kind === 'cancel' ? `I removed ${selected.recipe.title} from the ${edit.day} preview.${selected.replaces ? ' The existing calendar meal is unchanged.' : ' That dinner slot stays open.'} Other planned meals are unchanged; nothing is saved yet.` : `I replaced the ${edit.day} preview with ${newPlacement?.recipe.title} (${newPlacement?.recipe.minutes} minutes), keeping ${selected.cookFor} servings. Other days are unchanged; I haven’t moved the former dish to another date or saved the calendar.`, spoken);
    } catch { if (epoch === opening.current && turn === voiceTurn.current) replyWithRecipeFacts('I couldn’t verify the updated published meals. The previous preview is unchanged.', spoken); }
    return true;
  };

  const handleGroceryFollowUp = async (message: string, spoken = false) => {
    const draftedWeek = sessionRef.current.lastTurn as { kind?: string; saved?: boolean; weekStart?: string; slots?: Record<string, { recipeId?: string; meal?: string; title?: string }> } | undefined;
    if (draftedWeek?.kind === 'week-plan' && draftedWeek.saved !== true && /^(?:yes[, ]+)?(?:apply|save|confirm) (?:my |this |the )?(?:plan|week)[.!]?$/i.test(message.trim())) {
      push('user', message);
      const recipes = Object.entries(draftedWeek.slots || {}).flatMap(([weekday, slot]) => (
        slot?.recipeId ? [{ recipe_id: slot.recipeId, weekday, meal: slot.meal || 'dinner', servings: 2 }] : []
      ));
      if (!recipes.length) {
        replyWithRecipeFacts('There’s no dish on the draft yet, so I won’t save the week.', spoken);
        return true;
      }
      const preview = await weekAction('draft_week_meals', { recipes, save_recipes: 'no', start: draftedWeek.weekStart || '' });
      if (!preview.ok) {
        replyWithRecipeFacts('error' in preview && typeof preview.error === 'string' ? preview.error : 'Could not prepare your week.', spoken);
        return true;
      }
      const write = await saveWeekDraft(spoken);
      const saved = await kitchen.mealPlan().catch(() => null) as { start?: string; days?: { id?: string; title?: string; day?: number }[] } | null;
      const placed = (saved?.days || []).map((day) => `${day.title} on day ${day.day}`).join(', ');
      replyWithRecipeFacts(placed ? `Saved ${placed}. Week starts ${saved?.start}.` : write?.error || 'I couldn’t read the saved week back.', spoken);
      return true;
    }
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
      const mealNow = new Date().getHours() < 14 ? 'lunch' : 'dinner';
      const day = Math.floor(Date.now() / 86400000);
      // A plain catalog page is alphabetical (every pick started with "A"). The discover seed draws
      // from the whole catalog; a fresh seed per ask gives new ideas when the cook asks again.
      const catalogFirst = await searchPublishedCatalog({ q: '', meal: mealNow }, 0, `chloe-${mealNow}-${Date.now()}`).catch(() => null);
      const pool = (catalogFirst?.recipes || []).filter((recipe) => recipe?.id && recipe?.title && !isMealSide(recipe, mealNow));
      const rotated = pool.map((recipe, index) => ({ recipe, rank: ((index + 1) * 2654435761 + day * 40503) % 4294967296 }))
        .sort((a, b) => a.rank - b.rank).map(entry => entry.recipe);
      const platesFirst: typeof pool = [];
      for (const recipe of rotated) {
        if (platesFirst.length >= 3) break;
        if (!recipe.cuisine || !platesFirst.some(pick => pick.cuisine === recipe.cuisine)) platesFirst.push(recipe);
      }
      for (const recipe of rotated) if (platesFirst.length < 3 && !platesFirst.includes(recipe)) platesFirst.push(recipe);
      const result = platesFirst.length ? { ok: true, result: { options: platesFirst.map((recipe) => ({ id: recipe.id, title: recipe.title, minutes: recipe.minutes, why: recipe.cuisine || '' })) } } : await makeLiveHandlers({ ask: () => undefined }).read('recommend_recipes', { request: message });
      if (epoch !== opening.current || turn !== voiceTurn.current || sessionRef.current.mealTask !== task) return true;
      let options = mealTaskOptions((result.result as { options?: unknown } | undefined)?.options);
      if (platesFirst.length) showPhaseCards(platesFirst);
      if (!options.length) {
        const meal = mealNow;
        const catalog = catalogFirst;
        const plates = platesFirst;
        if (plates.length) {
          options = plates.map((recipe) => ({ id: recipe.id, title: recipe.title, minutes: recipe.minutes, why: recipe.cuisine || meal }));
          showPhaseCards(plates);
        } else if (!catalog && !result.ok) {
          replyWithRecipeFacts('I couldn’t reach the recipe catalog just now. Ask again in a moment.', spoken);
          return true;
        }
      }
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
    if (travel && !/\b(?:grocery|shopping) list\b/i.test(message)) {
      push('user', message);
      replyWithRecipeFacts(travel === 'driving'
        ? 'I can keep going by voice. We can review store products and checkout when you’re parked.'
        : 'We can pick up with your grocery list or continue cooking.', spoken);
      return true;
    }
    if (travel && /\b(?:grocery|shopping) list\b/i.test(message)) {
      push('user', message);
      const dish = String(sessionRef.current.lastTurn?.dish || '').trim();
      replyWithRecipeFacts(dish
        ? `I’ll use the measured ingredients from ${dish}. Checkout waits until you’re parked.`
        : 'Which dish should the grocery list be for? I won’t invent one. Checkout waits until you’re parked.', spoken);
      return true;
    }
    const lastChloe = [...linesRef.current].reverse().find((line) => line.role === 'chloe');
    const awaitingZip = sessionRef.current.constraints?.awaitingZip === true || askedForZip(lastChloe?.text);
    const awaitingRemember = sessionRef.current.constraints?.awaitingZipRemember === true;
    if (confirmForgetZipAsk(message)) {
      push('user', message);
      const pending = zipRemovalRef.current;
      zipRemovalRef.current = null;
      if (!pending || pending !== preferredZipRef.current) {
        replyWithRecipeFacts('There’s no matching ZIP removal waiting for confirmation.', spoken);
        return true;
      }
      try {
        await kitchen.clearGroceryZip();
        preferredZipRef.current = '';
        sessionRef.current = mergeChloeSession(sessionRef.current, {
          location: '', constraints: { awaitingZip: false, awaitingZipRemember: false },
        });
        if (sessionRef.current.lastTurn?.kind === 'grocery-prices') sessionRef.current.lastTurn = undefined;
        replyWithRecipeFacts('I cleared the saved grocery ZIP on this device.', spoken);
      } catch {
        replyWithRecipeFacts('I couldn’t clear the saved ZIP. Ask me to forget it again to retry.', spoken);
      }
      return true;
    }
    const remember = zipRememberIntent(message, { awaitingRemember });
    if (remember) {
      const epoch = opening.current;
      const turn = voiceTurn.current;
      push('user', message);
      if (remember.kind === 'forget') {
        const zip = preferredZipRef.current;
        zipRemovalRef.current = zip || null;
        replyWithRecipeFacts(zip ? `Say “confirm forget my ZIP” to remove saved ZIP ${zip}.` : 'There’s no saved grocery ZIP on this device.', spoken);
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

    const couponTurn = sessionRef.current.lastTurn as { lookupPurpose?: string; quantityOffer?: { offer?: { retailer: string; product: string; dealNote: string; minQuantity?: number }; item?: string }; item?: string } | undefined;
    if (couponFollowUp(message, couponTurn) === 'coupon-ask' || couponFollowUp(message, couponTurn) === 'coupon-zip') return false;
    if (buyTwoQuestion(message)) {
      push('user', message);
      const offer = couponTurn?.lookupPurpose === 'coupon' ? couponTurn.quantityOffer : (couponTurn?.quantityOffer || priceDetails?.quantityOffer);
      replyWithRecipeFacts(buyTwoReply(offer, couponTurn?.item), spoken);
      return true;
    }

    if (budgetZipReply(message, sessionRef.current.lastTurn)) {
      return false;
    }

    const price = groceryPriceIntent(message, {
      awaitingZip,
      preferredZip: preferredZipRef.current,
      sessionZip: sessionRef.current.location || (lastChloe?.text.match(/\bZIP (\d{5})\b/i)?.[1] || ''),
      dealActive: Boolean(priceDetails || sessionRef.current.constraints?.pricingItem) || /verified|Advertised deal|weekly ad|ZIP \d{5}/i.test(lastChloe?.text || ''),
      rememberedStores: sessionRef.current.constraints?.pricingStores || [],
      rememberedItem: sessionRef.current.constraints?.pricingItem || '',
      rememberedChannel: sessionRef.current.constraints?.pricingChannel || 'pickup',
      awaitingItems: sessionRef.current.constraints?.awaitingPriceItems === true,
    });
    if (price && !nearbyZipPending.current && !groceryOrderIntent(message)?.item && groceryOrderIntent(message)?.kind !== 'nearby-retailers') {
      const epoch = opening.current;
      const turn = voiceTurn.current;
      push('user', message);
      const namedItem = groceryPriceIngredient(message) || ('item' in price ? price.item : '');
      const whole = /\b(?:whole list|what i.m missing|missing ingredients)\b/i.test(message);
      const pricingItem = whole ? '' : namedItem || sessionRef.current.constraints?.pricingItem || '';
      const pricingStores = price.stores?.length ? price.stores : (sessionRef.current.constraints?.pricingStores || []);
      const namedFoods = 'items' in price && Array.isArray(price.items) ? price.items : groceryPriceFoods(message);
      const pricingItems = whole ? [] : (namedFoods.length ? namedFoods : namedItem && namedItem !== sessionRef.current.constraints?.pricingItem ? [namedItem] : sessionRef.current.constraints?.pricingItems || (pricingItem ? [pricingItem] : []));
      sessionRef.current = mergeChloeSession(sessionRef.current, { constraints: { pricingItem, pricingItems, pricingStores, pricingChannel: price.channel } });
      if (price.kind === 'places') {
        const store = price.stores?.[0] || 'that store';
        replyWithRecipeFacts(`I’ll check ${store} locations serving ${price.zip}. ZIP-level distance is approximate, and this lookup doesn’t quote a price.`, spoken);
        return true;
      }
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
      const items = pricingItems.length ? pricingItems : groceryPriceItems(preview, list);
      setPriceDetails(null);
      if (!items.length) {
        sessionRef.current = mergeChloeSession(sessionRef.current, { constraints: { awaitingPriceItems:true, awaitingZipRemember:false } });
        replyWithRecipeFacts(`ZIP ${price.zip} for ${price.channel === 'in-store' ? 'in-store shopping' : price.channel}. Which groceries should I compare? Name the items or make a grocery list first. I haven’t priced an empty basket.`, spoken);
        return true;
      }
      sessionRef.current = mergeChloeSession(sessionRef.current, { constraints: { awaitingPriceItems:false } });
      const query = new URLSearchParams({
        zip: price.zip,
        channel: price.channel || 'pickup',
        stops: String(price.stops || 1),
        retailers: pricingStores.join(','),
      });
      for (const item of items) query.append('item', item);
      const fallback = `The price lookup for ZIP ${price.zip} didn’t complete. Say “check the prices again” to retry.`;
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
          quantityOffer?: NonNullable<typeof priceDetails>['quantityOffer'];
          publicSources?: { store: string; product: string; url: string; priceCents?: number }[];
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
      const publicSources = result?.comparison?.publicSources || [];
      if (result && (publicSources.length || advertised.length || result.quotes?.length || result.places?.length)) {
        setPriceDetails({
          zip: price.zip,
          quantityOffer: result.comparison?.quantityOffer,
          places: result.places,
          quotes: [
            ...publicSources.map((source) => ({
              store: source.store, product: source.product, url: source.url,
              evidence: source.priceCents === undefined ? 'link' as const : 'online' as const,
              amount: source.priceCents === undefined ? undefined : source.priceCents / 100,
            })),
            ...advertised.map((offer) => ({
              store: offer.store,
              url: offer.link,
              flyer: true,
              evidence: 'online' as const,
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
    const followupZip = nearbyZipPending.current && /^\s*\d{5}\s*[.!]?\s*$/.test(message) ? message.match(/\d{5}/)?.[0] : undefined;
    nearbyZipPending.current = false;
    const orderIntent = groceryOrderIntent(followupZip ? 'Find grocery stores near ' + followupZip : message);
    if (orderIntent) {
      const epoch = opening.current;
      const turn = voiceTurn.current;
      push('user', message);
      if (sessionRef.current.constraints?.driving) {
        replyWithRecipeFacts('I’ll keep your list here so you can review the cart when you’re parked.', spoken);
        return true;
      }
      if (orderIntent.kind === 'nearby-retailers') {
        const zip = orderIntent.zip || preferredZipRef.current || sessionRef.current.location || '';
        if (!/^\d{5}$/.test(zip)) {
          nearbyZipPending.current = true;
          replyWithRecipeFacts('What’s your five-digit ZIP code? I’ll check which stores are near you.', spoken);
          return true;
        }
        try {
          const result = await requestJson<{ retailers: { key: string; name: string }[]; provider?: string }>(
            `${getApiUrl()}/api/shopping/retailers?zip=${encodeURIComponent(zip)}&country=US`, {}, 'I couldn’t check nearby stores.', 12000);
          if (epoch === opening.current && turn === voiceTurn.current) {
            const names = result.retailers.slice(0, result.provider === 'kroger' ? 4 : 8).map(store => store.name);
            if (result.provider === 'kroger') {
              replyWithRecipeFacts(names.length
                ? `Kroger stores near ${zip}: ${names.join('; ')}. That list is Kroger’s own stores only. I can check prices there, or you can ask for egg or milk prices to compare other chains.`
                : `Kroger lists no stores near ${zip}. Try another ZIP code.`, spoken);
              return true;
            }
            replyWithRecipeFacts(names.length
              ? 'Instacart lists ' + names.join(', ') + ' near ' + zip + '. Ask me to open Instacart with your grocery list. Products, pickup or delivery times and final prices are confirmed there.'
              : 'Instacart returned no stores for ' + zip + '. Try another ZIP code, or shop from your saved list.', spoken);
          }
        } catch (error) {
          if (epoch === opening.current && turn === voiceTurn.current) replyWithRecipeFacts(error instanceof Error ? error.message : 'I couldn’t check nearby stores.', spoken);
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
        replyWithRecipeFacts(groceryOrderSpeech({ intent: orderIntent, kroger, instacart, listReady, nearby: choice?.mode === 'shopping-list' ? [choice.id] : [] }), spoken);
        if (choice?.mode === 'shopping-list' && listReady && Platform.OS === 'web') {
          try {
            const listId = savedListRef.current;
            const list = listId ? (await kitchen.groceryLists()).find((item) => item.id === listId) : undefined;
            const checklist = list?.items || (!listId && sessionRef.current.constraints?.approvedWeekGroceries
              ? (await kitchen.shop()).filter(item => item.source === 'plan') : []);
            const items = checklist.filter((item) => !item.done).map(({ name, amount }) => ({ name, amount }));
            if (items.length) {
              const sent = await requestJson<{ url: string }>(`${getApiUrl()}/api/shopping/instacart`, {
                method: 'POST', body: JSON.stringify({ items, title: list?.title }),
              }, 'Couldn’t prepare that Instacart list.', 16000);
              if (epoch === opening.current && turn === voiceTurn.current && sent.url) window.location.assign(sent.url);
            } else if (epoch === opening.current && turn === voiceTurn.current) {
              replyWithRecipeFacts('I need a saved list with items left to buy before I can send it to Instacart.', spoken);
            }
          } catch (error) {
            if (epoch === opening.current) replyWithRecipeFacts(error instanceof Error ? error.message : 'I couldn’t send that list to Instacart.', spoken);
          }
        } else if (choice?.browse && Platform.OS === 'web') {
          window.open(choice.browse, '_blank', 'noopener');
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
          const items = orderIntent.item ? [orderIntent.item] : checklist.filter(item => !item.done).map(({ name, amount }) => ({ name, amount: amount || '' }));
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
        let recipe: Recipe;
        try {
          recipe = (namedRecipe ? await lookupChloeRecipe(namedRecipe.dish)
            : await chefApi.recipe(id!, task ? task.recipeId === id ? task.revision || undefined : undefined : id === sessionRef.current.activeRecipeId ? sessionRef.current.activeRecipeRevision || undefined
              : id === entry.current.recipeId ? entry.current.recipeRevision || undefined : undefined)).recipe;
        } catch (error) {
          const local = !namedRecipe && id ? writtenRecipeById(id) : null;
          if (!local?.ingredients?.length) throw error;
          recipe = local;
        }
        if (epoch !== opening.current || turn !== voiceTurn.current) return true;
        if (sessionRef.current.allergies.length) {
          const latest = await fetchCurrentAllergyCard(recipe.id);
          if (epoch !== opening.current || turn !== voiceTurn.current || task !== sessionRef.current.mealTask) return true;
          if (!latest || !allergyRecipeIsScreened(sessionRef.current, latest)) {
            setPendingAsk(null);
            replyWithRecipeFacts('I couldn’t re-verify that selected recipe against your reported restrictions. Choose the recipe again before creating or saving a measured grocery list.', spoken);
            return true;
          }
          recipe = latest;
        }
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
            const amount = shown.converted ? [shown.amount, shown.unit].filter(Boolean).join(' ') : amountLabel(shown.amount, shown.unit, item.name);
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
        if (epoch === opening.current && turn === voiceTurn.current) {
          const raw = error instanceof Error ? error.message : '';
          replyWithRecipeFacts(/failed to fetch|network|load failed|timeout/i.test(raw)
            ? 'I couldn’t reach Cuisine, so that grocery list was not saved.'
            : (raw || 'I couldn’t prepare that recipe’s grocery list.'), spoken);
        }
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
    const tuesday = lastTuesdayAsk(message);
    const intent = cookingMemoryIntent(message);
    if (!intent && !tuesday) return false;
    const epoch = opening.current;
    const turn = voiceTurn.current;
    push('user', message);
    let reply: string;
    if (tuesday) {
      const date = lastTuesdayDate(Intl.DateTimeFormat().resolvedOptions().timeZone);
      const plan = await kitchen.mealPlan().then(value => ({ value })).catch(() => null);
      const meal = dinnerOnDate(plan?.value, date);
      reply = !plan ? 'I couldn’t read your saved meal plan just now.'
        : meal ? `Your saved dinner for Tuesday, ${date}, was ${meal.title}.`
          : `I don’t have a saved dinner for Tuesday, ${date}.`;
    } else if (intent === 'current-step') {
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
        if (isSessionControl(message) === 'continue') {
          // A return without a stored cook is still a conversation resume.
          // Preserve the existing task; do not replace it with a new greeting.
          keepListening.current = true;
          reply(localVoiceLine(message, 'continue'));
        } else {
          reply('Hey, I’m here. What are you in the mood for?');
        }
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
    if (epoch !== opening.current || welcomeVersion.current !== version || !proactiveEnabled(suggestions)) return;
    const meal = sessionRef.current.mealTask;
    if (meal?.delegated) {
      showMealActions(meal.recipeId, meal.options?.[0]?.title || '');
      return;
    }
    const tonight = week && pendingPlanMeals({ ...week, start: week.start || isoDay(startOf(week)) }, isoDay(new Date())).find(entry => (!entry.meal || entry.meal === 'dinner') && !entry.kind);
    const openingLine = chloeOpening({ active, guide, outcome, dinner: tonight, returning: linesRef.current.length > 0, stocked: inventory.status === 'stocked' });
    const send = (text: string) => () => { void answer(text); };
    if (['hello','new'].includes(openingLine.kind) && inventory.saved) {
      const [plan, outcomes, seen] = await Promise.all([readVoiceWeek().catch(()=>null), kitchen.cookOutcomes().catch(()=>[]), AsyncStorage.getItem(suggestionKey+'.lastKitchenHint').catch(()=>null)]);
      const hint = kitchenProactiveSuggestion({ enabled:true, inventory:inventory.saved, meals:plan?.meals, outcomes });
      if (epoch !== opening.current || welcomeVersion.current !== version || !proactiveEnabled(await AsyncStorage.getItem(suggestionKey).catch(()=>null))) return;
      if (hint && hint.key !== seen) {
        await AsyncStorage.setItem(suggestionKey+'.lastKitchenHint',hint.key).catch(()=>undefined);
        if (epoch !== opening.current || welcomeVersion.current !== version || !proactiveEnabled(await AsyncStorage.getItem(suggestionKey).catch(()=>null))) return;
        setWelcome({line:hint.line,actions:[{label:hint.label,run:send(hint.request)},{label:'Dismiss',run:()=>setWelcome(null)}]});
        return;
      }
    }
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
          setChatOpen(true);
          setTimeout(() => composerRef.current?.focus(), 50);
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
    stopBrowserVoice();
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
    setCommerceCardOpen(false);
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
    stopBrowserVoice();
    localPreferencePending.current = null;
    awaitingGroceries.current = false;
    setPantryDraft(null);
    setCommerceCardOpen(false);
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
  }, request => request.immersive !== false && (request.immersive === true || Boolean(request.listen))), []);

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
      if (state === 'background' && browserVoiceOn.current) {
        stopBrowserVoice();
        setPhase('offline');
        setNote('Browser voice paused. Tap to reconnect when you return.');
        return;
      }
      if (state !== 'background' || pickingPhoto.current || (!realtimeAbort.current && !reconnectTimer.current)) return;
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
    if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
    realtimeAbort.current?.abort();
    realtime.current?.close();
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web' || !photoRequest) return undefined;
    const prevent = (event: Event) => event.preventDefault();
    const onDrop = (event: DragEvent) => {
      event.preventDefault();
      const file = event.dataTransfer?.files?.[0];
      if (!file || !/^image\/(jpeg|png|webp)$/.test(file.type)) return;
      const reader = new FileReader();
      reader.onload = () => setPhotoDraft(String(reader.result || ''));
      reader.readAsDataURL(file);
    };
    window.addEventListener('dragover', prevent);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragover', prevent);
      window.removeEventListener('drop', onDrop);
    };
  }, [photoRequest]);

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
    const task = phase4Task.current;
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
      const look = await requestJson<{ observation?: string; reply?: string; draft?: { name: string; amount: string; unit: string; location: string }[] }>(
        `${getApiUrl()}/api/chloe/look`,
        { method: 'POST', body: JSON.stringify({ image, ask, cookingContext, adultConfirmed: true, consent: true, ...(task ? { task } : {}) }) },
        'Chloe could not read that photo.',
        45000,
      );
      if (epoch !== opening.current) return;
      const reply = look.reply || look.observation || 'I couldn’t see that clearly. Tell me what you’re seeing and we’ll go from there.';
      const again = /can’t read this photo|need a new photo|closer/i.test(reply);
      if (task) {
        phase4Task.current = again ? task : '';
        setPhotoDraft('');
        if (task === 'groceries' && Array.isArray(look.draft) && look.draft.length && !again) {
          const stock = await kitchen.pantry().catch(() => []);
          phase4Draft.current = { id: `phase4-${Date.now()}`, before: JSON.stringify(stock), items: look.draft };
        }
      }
      if (!frame && !again) closePhoto();
      setNote('');
      push('user', subject ? `Shared a photo of ${subject}` : 'Shared a cooking photo');
      if (task && connection && realtime.current === connection) replyWithRecipeFacts(reply, true);
      else push('chloe', reply);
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

  const micLive = (realtimeOn && phase !== 'paused') || browserVoiceOn.current;
  const voiceDown = phase === 'offline' && voiceEngine === 'off' && !micBlocked;
  const statusLabel = voiceDown
    ? 'Tap the mic to connect'
    : voiceEngine === 'connecting'
      ? 'Connecting'
      : phase === 'offline' ? 'Voice is off'
        : phase === 'camera' ? 'Waiting for a photo'
          : micBlocked ? 'Microphone blocked'
            : phase === 'speaking' ? 'Speaking'
              : phase === 'thinking' ? 'Thinking'
                : micLive ? 'Listening'
                  : 'Microphone off';
  const history = lines.slice(-TRANSCRIPT_LIMIT);
  const cookView = entry.current.getCookView?.();

  const resetThread = () => {
    const wasBrowserVoice = browserVoiceOn.current;
    stopBrowserVoice();
    localPreferencePending.current = null;
    inventoryThread.current = { removed: new Set(), confirmed: [], fridgeEmpty: false, awaitingItems: false, active: false, suggested: null as { id: string; servings?: number } | null, enteringItems: false, checkIngredient: '', recentlySuggested: [] as string[], saveStatement: '' };
    setInventoryActions(false);
    setCommerceCardOpen(false);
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
    replyLanguage.current = 'en';
    const wasLive = Boolean(realtimeAbort.current || realtime.current || wasBrowserVoice);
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
    if (browserVoiceOn.current) {
      stopBrowserVoice();
      setPhase('offline');
      setNote('');
      return;
    }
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

  const asks = showcaseActions();
  asksRef.current = asks.length ? asks : [{ label: 'Review the current draft', request: '' }];
  const latestChloe = [...history].reverse().find((line) => line.role === 'chloe');
  const showWelcomePanel = Boolean(welcome && (welcome.cards?.length || !welcome.actions.every(action => ['Find me a meal', 'Tell me what you have', 'Scan my fridge', 'Pick dinner', 'Use My Kitchen', 'Start something else'].includes(action.label))));
  const pausedCook = Boolean(welcome?.actions.some((action) => action.label === 'Mark finished'));
  const showingWork = Boolean(commerceCardOpen || cookView || dinner.snapshot.ok || weekDraft || weekSaved || messageDraft || familyDraftKey || savedListId || dictatedDraft || pantryDraft || pendingAsk || (showWelcomePanel && !pausedCook) || priceDetails || couponDetails || mealPanel || photoRequest || cameraChoices || inventoryActions || interim || busy);
  const voiceLive = micLive || phase === 'speaking' || phase === 'thinking' || voiceEngine === 'connecting';
  const liveTalk = historyOpen || chatOpen || busy || Boolean(interim) || voiceLive;
  const canvasCalm = !liveTalk && !showingWork;
  const voiceStageDark = scheme === 'dark';
  const idleSphere = !cookView && !historyOpen && !chatOpen && !micBlocked && !showingWork;
  const stageInk=colors.text;
  const stageMuted=colors.textMuted;
  const canvasLines = liveTalk ? currentCanvasLines(history, historyOpen) : [];
  const runAsk = (action: { label: string; request: string }) => {
    if (busy || confirmationBusy.current) return;
    if (action.label === 'Scan my fridge') { void openFridgeScan(); return; }
    if (action.label === 'My saved recipes') { closeMode('/cookbook?section=saved'); return; }
    if (action.label === 'Show my week') {
      setChatOpen(true);
      setWelcome(null);
      void readVoiceWeek().then((week) => {
        const meals = (week.meals || []).filter((meal) => meal.title);
        const spoken = meals.slice(0, 5).map((meal) => {
          const day = new Date(`${meal.date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long' });
          return `${day} ${meal.meal}, ${meal.title}`;
        });
        const more = meals.length > 5 ? ` ${meals.length - 5} more after that.` : '';
        push('chloe', meals.length ? `${spoken.join('. ')}.${more}` : 'Nothing is on the calendar yet.');
      }).catch(() => push('chloe', 'I couldn’t read the meal calendar just now.'));
      return;
    }
    if (action.label === 'Message someone') {
      setChatOpen(true);
      setWelcome(null);
      push('chloe', 'Who should I message, and what should I say? Nothing is sent until you confirm.');
      setTimeout(() => composerRef.current?.focus(), 50);
      return;
    }
    if (action.request) void answer(action.request);
  };

  return (
    <Animated.View
      accessibilityViewIsModal
      style={[styles.root, { opacity: fade, backgroundColor: colors.background, paddingTop: insets.top + 10, paddingBottom: Math.max(insets.bottom, 12) }]}
    >
      <LinearGradient pointerEvents="none" colors={voiceStageDark?['#101014','#211D1B','#101015']:['#FAFAF8','#F3EEE8','#FAFAF8']} start={{x:0,y:0}} end={{x:1,y:1}} style={StyleSheet.absoluteFillObject}/>
      <View style={styles.shell}>
        <View style={styles.topRow}>
          <Text style={[styles.quietMark,{color:stageInk}]}>chloe.</Text>
          <View style={styles.iconRow}>
            <Pressable accessibilityRole="button" accessibilityLabel={historyOpen ? 'Show the current moment' : 'Conversation history'} onPress={() => setHistoryOpen((value) => !value)} style={styles.historyBtn}>
              <Text style={[styles.historyLabel,{color:stageMuted}]}>{historyOpen ? 'Now' : 'History'}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Close Chloe" onPress={() => closeMode()} style={styles.historyBtn}>
              <Icon name="close" size={16} color={stageMuted} />
            </Pressable>
          </View>
        </View>
        {cookView ? (
          <View style={styles.cookCard} accessibilityLabel="Current cooking step">
            <Text style={styles.cookProgressLabel}>Step {cookView.step + 1} of {cookView.total}</Text>
            <Text accessibilityRole="header" style={styles.cookTitle}>{cookView.instruction || cookView.title}</Text>
            {cookView.timers.length ? cookView.timers.map(timer => <Text key={timer.id} style={styles.timer}>
              {timer.label}  {timer.seconds ? `${String(Math.floor(timer.seconds / 60)).padStart(2, '0')}:${String(timer.seconds % 60).padStart(2, '0')}` : '00:00'}
            </Text>) : null}
          </View>
        ) : null}
        {!cookView ? <View style={{ alignItems: 'center', paddingVertical: idleSphere?16:8 }}><IntelligenceSphere phase={phase} size={idleSphere?Math.min(218,canvasHeight*0.28):showingWork||chatOpen||historyOpen?72:112} /></View> : null}
        <View style={[styles.hero, canvasCalm && !cookView && styles.heroQuiet]}>
          {micLive && !cookView ? <View style={{alignItems:'center',paddingVertical:8}}><Waveform active={micLive && phase!=='speaking'} color={colors.accent} height={36}/></View> : cookView || phase === 'speaking' || phase === 'thinking' || busy ? <Hairline expanded={phase === 'speaking' || phase === 'thinking' || busy} reduce={reduce} wave={wave} /> : null}
          {canvasCalm && !cookView ? (
            <View style={styles.calmActions}>
              <Text accessibilityRole="header" style={[styles.calmTitle,{color:stageInk}]}>I’m here. Just talk.</Text>
              <Text style={[styles.calmSub,{color:stageMuted}]}>Your kitchen companion, ready when you are.</Text>
              {!pausedCook && canvasHeight >= 650 ? <View style={styles.promptGrid}>
                {['What should I cook?', 'Use my pantry', 'Make a grocery list', 'Plan my week'].map(prompt => <Pressable key={prompt} accessibilityRole="button" onPress={() => void answer(prompt)} style={({pressed})=>[styles.promptCard,voiceStageDark&&{backgroundColor:pressed?colors.accentSoft:colors.surfaceSoft,borderColor:colors.line},!voiceStageDark&&pressed&&{backgroundColor:colors.accentSoft}]}><Text style={[styles.promptText,{color:stageInk}]}>{prompt}</Text><Icon name="chev" color={stageMuted} size={16}/></Pressable>)}
              </View> : null}
              <Pressable accessibilityRole="button" onPress={() => { setHistoryOpen(false); setChatOpen(true); setTimeout(() => composerRef.current?.focus(), 60); }} style={[styles.typePrompt,{backgroundColor:colors.accentFill,borderWidth:1,borderColor:colors.accentFill}]}><Icon name="chat" color={colors.onAccent} size={18}/><Text style={styles.typePromptText}>Type a message</Text></Pressable>
            </View>
          ) : micLive && phase !== 'speaking' ? <>
            <Text style={[styles.stateLabel,{color:stageMuted}]} accessibilityLiveRegion="polite">Listening</Text>
            {interim ? <Text style={[styles.listenQuote,{color:stageInk}]}>{interim}</Text> : null}
            {!historyOpen && !interim && latestChloe?.text && !cookView
              ? <Text numberOfLines={4} style={[styles.answerLine,{color:stageInk}]} accessibilityLabel={'Latest Chloe answer: ' + latestChloe.text}>{latestChloe.text}</Text> : null}
          </> : phase === 'thinking' || busy ? <>
            <Text style={styles.stateLabel} accessibilityLiveRegion="polite">Working</Text>
            {note ? <Text style={styles.calmHint}>{note}</Text> : null}
          </> : <>
            {!historyOpen && latestChloe?.text && !cookView ? <Text numberOfLines={4} style={styles.answerLine}>{latestChloe.text}</Text> : null}
            <Text style={[styles.stateLabel,{color:stageMuted}]} accessibilityLiveRegion="polite">{statusLabel}</Text>
          </>}
        </View>

      <ScrollView
        ref={transcriptRef}
        style={[styles.transcript, canvasCalm && !pausedCook && styles.transcriptOff]}
        onContentSizeChange={() => { if (chatOpen) transcriptRef.current?.scrollToEnd({ animated: false }); }}
        contentContainerStyle={styles.transcriptInner}
        accessibilityLabel="Conversation"
        showsVerticalScrollIndicator={false}
      >
        {historyOpen ? <View style={styles.chatTools}>
          <Text accessibilityRole="header" style={styles.secondaryText}>Conversation history</Text>
          <TextInput accessibilityLabel="Search history" value={historyQuery} onChangeText={setHistoryQuery} placeholder="Search history" placeholderTextColor="#929991" style={styles.historySearch} />
          <Pressable accessibilityRole="button" onPress={resetThread} style={styles.helpButton}><Text style={styles.secondaryText}>New conversation</Text></Pressable>
          {history.length ? <Pressable accessibilityRole="button" onPress={() => void shareTranscript()} style={styles.helpButton}>
            <Text style={styles.secondaryText}>{Platform.OS === 'web' ? 'Copy transcript' : 'Share transcript'}</Text>
          </Pressable> : null}
        </View> : null}
        {(historyOpen ? canvasLines.filter((line) => !historyQuery.trim() || line.text.toLowerCase().includes(historyQuery.trim().toLowerCase())) : []).map((line) => (!historyOpen && line.role === 'chloe' && line.id === latestChloe?.id && welcome?.recipe?.reply === line.text ? null : (
          <View key={line.id} style={styles.message}>
            {historyOpen ? <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              <Text style={styles.speaker}>{pinnedIds.includes(String(line.id)) ? 'Pinned · ' : ''}{line.role === 'user' ? 'You' : 'Chloe'}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Pin this line" onPress={() => setPinnedIds((current) => current.includes(String(line.id)) ? current.filter((id) => id !== String(line.id)) : [...current, String(line.id)])}><Text style={styles.secondaryText}>Pin</Text></Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Delete this line" onPress={() => { const id = line.id; setLines((current) => current.filter((item) => item.id !== id)); linesRef.current = linesRef.current.filter((item) => item.id !== id); }}><Text style={styles.secondaryText}>Delete</Text></Pressable>
            </View> : null}
            <Text selectable style={[styles.lineText, line.role === 'user' && styles.userLine]}>{line.text}</Text>
          </View>
        )))}
        {busy ? <Text style={styles.status} accessibilityLiveRegion="polite">Thinking…</Text> : null}
        {interim && !(micLive && phase !== 'speaking') ? <Text style={styles.interim}>{interim}</Text> : null}
        {note && phase !== 'thinking' && !busy ? <Text accessibilityLiveRegion="polite" style={styles.note}>{note}</Text> : null}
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
          <View accessibilityLiveRegion="polite">
            {savedReceipt?.id === savedListId ? <BasketGlance title={savedReceipt.title} items={savedReceipt.items} /> : null}
          </View>
        ) : null}
        {kitchenGlance ? <KitchenGlance items={kitchenGlance} /> : null}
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

      {commerceCardOpen ? <ChloeCommerceCard accountId={accountId}/> : null}
      {/* Action cards and quotes share the constrained transcript scroll area.
          Keep the composer and microphone outside this area at every viewport. */}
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
          <Pressable accessibilityRole="button" style={styles.helpButton} onPress={() => { inventoryThread.current.enteringItems = true; setChatOpen(true); setTimeout(() => composerRef.current?.focus(), 50); }}><Text style={styles.note}>Tell Chloe</Text></Pressable>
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
      {mealPanel ? <MealSearchPanel panel={mealPanel} onStop={() => { mealAbort.current?.abort(); setMealPanel((panel) => panel ? { ...panel, running: false, stopped: true } : panel); }} onRetry={(retailer) => { const meal = sessionRef.current.constraints?.mealDeal; if (meal?.dish && meal.zip) void startMealBasket(`Find deals to make ${meal.dish} for ${meal.servings || 4}. Compare ${retailer} near ${meal.zip}`, false); }} onToggle={(key) => setMealPanel((panel) => panel ? { ...panel, [key]: !panel[key] } : panel)} /> : null}
      {couponDetails ? <View style={styles.marketPanel}>
        <View style={styles.permissionRow}>
          <Text accessibilityRole="header" style={styles.marketTitle}>{[couponDetails.item, couponDetails.retailer].filter((part): part is string => Boolean(part)).map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' at ') || 'Store coupons'}</Text>
          <Pressable accessibilityRole="button" onPress={() => setCouponDetails(null)} style={styles.helpButton}><Text style={styles.note}>Dismiss</Text></Pressable>
        </View>
        <Text style={styles.marketMeta}>{couponDetails.zip ? `ZIP ${couponDetails.zip}` : ''}{couponDetails.verified ? ' · Quantity confirmed' : (couponDetails.offers || []).length ? ' · Advertised price, no buy-two rule' : ' · No current coupon found'}</Text>
        {couponDetails.branch?.name ? <Text style={styles.note}>{[couponDetails.branch.name, couponDetails.branch.street, couponDetails.branch.city, couponDetails.branch.postalCode].filter(Boolean).join(', ')}</Text> : null}
        {((couponDetails.offers || []).length ? couponDetails.offers || [] : couponDetails.offer ? [couponDetails.offer] : []).slice(0, 3).map((row) => (
          <View key={`${row.link || row.product}`} style={styles.marketQuote}>
            {row.image && /^https:\/\/f\.wishabi\.net\/page_items\//.test(row.image) ? <Image source={{ uri: row.image }} accessibilityLabel={`Weekly ad clipping for ${row.product}`} style={styles.couponAd} resizeMode="contain" /> : null}
            <View style={styles.permissionRow}>
              <Text style={styles.marketProduct}>{row.product}</Text>
              {couponPrice(row) ? <Text style={styles.marketPrice}>{couponPrice(row)}</Text> : null}
            </View>
            <Text style={styles.marketMeta}>{[row.size, row.dealNote || row.loyalty, couponWhen(row, Intl.DateTimeFormat().resolvedOptions().timeZone), couponQuantityLabel(row)].filter(Boolean).join(' · ')}</Text>
            {row.link && /^https:\/\//.test(row.link) ? <Pressable accessibilityRole="link" accessibilityLabel={`Open the ad for ${row.product}`} style={styles.marketAction} onPress={() => { if (!openExternal(row.link || '')) void Linking.openURL(row.link || '').catch(() => push('chloe', 'I couldn’t open that ad.')); }}>
              <Text style={styles.marketProduct}>Open this ad</Text>
            </Pressable> : null}
          </View>
        ))}
        <Text style={styles.note}>Sources</Text>
        {(couponDetails.checked || []).filter((row) => /^https:\/\//.test(row.url || '')).slice(0, 4).map((row) => (
          <Pressable key={row.url} accessibilityRole="link" accessibilityLabel={row.url} style={styles.marketAction} onPress={() => { if (!openExternal(row.url || '')) void Linking.openURL(row.url || '').catch(() => push('chloe', 'I couldn’t open that source.')); }}>
            <Text style={styles.marketProduct}>{couponSourceLabel(row.url)}</Text>
          </Pressable>
        ))}
      </View> : null}
      {priceDetails && !mealPanel ? <View style={styles.marketPanel}>
        <View style={styles.permissionRow}>
          <Text accessibilityRole="header" style={styles.marketTitle}>Groceries near {priceDetails.zip}</Text>
          <Pressable accessibilityRole="button" onPress={() => setPriceDetails(null)} style={styles.helpButton}><Text style={styles.note}>Dismiss</Text></Pressable>
        </View>
        <ScrollView style={{ maxHeight: 180 }} nestedScrollEnabled>
          {priceDetails.baskets.map((basket, index) => <View key={basket.store + index} style={styles.marketQuote}>
            <View style={styles.permissionRow}>
              <Text style={styles.marketProduct}>{basket.store}</Text>
              <Text style={styles.marketPrice}>{'$' + basket.subtotal.toFixed(2)}</Text>
            </View>
            <Text style={styles.note}>{basket.complete ? 'Complete price estimate' : 'Partial subtotal'}</Text>
            {basket.missing.length ? <Text style={styles.note}>Unverified: {basket.missing.join(', ')}</Text> : null}
          </View>)}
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
            {quote.url && /^https:\/\/(?:www\.(?:kroger|walmart|aldi|target|samsclub)\.com|delivery\.publix\.com|flipp\.com)\//i.test(quote.url) ? <Pressable accessibilityRole="link" style={styles.marketAction} onPress={() => {
              void Linking.openURL(quote.url || '').catch(() => push('chloe', 'I couldn’t open that source.'));
            }}><Text style={styles.marketPrice}>{quote.evidence === 'online' ? 'Online price · local price unverified' : quote.flyer ? 'View advertised offer' : 'View product'}</Text></Pressable> : null}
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
      {showWelcomePanel && welcome ? <Animated.View style={[welcome.actions.some(action => action.label === 'Mark finished') ? styles.resumePanel : styles.welcomePanel, {
        opacity: welcomeMotion,
      }]}>
        {welcome.actions.some(action => action.label === 'Mark finished') ? (
          <View style={styles.resumeBlock}>
            <Text accessibilityRole="header" style={styles.resumeAsk}>{welcome.line}</Text>
            <View style={styles.resumeRule} />
            <View style={styles.resumeRow}>
              {welcome.actions.map((action, index) => (
                <Pressable key={action.label} accessibilityRole="button" accessibilityLabel={action.label} onPress={() => chooseWelcome(action.run)} style={index === 0 ? styles.resumeGo : styles.resumeQuiet}>
                  <Text style={index === 0 ? styles.resumeGoText : styles.resumeQuietText}>{index === 0 ? 'Resume' : action.label === 'Mark finished' ? 'Finished' : 'Dismiss'}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : welcome.cards?.length ? <View style={styles.cardRail}>
          {welcome.cards.map((card, index) => <Rise key={card.id} index={index}>
            <Pressable accessibilityRole="button" accessibilityLabel={`${card.title}. ${card.detail}`} onPress={() => chooseWelcome(() => closeMode(`/home/recipe/${encodeURIComponent(card.id)}?servings=${card.servings || ''}`))} style={styles.glassCard}>
              {card.image ? <Photo uri={card.image} width={640} style={styles.glassPhoto} accessible={false} /> : (
                <View style={[styles.glassPhoto, styles.photoPending]} accessible={false}>
                  <Icon name="utensils" size={26} color="#5E6B63" />
                  <Text style={styles.photoPendingText}>No verified photo yet</Text>
                </View>
              )}
              <Text style={styles.welcomeTitle}>{card.title}</Text>
              <Text style={styles.note}>{[card.minutes ? `${card.minutes} min` : '', card.servings ? `${card.servings} servings` : ''].filter(Boolean).join(' · ')}</Text>
              <Text style={styles.cameraNote}>{card.detail}</Text>
            </Pressable>
          </Rise>)}
        </View> : welcome.recipe ? <View style={styles.recommendationHeader}>
          {welcome.recipe.image ? <Photo uri={welcome.recipe.image} width={640} style={styles.recommendationPhoto} accessible={false} /> : (
            <View style={[styles.recommendationPhoto, styles.photoPending]} accessible={false}>
              <Icon name="utensils" size={26} color="#5E6B63" />
              <Text style={styles.photoPendingText}>No verified photo yet</Text>
            </View>
          )}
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
        </View> : welcome.actions.some(action => action.label === 'Mark finished') ? null : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel="Start with Chloe" contentContainerStyle={styles.actionRail}>
          {welcome.actions.map(action => <Pressable key={action.label} accessibilityRole="button" onPress={() => chooseWelcome(action.run)}
            style={({ pressed }) => [styles.actionTile, styles.welcomeTile, action.label === 'View recipe' && styles.primaryWelcomeTile, pressed && styles.welcomePressed]}>
            <Icon name={action.label === 'Scan my fridge' ? 'camera' : 'arrowUp'} size={16} color={action.label === 'View recipe' ? NIGHT : GOLD} />
            <Text style={action.label === 'View recipe' ? styles.cookNextText : styles.secondaryText}>{action.label}</Text>
          </Pressable>)}
        </ScrollView>
        )}
      </Animated.View> : null}
      </ScrollView>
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
      </Pressable> : null}
      {chatOpen ? <View style={styles.typeRow}>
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
        <Pressable accessibilityRole="button" accessibilityLabel="Send" disabled={busy || !draft.trim()} onPress={sendDraft} style={[styles.send, (busy || !draft.trim()) && { opacity: 0.45 }]}>
          <Icon name="arrowUp" size={18} color={colors.onAccent} />
        </Pressable>
      </View> : null}
      <View style={styles.dock}>
        <View style={styles.dockItem}>
          <Pressable accessibilityRole="button" accessibilityLabel="Camera" accessibilityState={{ expanded: cameraChoices }} onPress={() => { setChatOpen(false); setHistoryOpen(false); setCameraChoices((value) => !value); }} style={styles.quietControl}>
            <Icon name="camera" size={20} color={stageInk} />
          </Pressable>
          <Text style={[styles.dockLabel,{color:stageMuted}]}>Camera</Text>
        </View>
        <View style={styles.dockItem}>
          <Pressable accessibilityRole="button" accessibilityLabel={voiceEngine === 'connecting' ? 'Cancel connection' : playbackBlocked.current ? 'Enable Chloe audio' : micLive ? 'Stop' : realtimeOn ? 'Unmute microphone' : micBlocked ? 'Retry microphone' : phase === 'offline' ? 'Reconnect voice' : 'Microphone'} onPress={onMicPress} style={[styles.quietControl, styles.primaryVoiceControl]}>
            <Icon name="mic" size={24} color={colors.onAccent} />
          </Pressable>
          <Text style={[styles.dockLabel,{color:stageMuted}]}>{micLive ? 'Stop' : 'Mic'}</Text>
        </View>
        <View style={styles.dockItem}>
          <Pressable accessibilityRole="button" accessibilityLabel={chatOpen ? 'Hide keyboard' : 'Keyboard'} accessibilityState={{ expanded: chatOpen }} onPress={() => { setHistoryOpen(false); setCameraChoices(false); setChatOpen((value) => !value); if (!chatOpen) setTimeout(() => composerRef.current?.focus(), 60); }} style={[styles.quietControl, chatOpen && styles.quietControlOn]}>
            <Icon name="chat" size={20} color={stageInk} />
          </Pressable>
          <Text style={[styles.dockLabel,{color:stageMuted}]}>Keyboard</Text>
        </View>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Meet Chloe" onPress={() => setMeetOpen(true)} style={styles.meetBtn}>
        <Text style={[styles.meetLink,{color:stageMuted}]}>Meet Chloe</Text>
      </Pressable>
      </View>
      {meetOpen ? (
        <View style={styles.meetLayer}>
          <MeetChloe onClose={() => setMeetOpen(false)} onTry={() => setMeetOpen(false)} />
        </View>
      ) : null}
    </Animated.View>
  );
}

function createVoiceStyles(colors: ThemeColors) {
  const { NIGHT, IVORY, MUTED, GOLD, OLIVE, LIME, SIGNAL, CARD, LINE } = voiceColors(colors);
  return StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 5000,
    backgroundColor: colors.background,
    paddingHorizontal: 24,
    ...(Platform.OS === 'web' ? {
      position: 'fixed',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
    } as object : null),
  },
  shell: { flex: 1, minHeight: 0, width: '100%', maxWidth: 700, alignSelf: 'center' },
  wordmark: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wordmarkMark: { width: 28, height: 28, borderRadius: 8, backgroundColor: SIGNAL, alignItems: 'center', justifyContent: 'center' },
  wordmarkText: { color: IVORY, fontFamily: 'Inter_700Bold', fontSize: 20, letterSpacing: -0.4 },
  iconRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  roundBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: CARD, borderWidth: 1, borderColor: LINE, shadowColor: '#101014', shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  roundBtnOn: { backgroundColor: colors.accentSoft, borderColor: colors.accent },
  quietMark: { color: colors.text, fontFamily: 'Inter_700Bold', fontSize: 25, letterSpacing: -0.3 },
  hairWrap: { height: 36, alignItems: 'center', justifyContent: 'center', marginBottom: 28 },
  hair: { width: 56, height: 1, backgroundColor: colors.accent },
  historyBtn: { minHeight: 36, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
  historySearch: { minHeight: 44, borderRadius: 14, backgroundColor: colors.surface, paddingHorizontal: 12, color: colors.text, fontFamily: 'Inter_400Regular', fontSize: 16 },
  historyLabel: { color: colors.textMuted, fontFamily: 'Inter_500Medium', fontSize: 13 },
  calmActions: { alignItems:'center',width:'100%',maxWidth:540,gap:12,paddingVertical:8 },
  calmSub: { color:colors.textMuted,fontFamily:'Inter_400Regular',fontSize:15,lineHeight:21,textAlign:'center' },
  promptGrid: { flexDirection:'row',flexWrap:'wrap',gap:8,width:'100%' },
  promptCard: { flexBasis:'46%',flexGrow:1,minHeight:46,borderRadius:14,paddingHorizontal:12,paddingVertical:9,borderWidth:1,borderColor:colors.line,backgroundColor:colors.surface,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:4 },
  promptText: { color:colors.accent,fontFamily:'Inter_600SemiBold',fontSize:14,flex:1 },
  typePrompt: { backgroundColor:colors.accentFill,borderRadius:14,minHeight:46,alignItems:'center',justifyContent:'center',paddingHorizontal:20,flexDirection:'row',gap:8 },
  typePromptText: { color:colors.onAccent,fontFamily:'Inter_600SemiBold',fontSize:15 },
  calmTitle: { color: colors.text, fontFamily: 'Inter_700Bold', fontSize: 30, lineHeight: 36, letterSpacing: -1.0, textAlign: 'center' },
  stateLabel: { color: colors.textMuted, fontFamily: 'Inter_500Medium', fontSize: 11, letterSpacing: 1.4, textTransform: 'uppercase', marginTop: 18 },
  silk: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, height: 56, marginBottom: 18 },
  silkBar: { width: 3, borderRadius: 3, backgroundColor: colors.accent },
  listenQuote: { color: colors.text, fontFamily: 'Inter_700Bold', fontSize: 22, lineHeight: 28, textAlign: 'center', marginTop: 16 },
  answerLine: { color: colors.text, fontFamily: 'Inter_400Regular', fontSize: 17, lineHeight: 26, textAlign: 'center', marginBottom: 12 },
  thinkPill: { marginTop: 16, backgroundColor: colors.surfaceSoft, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, maxWidth: 320 },
  thinkPillText: { color: colors.text, fontFamily: 'Inter_500Medium', fontSize: 14, lineHeight: 20, textAlign: 'center' },
  calmHint: { color: colors.textMuted, fontFamily: 'Inter_700Bold', fontSize: 18, marginTop: 12, textAlign: 'center' },
  meetBtn: { alignSelf: 'center', minHeight: 32, justifyContent: 'center', marginBottom: 4 },
  meetLink: { color: colors.textMuted, fontFamily: 'Inter_400Regular', fontSize: 11, letterSpacing: 0.4 },
  dockItem: { alignItems: 'center', gap: 6 },
  dockLabel: { color: colors.textMuted, fontFamily: 'Inter_400Regular', fontSize: 10, letterSpacing: 0.6 },
  meetLayer: { ...StyleSheet.absoluteFillObject, zIndex: 30, backgroundColor: '#131217' },
  hero: { alignItems: 'center', justifyContent: 'flex-start', width: '100%', paddingTop: 12 },
  thinkingMark: { width: 50, height: 50, borderRadius: 25, borderWidth: 6, borderColor: colors.accent, backgroundColor: colors.surfaceSoft },
  primaryVoiceControl: { backgroundColor: colors.accentFill, width: 66, height: 66, borderRadius: 33, borderWidth: 2, borderColor: colors.accent },
  heroQuiet: { flexGrow: 1, flexShrink: 1, justifyContent: 'center', paddingTop: 0, paddingBottom: 12 },
  heroName: { color: NIGHT, fontFamily: 'Inter_700Bold', fontSize: 22, letterSpacing: -0.4, textAlign: 'center' },
  heroRole: { color: MUTED, fontFamily: 'Inter_500Medium', fontSize: 13, marginTop: 4, letterSpacing: 0.2, textAlign: 'center' },
  statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 24, marginTop: 10 },
  statusDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: LINE },
  statusDotOn: { backgroundColor: OLIVE },
  heroStatus: { color: colors.textMuted, fontFamily: 'Inter_500Medium', fontSize: 13, letterSpacing: 0.1, marginTop: 10 },
  askBlock: { width: '100%', maxWidth: 460, alignItems: 'center', marginTop: 28 },
  askStage: { width: '100%', height: 168, position: 'relative', overflow: 'hidden' },
  askLayer: { position: 'absolute', left: 0, right: 0, top: 0, height: 168, justifyContent: 'center' },
  askHit: { width: '100%', minHeight: 148, alignItems: 'center', justifyContent: 'center', gap: 14, paddingHorizontal: 8 },
  askRule: { width: 24, height: 2, borderRadius: 2, backgroundColor: GOLD },
  askLabel: { color: NIGHT, fontFamily: 'Inter_600SemiBold', fontSize: 34, lineHeight: 40, letterSpacing: -1, textAlign: 'center' },
  askHint: { fontFamily: 'Inter_400Regular', fontSize: 16, lineHeight: 22, letterSpacing: -0.1, textAlign: 'center', maxWidth: 340 },
  chatTools: { flexDirection: 'row', justifyContent: 'flex-end', gap: 16 },
  transcriptQuiet: { flexGrow: 1, flex: 1 },
  dock: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 18, paddingTop: 12, paddingBottom: 8 },
  quietControl: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: 'transparent' },
  quietControlOn: { backgroundColor: colors.accentSoft },
  actionPanel: { backgroundColor: CARD, borderColor: LINE, borderWidth: 1, borderRadius: 22, padding: 16, marginVertical: 12, zIndex: 3 },
  cameraChoiceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  cameraChoice: { flex: 1, minWidth: 126, padding: 16, gap: 8, borderRadius: 18, backgroundColor: colors.surfaceSoft, borderWidth: 1, borderColor: LINE },
  welcomePanel: { backgroundColor: 'transparent', borderWidth: 0, paddingVertical: 8, marginBottom: 8, gap: 12 },
  welcomeTitle: { color: IVORY, fontFamily: 'Inter_700Bold', fontSize: 22, lineHeight: 28, letterSpacing: -0.3 },
  recommendationHeader: { gap: 12 },
  recommendationPhoto: { width: '100%', aspectRatio: 4 / 3, maxHeight: 300, borderRadius: 22, overflow: 'hidden' },
  voiceFallback: { color: MUTED, textAlign: 'center', fontFamily: 'Inter_500Medium', fontSize: 13, lineHeight: 18, marginTop: 4, marginBottom: 2 },
  resumePanel: { paddingTop: 8, paddingBottom: 4, gap: 8, backgroundColor: 'transparent' },
  resumeBlock: { gap: 12 },
  resumeAsk: { color: NIGHT, fontFamily: 'Inter_600SemiBold', fontSize: 16, lineHeight: 22, letterSpacing: -0.2, textAlign: 'center' },
  resumeRule: { height: 1, backgroundColor: LINE },
  resumeRow: { flexDirection: 'row', gap: 10 },
  resumeGo: { flex: 1, minHeight: 48, borderRadius: 14, backgroundColor: colors.accentFill, alignItems: 'center', justifyContent: 'center' },
  resumeGoText: { color: colors.onAccent, fontFamily: 'Inter_700Bold', fontSize: 15, letterSpacing: 0.2 },
  resumeQuiet: { flex: 1, minHeight: 48, borderRadius: 16, borderWidth: 1, borderColor: LINE, backgroundColor: colors.surfaceSoft, alignItems: 'center', justifyContent: 'center' },
  resumeQuietText: { color: NIGHT, fontFamily: 'Inter_600SemiBold', fontSize: 15 },
  recommendationActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 14 },
  recipePrimary: { minHeight: 44, paddingHorizontal: 16, borderRadius: 12, backgroundColor: colors.accentSoft, justifyContent: 'center' },
  recommendationCopy: { gap: 3 },
  primaryWelcomeTile: { backgroundColor: colors.accentSoft },
  welcomeTile: { gap: 6, justifyContent: 'space-between' },
  welcomePressed: { backgroundColor: colors.accentSoft },
  actionRail: { gap: 12 },
  actionTile: { width: 148, minHeight: 72, borderRadius: 18, padding: 16, justifyContent: 'center', backgroundColor: colors.surfaceSoft, borderWidth: 1, borderColor: LINE },
  liveMic: { borderRadius: 24, backgroundColor: colors.surfaceSoft },
  micRing: { position: 'absolute', width: 38, height: 38, borderRadius: 19, borderWidth: 1, borderColor: GOLD },
  menuButton: { minWidth: 64, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' },
  menu: { alignSelf: 'flex-end', backgroundColor: CARD, borderRadius: 16, paddingHorizontal: 16, borderWidth: 1, borderColor: LINE },
  menuItem: { minHeight: 44, justifyContent: 'center' },
  cookCard: { backgroundColor: 'transparent', gap: 10, paddingTop: 28, paddingHorizontal: 8 },
  cookProgressLabel: { color: colors.textMuted, fontFamily: 'Inter_400Regular', fontSize: 11, letterSpacing: 1.2, textTransform: 'uppercase' },
  cookProgress: { height: 3, borderRadius: 3, backgroundColor: LINE, overflow: 'hidden' },
  cookProgressFill: { height: '100%', backgroundColor: GOLD },
  savedListCard: { backgroundColor: CARD, borderColor: LINE, borderWidth: 1, gap: 8, padding: 18, borderRadius: 22 },
  cookTitle: { color: colors.text, fontFamily: 'Inter_700Bold', fontSize: 32, lineHeight: 38, letterSpacing: -0.4 },
  cookInstructions: { maxHeight: 144 },
  cookInstructionText: { fontFamily: 'Inter_600SemiBold', fontSize: 20, lineHeight: 28, color: IVORY },
  cookNext: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginVertical: 8 },
  cookNextText: { color: colors.text, fontFamily: 'Inter_500Medium', fontSize: 13, letterSpacing: 0.4 },
  cookTimers: { maxHeight: 46 },
  timer: { color: colors.text, fontFamily: 'Inter_400Regular', fontSize: 15, lineHeight: 28, letterSpacing: 0.4 },
  voiceBar: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, marginTop: 12, paddingHorizontal: 16, borderRadius: 18, backgroundColor: CARD, borderWidth: 1, borderColor: LINE },
  wave: { flexDirection: 'row', gap: 5, alignItems: 'center', height: 36 },
  waveSmall: { height: 18, gap: 3 },
  waveBar: { width: 3, borderRadius: 3, backgroundColor: colors.accent },
  inventoryActions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16 },
  marketPanel: { padding: 14, marginBottom: 8, borderWidth: 1, borderColor: LINE, borderRadius: 22, backgroundColor: CARD },
  marketTitle: { color: IVORY, fontFamily: 'Inter_700Bold', fontSize: 18, flexShrink: 1 },
  marketAction: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', paddingVertical: 6 },
  cardRail: { gap: 10 },
  glassCard: { gap: 6, paddingVertical: 8, backgroundColor: 'transparent' },
  glassPhoto: { width: '100%', aspectRatio: 4 / 3, maxHeight: 300, borderRadius: 22, overflow: 'hidden' },
  photoPending: { backgroundColor: colors.surfaceSoft, alignItems: 'center', justifyContent: 'center', gap: 8, maxHeight: 160 },
  photoPendingText: { color: colors.textMuted, fontFamily: 'Inter_600SemiBold', fontSize: 13 },
  marketQuote: { padding: 12, marginTop: 8, gap: 5, borderRadius: 14, backgroundColor: colors.surfaceSoft },
  marketProduct: { color: colors.text, fontFamily: 'Inter_500Medium', fontSize: 16, flexShrink: 1 },
  marketPrice: { color: colors.text, fontFamily: 'Inter_500Medium', fontSize: 22 },
  marketMeta: { color: colors.textMuted, fontFamily: 'Inter_500Medium', fontSize: 14, lineHeight: 20 },
  couponAd: { width: '100%', height: 180, borderRadius: 12, backgroundColor: colors.surfaceSoft },
  permissionNotice: { paddingHorizontal: 16, paddingVertical: 8, backgroundColor: colors.surfaceSoft, borderRadius: 16, marginBottom: 12, borderWidth: 1, borderColor: LINE },
  permissionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 12 },
  helpButton: { minHeight: 44, justifyContent: 'center' },
  composerIcon: { width: 44, height: 48, alignItems: 'center', justifyContent: 'center' },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  topBtn: { minHeight: 44, justifyContent: 'center', minWidth: 64 },
  topBtnText: { color: MUTED, fontFamily: 'Inter_600SemiBold', fontSize: 15 },
  brand: {
    color: IVORY,
    fontFamily: 'Inter_700Bold',
    fontSize: 22,
    letterSpacing: -0.4,
  },
  status: { color: MUTED, fontFamily: 'Inter_500Medium', fontSize: 14 },
  transcript: { flex: 1, minHeight: 0, marginTop: 8, overflow: 'hidden' },
  transcriptOff: { height: 0, flexGrow: 0, flex: 0, marginTop: 0 },
  transcriptInner: { flexGrow: 1, gap: 12, paddingVertical: 12 },
  transcriptSpacer: { flexGrow: 1 },
  message: { alignSelf: 'stretch', gap: 6, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: LINE, backgroundColor: CARD },
  userLine: { color: MUTED },
  chloeSpeaker: { color: GOLD },
  speaker: { color: MUTED, fontFamily: 'Inter_600SemiBold', fontSize: 12 },
  lineText: { color: IVORY, fontFamily: 'Inter_400Regular', fontSize: 16, lineHeight: 23 },
  interim: { color: OLIVE, fontFamily: 'Inter_500Medium', fontSize: 15, lineHeight: 22 },
  note: { color: GOLD, fontFamily: 'Inter_500Medium', fontSize: 13, lineHeight: 18 },
  cameraPanel: {
    gap: 10,
    marginBottom: 10,
    padding: 18,
    borderRadius: 22,
    backgroundColor: CARD,
    borderWidth: 1,
    borderColor: LINE,
  },
  cameraNote: { color: MUTED, fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 18 },
  captureBtn: { minHeight: 44, paddingHorizontal: 16, borderRadius: 14, backgroundColor: LIME, justifyContent: 'center' },
  captureText: { color: colors.onAccent, fontFamily: 'Inter_700Bold', fontSize: 14 },
  secondaryBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: LINE,
    justifyContent: 'center',
  },
  secondaryText: { color: IVORY, fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  typeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12, paddingHorizontal: 8, borderRadius: 24, borderWidth: 1, borderColor: LINE, backgroundColor: CARD },
  input: {
    flex: 1,
    minHeight: 52,
    borderRadius: 16,
    paddingHorizontal: 8,
    color: IVORY,
    fontFamily: 'Inter_400Regular',
    fontSize: 16,
    backgroundColor: 'transparent',
  },
  send: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.accentFill, alignItems: 'center', justifyContent: 'center' },
});
}
