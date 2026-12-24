import AsyncStorage from '@react-native-async-storage/async-storage';
import { usePathname, useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { DishPhoto } from '@/features/menu/ui';
import { Icon } from '@/kit/Icon';
import { ChefVoiceMeter } from '@/kit/Premium';
import { Sheet } from '@/kit/Sheet';
import { cookingQuery } from '@/lib/cookingSession';
import { requestJson } from '@/lib/http';
import { cardTime } from '@/lib/time';
import { onAssistantRequest } from '@/features/assistant/openAssistant';
import { chefApi } from '@/lib/chefApi';
import type { Recipe } from '@/lib/chefApi';
import { getApiUrl } from '@/utils/api';
import { kitchen } from '@/lib/kitchen';
import { kitchenReadResult, kitchenReadSpeech } from '../../../shared/kitchen-read';
import { speakEnglish, stopEnglishVoice, unlockEnglishVoice, interruptEnglishVoice } from '@/lib/englishVoice';
import { useTheme } from '@/theme/ThemeProvider';
import { isLikelyTtsEcho, shouldAcceptVoiceTurn, shouldBargeInOnSpeech, stripTtsEcho } from '../../../shared/chloe-voice-gate';
import { GREETING, categoryIdeasLine, chefLine, clarifyHearOrEatLine, isCasualHello, isEmergencyTalk, isSeriousTalk, isSocialConversation, isWalkThrough, mealForHour, mealIdeasLine, micCheckLine, seriousLine } from '../../../shared/chef-voice';
import { interpretCookingRequest } from '../../../shared/cooking-intent';
import { priorChefIntent, recommendationCopy, RECOMMENDATION_LIMIT } from '../../../shared/chef-conversation';
import {
  DECIDE_ACTIONS,
  DECIDE_PROMPT,
  decideAskCuisineLine,
  decideAskGuestsLine,
  decideAskMealLine,
  decideAskTimeLine,
  interpretChefChatTurn,
  priorChefChat,
} from '../../../shared/chef-turn';
import {
  TIRED_FALLBACKS,
  activeMinutes,
  chloePickLine,
  firstRecipeStep,
  pantryHas,
  purchaseClue,
  rankChloePicks,
} from '../../../shared/chloe-recommend';
import { cookHref } from '../../../shared/cook-flow';
import { chloeConfirmPantryAmount, chloeMoveWeekPlan, chloeQueryWeekPlan, chloeSaveWeekPlan } from '@/lib/chloePlan';

type Found = {
  total?: number; recipes?: Recipe[]; alternatives?: Recipe[]; excluded?: Recipe[]; notice?: string; ignored?: string[];
  dishes?: { name: string; countries?: string[]; recipeId?: string }[];
  plan?: { fallback?: { kind?: string; reason?: string; label?: string } };
};
type SpeechListener = {
  lang: string; interimResults: boolean; maxAlternatives: number; continuous: boolean;
  start: () => void; stop: () => void; abort?: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript?: string }>> }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
};
type Focus = { id: string; title: string };
type Answer = {
  asked: string; found: Found; foods: string[]; explore?: string; suggest?: boolean; pantry?: boolean; hello?: boolean;
  country?: string; countryName?: string; meal?: string; focus?: Focus;
  category?: string; categoryLabel?: string; tags?: string[]; mood?: string;
  chefTurn?: Record<string, unknown>; decideActions?: { label: string; ask: string }[];
};
type AgentAction = { type: 'add_groceries' | 'save_recipe' | 'start_cooking'; recipeId: string; title: string; items?: { name: string; amount: number | null; unit: string }[] };
type Turn = {
  id: number; role: 'user' | 'chef'; text: string; answer?: Answer; signIn?: boolean; retry?: string; searchFor?: string;
  actions?: AgentAction[]; chat?: boolean; chefTurn?: Record<string, unknown>;
};

const HIDDEN = ['/home/assistant', '/home/ask', '/cook', '/chef', '/onboarding', '/studio', '/camera', '/live', '/sign-in', '/sign-up', '/shorts'];
const CHEF_THREAD_KEY = 'cuisine.chef.dock.thread.v1';
const CHEF_THREAD_MAX = 24;
const HELP = /^(?:help me\b|how (?:do|can|should|long|much|hot) (?:i|you|to|does|do)\b|why (?:is|did|does|are|do)\b|can you\b|can i\b|what (?:goes|pairs|else)\b|what (?:can|should|do|does|if) (?:i|you|it)?\b|should i\b|is it (?:ok|safe|normal)\b|my .+ (?:is|are|turned out|came out|keeps?) )/i;

const STARTERS = [
  { label: 'What should I cook?', ask: 'What should I cook?' },
  { label: 'Use my pantry', href: '/home/ingredients-discovery?pantry=1' },
];

const line = (recipe: Recipe) => [recipe.cuisine, cardTime(recipe)].filter(Boolean).join(' · ');
const speech = () => (Platform.OS === 'web' && typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null);
const focusFromAnswer = (answer?: Answer | null): Focus | null => {
  const recipes = answer?.found?.recipes || [];
  if (answer?.focus?.id) return answer.focus;
  if (recipes[0]?.id) return { id: recipes[0].id, title: recipes[0].title };
  return null;
};
const focusFromThread = (turns: Turn[]): Focus | null => {
  for (let index = turns.length - 1; index >= 0; index -= 1) {
    const focus = focusFromAnswer(turns[index].answer);
    if (focus) return focus;
  }
  return null;
};

function voiceErrorNote(kind: string) {
  if (kind === 'not-allowed' || kind === 'service-not-allowed') return 'Microphone blocked, allow it in site settings, or type.';
  if (kind === 'no-speech') return 'Nothing heard, tap the mic and try again.';
  if (kind === 'network') return 'Voice is offline right now, type instead.';
  if (kind === 'aborted') return '';
  if (kind === 'audio-capture') return 'No microphone found, type instead.';
  return 'Voice did not catch that, try again or type.';
}

export function AssistantDock() {
  const pathname = usePathname();
  const router = useRouter();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [thread, setThread] = useState<Turn[]>([]);
  const [threadReady, setThreadReady] = useState(false);
  const next = useRef(1);
  const pendingMessages = useRef(new Map<string,{name:string;body:string;recipientId:string}>());
  const latest = useRef(0);
  const focus = useRef<Focus | null>(null);
  const suggestedIds = useRef<string[]>([]);
  const declinedIds = useRef<string[]>([]);
  const excludedFoods = useRef<string[]>([]);
  const kitchenAsk = useRef<{ food: string; pending: boolean } | null>(null);
  const keepTalking = useRef(false);
  const speakEpoch = useRef(0);
  const speakingRef = useRef(false);
  const lastSpoken = useRef('');
  const [hearing, setHearing] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [heardNote, setHeardNote] = useState('');
  const [aloud, setAloud] = useState(true);
  const aloudRef = useRef(true); aloudRef.current = aloud;
  const recognizer = useRef<{ stop: () => void; abort?: () => void } | null>(null);
  const askRef = useRef<(value?: string, spoken?: boolean) => Promise<void>>(async () => undefined);
  const stopListening = () => { try { recognizer.current?.abort?.(); recognizer.current?.stop(); } catch { /* already stopped */ } recognizer.current = null; setHearing(false); };
  const bargeIn = () => {
    speakEpoch.current += 1;
    speakingRef.current = false;
    setSpeaking(false);
    interruptEnglishVoice();
  };

  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(CHEF_THREAD_KEY).then((raw) => {
      if (!alive || !raw) { setThreadReady(true); return; }
      try {
        const parsed = JSON.parse(raw) as { next?: number; focus?: Focus | null; turns?: Turn[] };
        const turns = Array.isArray(parsed.turns) ? parsed.turns.slice(-CHEF_THREAD_MAX) : [];
        if (turns.length) {
          setThread(turns);
          next.current = Math.max(Number(parsed.next) || 1, ...turns.map((item) => Number(item.id) || 0)) + 1;
          if (parsed.focus?.id) focus.current = parsed.focus;
        }
      } catch { /* corrupt cache, start empty */ }
      setThreadReady(true);
    }).catch(() => setThreadReady(true));
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!threadReady) return;
    const payload = JSON.stringify({
      next: next.current,
      focus: focus.current,
      turns: thread.slice(-CHEF_THREAD_MAX).map((item) => ({
        id: item.id,
        role: item.role,
        text: item.text,
        answer: item.answer ? {
          asked: item.answer.asked,
          found: {
            total: item.answer.found?.total,
            recipes: (item.answer.found?.recipes || []).slice(0, RECOMMENDATION_LIMIT),
            alternatives: (item.answer.found?.alternatives || []).slice(0, RECOMMENDATION_LIMIT),
            notice: item.answer.found?.notice,
          },
          foods: item.answer.foods || [],
          suggest: item.answer.suggest,
          pantry: item.answer.pantry,
          hello: item.answer.hello,
          meal: item.answer.meal,
          category: item.answer.category,
          categoryLabel: item.answer.categoryLabel,
          tags: item.answer.tags,
          mood: item.answer.mood,
          country: item.answer.country,
          countryName: item.answer.countryName,
          explore: item.answer.explore,
          focus: item.answer.focus,
        } : undefined,
        chat: item.chat,
        signIn: item.signIn,
        searchFor: item.searchFor,
      })),
    });
    AsyncStorage.setItem(CHEF_THREAD_KEY, payload).catch(() => undefined);
  }, [thread, threadReady]);
  const say = (value: string, thenListen = false) => {
    if (!aloudRef.current || !value) {
      if (thenListen && keepTalking.current) setTimeout(() => listenRef.current(), 400);
      return;
    }
    // Typed and spoken replies both use ElevenLabs when Sound is on.
    const epoch = ++speakEpoch.current;
    lastSpoken.current = value;
    speakingRef.current = true;
    unlockEnglishVoice();
    setSpeaking(true);
    // Natural barge-in: open the ear while she talks, cook just speaks to cut in.
    if (thenListen && keepTalking.current) {
      setTimeout(() => {
        if (epoch !== speakEpoch.current || !speakingRef.current || !keepTalking.current) return;
        listenRef.current({ earOnly: true });
      }, 380);
    }
    speakEnglish(value, 1)
      .catch(() => undefined)
      .finally(() => {
        if (epoch !== speakEpoch.current) return; // interrupted, do not steal the mic
        speakingRef.current = false;
        setSpeaking(false);
        if (thenListen && keepTalking.current && aloudRef.current) setTimeout(() => listenRef.current(), 350);
      });
  };

  const listen = (opts: { earOnly?: boolean } = {}) => {
    const earOnly = Boolean(opts.earOnly);
    if (hearing && !earOnly) { stopListening(); return; }
    if (hearing) return; // ear already open under speech
    setHeardNote('');
    if (!earOnly) bargeIn();
    unlockEnglishVoice();
    const scope = (Platform.OS === 'web' ? window : null) as unknown as { SpeechRecognition?: new () => SpeechListener; webkitSpeechRecognition?: new () => SpeechListener } | null;
    const Ctor = scope?.SpeechRecognition || scope?.webkitSpeechRecognition;
    if (!Ctor) { setHeardNote('This browser cannot hear you, type instead.'); return; }
    const heard = new Ctor();
    heard.lang = 'en-US'; heard.interimResults = true; heard.maxAlternatives = 1;
    heard.continuous = Boolean(earOnly || keepTalking.current);
    let said = '';
    heard.onresult = (event) => {
      said = Array.from(event.results).map((part) => part[0]?.transcript || '').join(' ').trim();
      const cleanedLive = stripTtsEcho(said, lastSpoken.current);
      if (cleanedLive) setText(cleanedLive);
      else if (said) setText('');
      if (speakingRef.current && cleanedLive && shouldBargeInOnSpeech(cleanedLive, lastSpoken.current, {
        active: Boolean(focus.current?.id || thread.length > 1),
        priorMode: priorChefChat(thread)?.mode || '',
      })) {
        bargeIn();
      }
    };
    heard.onerror = (event) => {
      const kind = event?.error || '';
      if (kind === 'aborted' || kind === 'no-speech') {
        if (keepTalking.current && speakingRef.current) setTimeout(() => listenRef.current({ earOnly: true }), 400);
        return;
      }
      setHeardNote(voiceErrorNote(kind));
    };
    heard.onend = () => {
      recognizer.current = null;
      setHearing(false);
      const cleaned = stripTtsEcho(said, lastSpoken.current);
      if (cleaned && !isLikelyTtsEcho(cleaned, lastSpoken.current)) {
        // Side talk / undirected room chat, stay silent; do not open a turn.
        const prior = priorChefChat(thread);
        const gate = shouldAcceptVoiceTurn(cleaned, {
          active: Boolean(focus.current?.id || thread.length > 1),
          priorMode: prior?.mode || '',
          spoken: lastSpoken.current,
          ideas: Array.isArray(prior?.ideas) ? prior.ideas : [],
        });
        if (!gate.ok) {
          if (keepTalking.current) setTimeout(() => listenRef.current(speakingRef.current ? { earOnly: true } : {}), 400);
          return;
        }
        if (speech()) { aloudRef.current = true; setAloud(true); keepTalking.current = true; }
        void askRef.current(cleaned, true);
        return;
      }
      if (keepTalking.current && speakingRef.current) {
        setTimeout(() => listenRef.current({ earOnly: true }), 400);
      }
    };
    try { recognizer.current = heard; heard.start(); setHearing(true); } catch { recognizer.current = null; setHeardNote('Microphone could not start, type instead.'); }
  };
  const listenRef = useRef(listen); listenRef.current = listen;
  useEffect(() => onAssistantRequest((request) => {
    // Immersive Chloe Mode owns mic-first opens; keep the side dock for typed panel asks.
    if (request.immersive === true || (request.listen && request.immersive !== false)) return;
    setOpen(true);
    unlockEnglishVoice();
    if (typeof request.text === 'string') setText(request.text);
    if (request.listen) listenRef.current();
    else if (request.text?.trim()) {
      const asked = request.text.trim();
      setTimeout(() => { void askRef.current(asked); }, 0);
    }
  }, request => request.immersive !== true && (!request.listen || request.immersive === false)), []);
  useEffect(() => () => { try { recognizer.current?.abort?.(); stopEnglishVoice(); } catch { /* gone */ } }, []);
  useEffect(() => {
    if (!open) {
      keepTalking.current = false;
      if (hearing) stopListening();
      stopEnglishVoice();
      return;
    }
    unlockEnglishVoice();
  }, [open]);
  if (HIDDEN.some((root) => pathname === root || pathname.startsWith(`${root}/`))) return null;

  const go = (href: string) => { setOpen(false); keepTalking.current = false; router.push(href as never); };
  const turn = (role: Turn['role'], body: string, extra: Partial<Turn> = {}): Turn => ({ id: next.current++, role, text: body, ...extra });
  const rememberFocus = (nextFocus: Focus | null) => { if (nextFocus?.id) focus.current = nextFocus; };

  const search = async (asked: string, extra: Record<string, string> = {}): Promise<Answer> => {
    const heard = cookingQuery(asked);
    const foods = heard.required && !heard.dish && !heard.diet && !heard.minutes ? (heard.required as string[]) : [];
    const params = new URLSearchParams({ q: asked, mode: 'all', limit: '4', ...extra });
    const found = await requestJson<Found>(`${getApiUrl()}/api/catalog/search?${params.toString()}`, {}, 'Cuisine could not search just now.', 20000);
    const answer: Answer = { asked, found, foods };
    const one = focusFromAnswer(answer);
    if (one) { answer.focus = one; rememberFocus(one); }
    return answer;
  };

  const chatAgent = async (asked: string, history: Turn[]) => {
    const [life, pantryRows] = await Promise.all([
      kitchen.life().catch(() => null),
      kitchen.pantry().catch(() => []),
    ]);
    const pantry = pantryRows.map((item) => ({
      name: item.name,
      amount: item.amount,
      unit: item.unit,
      purchased: item.purchased,
      expires: item.expires,
      uncertain: item.uncertain,
    }));
    const agentHistory = history.slice(0, -1).slice(-8).map((item) => ({ role: item.role === 'chef' ? 'assistant' : 'user', content: item.text.slice(0, 1900) }));
    const recipeId = focus.current?.id || focusFromThread(history)?.id || '';
    const prior = priorChefChat(history) as { constraints?: Record<string, unknown> } | null;
    return requestJson<{ reply: string; recipes?: Recipe[]; actions?: AgentAction[] }>(
      `${getApiUrl()}/api/agent`,
      {
        method: 'POST',
        body: JSON.stringify({
          message: asked,
          history: agentHistory,
          pantry,
          life,
          context: {
            recipeId,
            guests: prior?.constraints?.guests,
            mood: prior?.constraints?.mood,
            minutes: prior?.constraints?.minutes,
            suggestedIds: suggestedIds.current,
            declined: declinedIds.current,
            excludedFoods: excludedFoods.current,
          },
        }),
      },
      'Cuisine could not answer.',
      60000,
    );
  };

  const wording = (answer: Answer) => {
    const total = Number(answer.found.total) || 0;
    const refused = answer.found.plan?.fallback?.kind === 'refuse';
    if (answer.suggest) return chefLine('suggest', { asked: answer.asked, total, meal: extraMeal(answer) });
    if (total === 1 && answer.focus?.title) {
      return `I have ${answer.focus.title}. Want me to walk you through the steps, or open the full recipe?`;
    }
    if (total > 0 && answer.countryName && answer.foods.length) {
      return `I found ${total.toLocaleString()} ${answer.countryName} option${total === 1 ? '' : 's'} that fit foods like ${answer.foods.slice(0, 3).join(', ')}. Which one should we cook?`;
    }
    return total > 0 ? chefLine('found', { asked: answer.asked, total }) : refused ? chefLine('refused', { asked: answer.asked }) : chefLine('none', { asked: answer.asked });
  };
  const extraMeal = (answer: Answer) => {
    if (answer.categoryLabel) return answer.categoryLabel;
    if (answer.category && answer.category !== 'with_ingredient') return answer.category;
    const match = String(answer.explore || '').match(/meal=([^&]+)/);
    return match?.[1] || answer.meal || 'right now';
  };

  const startCook = (recipe: Focus, spoken = false) => {
    rememberFocus(recipe);
    const nextTurn = turn('chef', `Let’s cook ${recipe.title}. I’ll open the steps, stop me anytime if something looks off.`, { answer: { asked: recipe.title, found: { total: 1, recipes: [] }, foods: [], focus: recipe } });
    setThread((list) => [...list, nextTurn]);
    if (spoken || aloudRef.current) say(nextTurn.text, false);
    go(cookHref(recipe.id));
  };

  const ask = async (value = text, spoken = false) => {
    const asked = value.trim();
    if (!asked) return;
    // Always allow barge-in: stop speech and cancel the in-flight turn.
    bargeIn();
    stopListening();
    unlockEnglishVoice();
    if (spoken) { aloudRef.current = true; setAloud(true); }
    const id = ++latest.current;
    const history = [...thread, turn('user', asked)];
    setThread(history); setText(''); setBusy(true); setHeardNote('');
    const reply = (nextTurn: Turn, listenAfter = spoken || keepTalking.current) => {
      if (id !== latest.current) return;
      setThread([...history, nextTurn]);
      // Speak whenever Sound is on, not only after microphone turns.
      if (aloudRef.current || spoken) say(nextTurn.text, listenAfter && !nextTurn.answer?.pantry);
    };
    try {
      const chatPrior = priorChefChat(history);
      const chatTurn = interpretChefChatTurn(asked, { previous: chatPrior });

      if (chatTurn.kind === 'chat' || isSocialConversation(asked) || isCasualHello(asked)) {
        // Instant local reply, never catalog lookup or recipe generation for banter / mic checks.
        const cooking = Boolean(focus.current?.id);
        const line = chatTurn.mode === 'clarify_hear_or_eat'
          ? clarifyHearOrEatLine()
          : chatTurn.mode === 'mic_check' || /can you hear me|are you there|mic check|getting my audio/i.test(asked)
            ? micCheckLine({ spoken, cooking })
            : chatTurn.mode === 'clarify'
              ? 'Tell me a dish you want, or ask what you can eat and I’ll pick a few ideas.'
              : chefLine('hello', { asked, spoken, cooking });
        reply(turn('chef', line, {
          answer: {
            asked, found: { total: 0, recipes: [] }, foods: [], hello: true,
            chefTurn: chatTurn,
            decideActions: chatTurn.mode === 'clarify_hear_or_eat'
              ? [
                { label: 'You can hear me', ask: 'Can you hear me?' },
                { label: 'More meal ideas', ask: 'What do you think I can eat?' },
              ]
              : cooking
                ? [
                  { label: 'Where do I start?', ask: 'Where do I start?' },
                  { label: 'Next step', ask: 'What’s the next step?' },
                ]
                : [
                  { label: 'What should I cook?', ask: 'What should I cook?' },
                  { label: 'Use my pantry', ask: 'Use my pantry' },
                ],
          },
        }));
        return;
      }

      if (chatTurn.kind === 'account') {
        const intents = (chatTurn as { intents?: { action: string; name?: string; body?: string }[] }).intents || [];
        try {
          const bits: string[] = [];
          const actions: { label: string; ask: string }[] = [];
          if (intents.some((item) => item.action === 'friends_count') || !intents.length) {
            const circle = await requestJson<{ count?: number; friends?: { name: string; username?: string }[] }>(
              `${getApiUrl()}/api/chloe/circle`,
              {},
              'Could not load your community.',
              15000,
            );
            const count = Number(circle.count) || 0;
            bits.push(count === 0
              ? 'You’re not following anyone as an accepted community friend yet.'
              : `You have ${count} friend${count === 1 ? '' : 's'} in your Cuisine community${circle.friends?.length ? `, including ${circle.friends.slice(0, 3).map((item) => item.name).join(', ')}` : ''}.`);
          }
          const messageIntent = intents.find((item) => item.action === 'message');
          if (messageIntent?.name) {
            const draft = await requestJson<{ reply?: string; reason?: string; requestId?: string; preview?: string; recipient?: { id?:string; name: string } }>(
              `${getApiUrl()}/api/chloe/message`,
              { method: 'POST', body: JSON.stringify({ name: messageIntent.name, body: messageIntent.body || '', confirm: false }) },
              'Could not prepare that message.',
              15000,
            );
            bits.push(draft.reply || `I can try messaging ${messageIntent.name}, but need a confirmation.`);
            if (draft.reason === 'confirm' && draft.requestId && draft.recipient?.id && typeof draft.preview==='string') {
              pendingMessages.current.clear();
              pendingMessages.current.set(draft.requestId,{name:messageIntent.name,body:draft.preview,recipientId:draft.recipient.id});
              actions.push({
                label: `Send to ${draft.recipient?.name || messageIntent.name}`,
                ask: `CONFIRM_MESSAGE:${draft.requestId}`,
              });
              actions.push({ label: 'Cancel', ask: 'Never mind' });
            }
          }
          if (intents.some((item) => item.action === 'saved_recipes')) {
            bits.push('I can open your saved recipes, tap below.');
            actions.push({ label: 'Open saved recipes', ask: 'OPEN_SAVED' });
          }
          if (intents.some((item) => item.action === 'reminder_unsupported')) {
            bits.push('Reminders aren’t wired to device notifications yet, I won’t pretend I set one.');
          }
          reply(turn('chef', bits.join(' ') || 'Tell me what you need in your Cuisine account.', {
            answer: {
              asked, found: { total: 0, recipes: [] }, foods: [], chefTurn: chatTurn,
              decideActions: actions.length ? actions : [{ label: 'What should I cook?', ask: 'What should I cook?' }],
            },
          }));
        } catch (reason) {
          const needsAccount = /sign in/i.test(reason instanceof Error ? reason.message : '') || (reason as { status?: number }).status === 401;
          reply(turn('chef', needsAccount
            ? 'Community details need a signed-in account. Sign in and ask me again, I won’t invent friends or messages.'
            : 'I couldn’t reach your community just now. Try again in a moment.', {
            signIn: needsAccount,
            answer: { asked, found: { total: 0, recipes: [] }, foods: [], chefTurn: chatTurn },
          }));
        }
        return;
      }
      if (/^CONFIRM_MESSAGE:/.test(asked)) {
        const requestId = asked.slice('CONFIRM_MESSAGE:'.length).trim();
        const draft = pendingMessages.current.get(requestId);
        if(!draft){reply(turn('chef','Please review a new message before sending.'));return;}
        try {
          const sent = await requestJson<{ reply?: string; sent?: boolean }>(
            `${getApiUrl()}/api/chloe/message`,
            { method: 'POST', body: JSON.stringify({ name:draft.name, body:draft.body, confirm:true, requestId, expectedRecipientId:draft.recipientId }) },
            'Could not send that message.',
            15000,
          );
          if(sent.sent) pendingMessages.current.delete(requestId);
          reply(turn('chef', sent.reply || (sent.sent ? 'Delivered.' : 'That message did not go through, nothing was sent.'), {
            answer: { asked, found: { total: 0, recipes: [] }, foods: [] },
          }));
        } catch {
          reply(turn('chef', 'I couldn’t send that message. Nothing was delivered.'));
        }
        return;
      }
      if (asked === 'OPEN_SAVED') {
        go('/cookbook?section=saved');
        reply(turn('chef', 'Opening your saved recipes.'));
        return;
      }
      if (asked === 'OPEN_PANTRY') {
        go('/profile/pantry');
        reply(turn('chef', 'Opening My Pantry.'));
        return;
      }
      if (/^OPEN_RECIPE:/.test(asked)) {
        const recipeId = asked.slice('OPEN_RECIPE:'.length).trim();
        if (recipeId) go(cookHref(recipeId));
        reply(turn('chef', 'Opening the full recipe.'));
        return;
      }
      if (/^(?:what(?:'s| is) the next step|next step|continue|keep going)\b/i.test(asked)) {
        const current = focus.current || focusFromThread(history);
        if (!current?.id) {
          reply(turn('chef', 'Which dish are we on? Name it and I’ll give the next step.'));
          return;
        }
        const loaded = await requestJson<Recipe & { steps?: string[] }>(`${getApiUrl()}/api/recipes/${encodeURIComponent(current.id)}`, {}, 'Could not load that recipe.', 15000).catch(() => null);
        const steps = (loaded?.steps || []).map((step) => String(step || '').trim()).filter(Boolean);
        const priorGuide = [...history].reverse().find((item) => item.role === 'chef' && item.answer?.focus?.id === current.id);
        const said = priorGuide?.text || '';
        const index = Math.max(0, steps.findIndex((step) => step === said)) + 1;
        if (!steps.length) {
          startCook(current, spoken);
          return;
        }
        if (index >= steps.length) {
          reply(turn('chef', `That’s the last step for ${current.title}. You’re done, taste and adjust salt if you need to.`, {
            answer: {
              asked, found: { total: 1, recipes: loaded ? [loaded] : [] }, foods: [], focus: current,
              decideActions: [{ label: 'Open full recipe', ask: `OPEN_RECIPE:${current.id}` }],
            },
          }));
          return;
        }
        reply(turn('chef', steps[index], {
          answer: {
            asked, found: { total: 1, recipes: loaded ? [loaded] : [] }, foods: [], focus: current,
            decideActions: [
              { label: 'Next step', ask: 'What’s the next step?' },
              { label: 'Open full recipe', ask: `OPEN_RECIPE:${current.id}` },
            ],
          },
        }));
        return;
      }
      if (/^(?:never mind|cancel|don'?t send)\b/i.test(asked)) {
        reply(turn('chef', 'Canceled, nothing was sent. What should we cook, or who should we reach instead?'));
        return;
      }

      if (chatTurn.kind === 'pantry_check') {
        const current = focus.current || focusFromThread(history);
        if (!current?.id) {
          reply(turn('chef', 'Which dish are we checking, name it, or pick one from earlier, and I’ll compare it to your pantry.', {
            answer: { asked, found: { total: 0, recipes: [] }, foods: [], chefTurn: chatTurn, decideActions: [
              { label: 'Use my pantry', ask: 'Use my pantry' },
              { label: 'What should I cook?', ask: 'What should I cook?' },
            ] },
          }));
          return;
        }
        try {
          const result = await chatAgent(`Do I have everything to cook ${current.title}? Check my pantry.`, history);
          reply(turn('chef', result.reply?.trim() || `Let’s check ${current.title} against your pantry.`, {
            chat: true,
            actions: result.actions,
            answer: { asked, found: { total: 1, recipes: [] }, foods: [], focus: current, chefTurn: chatTurn },
          }));
        } catch {
          reply(turn('chef', `Open ${current.title} and I’ll help compare ingredients, or say Use my pantry.`, {
            answer: { asked, found: { total: 0, recipes: [] }, foods: [], focus: current, pantry: true, chefTurn: chatTurn },
          }));
        }
        return;
      }

      if (asked === 'OPEN_SHOP') {
        go('/cookbook/shopping');
        reply(turn('chef', 'Opening your shopping list.'));
        return;
      }
      if (asked === 'OPEN_WEEK_PLAN') {
        go('/home/meal-plan');
        reply(turn('chef', 'Opening your Week Plan.'));
        return;
      }

      // Confirm purchase amount (“I have four”) while a tortilla clue is pending.
      if (kitchenAsk.current?.pending && kitchenAsk.current.food === 'tortillas' && /\bi have\s+(\d+)\b/i.test(asked)) {
        const amount = asked.match(/\bi have\s+(\d+)\b/i)?.[1] || '4';
        await chloeConfirmPantryAmount('tortillas', amount).catch(() => null);
        kitchenAsk.current = { food: 'tortillas', pending: false };
        const stock = await kitchen.pantry().catch(() => []);
        reply(turn('chef', `Got it, ${amount} tortillas on hand. I updated the grocery list so Monday won’t buy more.`, {
          answer: {
            asked, found: { total: 0, recipes: [] }, foods: ['tortillas'],
            decideActions: [
              { label: 'View week', ask: 'OPEN_WEEK_PLAN' },
              { label: 'Open shopping list', ask: 'OPEN_SHOP' },
            ],
          },
        }));
        return;
      }

      if (chatTurn.kind === 'week_plan') {
        if (chatTurn.mode === 'save') {
          const result = await chloeSaveWeekPlan(asked);
          if (!result) {
            go('/home/meal-plan');
            reply(turn('chef', 'I’ve opened your Week Plan, name the dishes and days and I’ll save them.'));
            return;
          }
          const stock = await kitchen.pantry().catch(() => []);
          const tortillaClue = purchaseClue(stock, 'tortilla');
          let line = result.line;
          const actions = result.decideActions || [];
          if (result.ok && tortillaClue && result.placements?.some((row) => /taco/i.test(row.recipe?.title || ''))) {
            kitchenAsk.current = { food: 'tortillas', pending: true };
            line += ' Your purchase history lists tortillas. Still have enough for the tacos?';
            actions.unshift({ label: 'I have four', ask: 'I have four' }, { label: 'No tortillas left', ask: 'No tortillas left' });
          }
          reply(turn('chef', line, {
            chefTurn: chatTurn,
            answer: {
              asked,
              found: { total: result.placements?.length || 0, recipes: (result.placements || []).map((row) => row.recipe) },
              foods: [],
              chefTurn: chatTurn,
              decideActions: actions,
            },
          }));
          return;
        }
        if (chatTurn.mode === 'move') {
          // “I have four. Move Eru…”, confirm stock first when a clue was pending.
          const haveAmount = asked.match(/\bi have\s+(\d+)\b/i)?.[1];
          if (haveAmount && (kitchenAsk.current?.food === 'tortillas' || /tortilla/i.test(asked))) {
            await chloeConfirmPantryAmount('tortillas', haveAmount).catch(() => null);
            kitchenAsk.current = { food: 'tortillas', pending: false };
          }
          const focusTitle = focus.current?.title || focusFromThread(history)?.title;
          const result = await chloeMoveWeekPlan(asked, focusTitle);
          let line = result?.line || 'I couldn’t move that meal on your Week Plan.';
          if (result?.ok && /\b(?:read|what i need|buy for|grocery|shopping list)\b/i.test(asked)) {
            const buy = await chloeQueryWeekPlan(`read me what I need to buy for ${result.meal?.title || 'it'}`);
            if (buy?.line) line = `${line} ${buy.line.replace(/^[^.]+\.\s*/, '')}`;
          } else if (haveAmount) {
            line = `Noted, ${haveAmount} tortillas on hand. ${line}`;
          }
          reply(turn('chef', line, {
            chefTurn: chatTurn,
            answer: {
              asked,
              found: { total: result?.meal ? 1 : 0, recipes: [] },
              foods: [],
              focus: result?.meal ? { id: result.meal.id, title: result.meal.title } : undefined,
              chefTurn: chatTurn,
              decideActions: result?.decideActions || [{ label: 'View week', ask: 'OPEN_WEEK_PLAN' }],
            },
          }));
          return;
        }
        if (chatTurn.mode === 'query') {
          const result = await chloeQueryWeekPlan(asked);
          reply(turn('chef', result?.line || 'I couldn’t read that from your Week Plan.', {
            chefTurn: chatTurn,
            answer: {
              asked,
              found: { total: result?.meal ? 1 : 0, recipes: [] },
              foods: [],
              focus: result?.meal ? { id: result.meal.id, title: result.meal.title } : undefined,
              chefTurn: chatTurn,
              decideActions: result?.decideActions || [{ label: 'View week', ask: 'OPEN_WEEK_PLAN' }],
            },
          }));
          return;
        }
      }

      if (chatTurn.kind === 'decide' && chatTurn.mode === 'ideas') {
        const ideas = (chatTurn as { ideas?: string[] }).ideas || ['Egg Fried Rice', 'Red Lentil Soup', 'Black Bean Quesadillas'];
        reply(turn('chef', mealIdeasLine(), {
          chefTurn: chatTurn,
          answer: {
            asked, found: { total: ideas.length, recipes: [] }, foods: [], suggest: true, meal: '', chefTurn: chatTurn,
            decideActions: ideas.map((name) => ({ label: name, ask: `How do I make ${name}?` })),
          },
        }));
        return;
      }

      if (chatTurn.kind === 'recommend_category' || (chatTurn.kind === 'decide' && chatTurn.mode === 'category')) {
        const ideas: string[] = Array.isArray(chatTurn.ideas) ? chatTurn.ideas : [];
        const pick = String((chatTurn as { pick?: string }).pick || ideas[0] || '');
        const constraints = (chatTurn.constraints || {}) as { countryName?: string };
        const label = String((chatTurn as { categoryLabel?: string; category?: string }).categoryLabel || (chatTurn as { category?: string }).category || 'meal');
        const line = categoryIdeasLine({
          category: label,
          countryName: constraints.countryName || '',
          pick,
          ideas,
        });
        reply(turn('chef', line, {
          chefTurn: chatTurn,
          answer: {
            asked,
            found: { total: ideas.length, recipes: [] },
            foods: [],
            suggest: true,
            meal: '',
            chefTurn: chatTurn,
            decideActions: (ideas.length ? ideas : [pick].filter(Boolean)).slice(0, 3).map((name) => ({ label: name, ask: `How do I make ${name}?` })),
          },
        }));
        return;
      }

      if (chatTurn.kind === 'decide' && chatTurn.mode === 'ask') {
        const stock = await kitchen.pantry().catch(() => []);
        const tortillaClue = purchaseClue(stock, 'tortilla') || (pantryHas(stock, 'tortilla') ? { name: 'tortillas', purchased: '', uncertain: true } : null);
        const beans = pantryHas(stock, 'black bean') || pantryHas(stock, 'bean');
        if (tortillaClue && beans) {
          kitchenAsk.current = { food: 'tortillas', pending: true };
          const source = tortillaClue.purchased ? 'Your purchase history lists tortillas.' : 'My Kitchen lists tortillas.';
          reply(turn('chef', `${source} Still got a couple left? If you do, those black beans in your pantry would make a good crispy taco.`, {
            chefTurn: chatTurn,
            answer: {
              asked, found: { total: 0, recipes: [] }, foods: ['black beans', 'tortillas'], suggest: true, chefTurn: chatTurn,
              decideActions: [
                { label: 'Yes, use them', ask: 'Yes I still have tortillas, just for me and I am tired' },
                { label: 'No tortillas left', ask: 'No tortillas left, just for me and I am tired' },
                { label: 'Surprise me', ask: 'Surprise me' },
              ],
            },
          }));
          return;
        }
        const when = (chatTurn.constraints as { when?: string })?.when;
        const line = when === 'tomorrow'
          ? 'What sounds right for tomorrow?'
          : (stock.length
            ? DECIDE_PROMPT
            : 'I can pick for you. Want something quick, something comforting, or a surprise?');
        reply(turn('chef', line, {
          chefTurn: chatTurn,
          answer: { asked, found: { total: 0, recipes: [] }, foods: [], suggest: true, meal: '', chefTurn: chatTurn, decideActions: DECIDE_ACTIONS },
        }));
        return;
      }

      // Capture “no cheese” / out of X corrections before ranking.
      if (/\bno cheese\b|\bwithout cheese\b|\bi(?:'m| am) out of\b|\bi don'?t have\b/i.test(asked)) {
        const noCheese = /\bno cheese\b|\bwithout cheese\b/i.test(asked);
        if (noCheese && !excludedFoods.current.includes('cheese')) excludedFoods.current.push('cheese');
        const outOf = asked.match(/\b(?:i(?:'m| am) out of|i don'?t have)\s+([a-z][a-z\s-]{1,30})/i);
        if (outOf?.[1]) {
          const food = outOf[1].replace(/[, .].*$/, '').trim().toLowerCase();
          if (food && !excludedFoods.current.includes(food)) excludedFoods.current.push(food);
          if (/tortilla/i.test(food)) kitchenAsk.current = { food: 'tortillas', pending: false };
        }
      }
      if (chatTurn.kind === 'decide' && chatTurn.mode === 'ask_guests') {
        reply(turn('chef', decideAskGuestsLine(), {
          answer: {
            asked, found: { total: 0, recipes: [] }, foods: [], suggest: true, chefTurn: chatTurn,
            decideActions: [
              { label: '2 people', ask: 'For 2 people' },
              { label: '4 people', ask: 'For 4 people' },
              { label: '6 people', ask: 'For 6 people' },
              { label: 'Surprise me', ask: 'Surprise me' },
            ],
          },
        }));
        return;
      }
      if (chatTurn.kind === 'decide' && chatTurn.mode === 'ask_time') {
        reply(turn('chef', decideAskTimeLine(chatTurn.constraints || {}), {
          answer: {
            asked, found: { total: 0, recipes: [] }, foods: [], suggest: true, chefTurn: chatTurn,
            decideActions: [
              { label: 'About 30 minutes', ask: 'I have 30 minutes' },
              { label: 'I have time', ask: 'I have about 3 hours' },
              { label: 'Surprise me', ask: 'Surprise me' },
            ],
          },
        }));
        return;
      }
      if (chatTurn.kind === 'decide' && chatTurn.mode === 'ask_cuisine') {
        reply(turn('chef', decideAskCuisineLine(), {
          answer: {
            asked, found: { total: 0, recipes: [] }, foods: [], suggest: true, chefTurn: chatTurn,
            decideActions: [
              { label: 'Cameroonian', ask: 'Something Cameroonian' },
              { label: 'Italian', ask: 'Something Italian' },
              { label: 'Surprise me', ask: 'Surprise me' },
            ],
          },
        }));
        return;
      }
      if (chatTurn.kind === 'decide' && chatTurn.mode === 'ask_meal') {
        reply(turn('chef', decideAskMealLine(), {
          answer: {
            asked, found: { total: 0, recipes: [] }, foods: [], suggest: true, chefTurn: chatTurn,
            decideActions: [
              { label: 'Breakfast', ask: 'Breakfast' },
              { label: 'Lunch', ask: 'Lunch' },
              { label: 'Dinner', ask: 'Dinner' },
              { label: 'Surprise me', ask: 'Surprise me' },
            ],
          },
        }));
        return;
      }
      if (chatTurn.kind === 'pantry') {
        const read = await kitchen.pantry().then(
          (stock) => kitchenReadResult({ rows: stock }),
          () => kitchenReadResult({ failed: true }),
        );
        const names = (read.ok ? read.result?.items || [] : []).map((item) => item.name).filter(Boolean);
        const preview = names.slice(0, 6).join(', ');
        const more = names.length > 6 ? ` and ${names.length - 6} more` : '';
        if (!read.ok) {
          reply(turn('chef', kitchenReadSpeech(read), {
            answer: {
              asked, found: { total: 0, recipes: [] }, foods: [], pantry: true, chefTurn: chatTurn,
              decideActions: [{ label: 'Try again', ask: 'What’s in my pantry?' }],
            },
          }));
          return;
        }
        if (chatTurn.mode === 'access') {
          const line = names.length
            ? `Yes, I can see your Cuisine pantry on this device. You’ve got ${names.length} item${names.length === 1 ? '' : 's'}${preview ? `: ${preview}${more}` : ''}. Want ideas from what’s there?`
            : 'Nothing is saved in My Kitchen yet. Tell me what you have and I’ll use that for this cook.';
          reply(turn('chef', line, {
            answer: {
              asked, found: { total: 0, recipes: [] }, foods: names.slice(0, 12), pantry: true, chefTurn: chatTurn,
              decideActions: names.length
                ? [{ label: 'What can I cook?', ask: 'What can I cook with my pantry?' }, { label: 'Open pantry', ask: 'OPEN_PANTRY' }]
                : [{ label: 'Open pantry', ask: 'OPEN_PANTRY' }, { label: 'What should I cook?', ask: 'What should I cook?' }],
            },
          }));
          return;
        }
        reply(turn('chef', names.length
          ? `Got it, using your pantry (${names.length} item${names.length === 1 ? '' : 's'}${preview ? `: ${preview}${more}` : ''}). I’ll match real recipes to what you have.`
          : 'Nothing is saved in My Kitchen yet. Tell me a few ingredients and I’ll work from that.', {
          answer: { asked, found: { total: 0, recipes: [], notice: chatTurn.reason }, foods: names.slice(0, 12), pantry: true, chefTurn: chatTurn },
        }), false);
        if (names.length) go('/home/ingredients-discovery?pantry=1');
        return;
      }
      if (chatTurn.kind === 'draft') {
        const dish = String(chatTurn.dish || 'this dish');
        reply(turn('chef', `I can draft an AI-assisted ${dish} recipe, labeled, not kitchen-tested.`, {
          answer: { asked, found: { total: 0, recipes: [] }, foods: [], chefTurn: chatTurn },
        }));
        go(`/cookbook/ai-recipe?q=${encodeURIComponent(dish)}`);
        return;
      }
      if (chatTurn.kind === 'troubleshoot') {
        const current = focus.current || focusFromThread(history);
        const dishBit = current?.title ? ` on ${current.title}` : '';
        reply(turn('chef', `Pause${dishBit}. Tell me what you’re seeing, too watery, splitting, burning, missing a lid, or running late, and I’ll adjust the next steps from here.`, {
          chefTurn: chatTurn,
          answer: {
            asked,
            found: { total: current?.id ? 1 : 0, recipes: [] },
            foods: [],
            focus: current || undefined,
            chefTurn: chatTurn,
            decideActions: [
              { label: 'Too much water', ask: 'I added too much water' },
              { label: 'No lid', ask: 'I don’t have a lid' },
              { label: 'Running late', ask: 'I’m running 20 minutes late' },
              { label: 'Resume cooking', ask: current?.title ? `Walk through ${current.title}` : 'Where do I start?' },
            ],
          },
        }));
        return;
      }
      if (chatTurn.kind === 'decide' && chatTurn.mode === 'surprise') {
        const meal = chatTurn.constraints?.meal || mealForHour();
        const guests = Number(chatTurn.constraints?.guests) || 0;
        const party = guests >= 2;
        const region = chatTurn.constraints?.countryName || chatTurn.constraints?.region || '';
        const kitchenLimits = chatTurn.constraints || {};
        const microwaveOnly = (kitchenLimits.gearRequired || []).includes('microwave')
          || (kitchenLimits.gearMissing || []).includes('stove');
        const useUp = (kitchenLimits.required || []).map((food: string) => String(food).toLowerCase());
        const tired = /quick|easy|tired/i.test(String(kitchenLimits.mood || ''))
          || (Number(kitchenLimits.minutes) > 0 && Number(kitchenLimits.minutes) <= 30)
          || /\btired|tire|exhausted\b/i.test(asked)
          || microwaveOnly
          || Boolean(kitchenLimits.noShop)
          || useUp.length > 0;
        const maxActive = tired
          ? Math.min(Number(kitchenLimits.minutes) || 20, 20)
          : (Number(kitchenLimits.minutes) || (party ? 90 : 35));
        if (focus.current?.id && /surprise me/i.test(asked)) {
          declinedIds.current = [...declinedIds.current, focus.current.id].slice(-12);
        }
        const excludeIds = [
          ...suggestedIds.current,
          ...declinedIds.current,
          ...((kitchenLimits as { excludedIds?: string[] }).excludedIds || []),
        ];
        const pantry = await kitchen.pantry().catch(() => []);
        const hasBeans = pantryHas(pantry, 'black bean') || pantryHas(pantry, 'bean');
        const tortillaClue = purchaseClue(pantry, 'tortilla');
        const noTortillas = excludedFoods.current.some((food) => /tortilla/i.test(food))
          || /\bno tortilla/i.test(asked)
          || (kitchenAsk.current?.food === 'tortillas' && kitchenAsk.current.pending === false && /\bno\b/i.test(asked));
        const yesTortillas = /\byes\b.*tortilla|still have tortilla/i.test(asked)
          || (kitchenAsk.current?.food === 'tortillas' && kitchenAsk.current.pending === true && /\byes\b/i.test(asked));
        if (yesTortillas) kitchenAsk.current = { food: 'tortillas', pending: false };
        if (noTortillas || /\bno tortilla/i.test(asked)) {
          if (!excludedFoods.current.some((food) => /tortilla/i.test(food))) {
            excludedFoods.current = [...excludedFoods.current, 'tortillas'];
          }
          kitchenAsk.current = { food: 'tortillas', pending: false };
        }

        // Purchase clue only, ask before counting tortillas as stock.
        if (
          tortillaClue
          && !noTortillas
          && !yesTortillas
          && kitchenAsk.current?.food !== 'tortillas'
          && !/surprise me/i.test(asked)
        ) {
          kitchenAsk.current = { food: 'tortillas', pending: true };
          const useBit = useUp.length ? ` We’ll still use up your ${useUp[0]}.` : '';
          reply(turn('chef', `Your purchase history lists tortillas. Still got a couple left?${useBit}`, {
            chefTurn: chatTurn,
            answer: {
              asked, found: { total: 0, recipes: [] }, foods: useUp.length ? useUp : ['tortillas'], suggest: true, chefTurn: chatTurn,
              decideActions: [
                { label: 'Yes, use them', ask: 'Yes I still have tortillas' },
                { label: 'No tortillas left', ask: 'No tortillas left' },
                { label: 'Surprise me', ask: 'Surprise me' },
              ],
            },
          }));
          return;
        }

        const pickConstraints = {
          ...kitchenLimits,
          required: useUp,
          excluded: [...new Set([...(kitchenLimits.excluded || []), ...excludedFoods.current])],
          gearRequired: kitchenLimits.gearRequired || [],
          gearMissing: kitchenLimits.gearMissing || [],
          physical: kitchenLimits.physical || [],
          noShop: Boolean(kitchenLimits.noShop),
        };

        const offerLocal = (localPick: typeof TIRED_FALLBACKS[number], line: string, foods: string[]) => {
          suggestedIds.current = [...suggestedIds.current, localPick.id].slice(-12);
          rememberFocus({ id: localPick.id, title: localPick.title });
          const nextTurn = {
            ...chatTurn,
            constraints: {
              ...pickConstraints,
              meal,
              guests: guests || 1,
              mood: 'quick',
              minutes: Math.min(maxActive, activeMinutes(localPick) || 10),
              excludedIds: suggestedIds.current,
            },
          };
          reply(turn('chef', line, {
            chefTurn: nextTurn,
            answer: {
              asked,
              found: { total: 1, recipes: [localPick as Recipe] },
              foods,
              suggest: true,
              meal,
              mood: 'quick',
              focus: { id: localPick.id, title: localPick.title },
              chefTurn: nextTurn,
              decideActions: [
                { label: 'Start cooking', ask: `Walk through ${localPick.title}` },
                { label: 'Where do I start?', ask: 'Where do I start?' },
                { label: 'Surprise me', ask: 'Surprise me' },
              ],
            },
          }));
        };

        // Microwave / no-store / use-up, never slip in a stovetop dinner.
        if (microwaveOnly || kitchenLimits.noShop || useUp.some((food: string) => /spinach/i.test(food))) {
          let ranked = rankChloePicks(TIRED_FALLBACKS as Recipe[], {
            maxActive: Math.min(15, maxActive),
            excludeIds,
            tired: true,
            guests: guests || 1,
            constraints: pickConstraints,
          });
          if (!ranked.length) {
            ranked = rankChloePicks(TIRED_FALLBACKS as Recipe[], {
              maxActive: Math.min(15, maxActive),
              excludeIds,
              tired: true,
              guests: guests || 1,
              constraints: { ...pickConstraints, required: [] },
            });
          }
          const localPick = ranked[0];
          if (localPick) {
            const spinach = useUp.some((food: string) => /spinach/i.test(food)) || /spinach/i.test(localPick.title);
            const line = localPick.id === 'chloe-microwave-spinach'
              ? 'No tortillas, we’ll use the spinach you’ve got. Microwave spinach bowl: wilt the spinach, crack an egg on top, and finish in the microwave. About 8 minutes, one bowl.'
              : localPick.id === 'chloe-microwave-spinach-beans'
                ? 'Different idea, same kitchen: microwave the beans, wilt the spinach on top, and eat from the bowl. Still microwave-only.'
                : localPick.id === 'chloe-microwave-oats'
                  ? 'If eggs are out, microwave savory oats work with just oats, water, and salt. Still no stove and no shopping.'
                  : chloePickLine(localPick, { tired: true, guests: 1, pantryHint: spinach ? 'spinach' : 'a microwave-safe bowl' });
            offerLocal(localPick, line, spinach ? ['spinach'] : (localPick.ingredients || []).map((item: { name: string }) => item.name).slice(0, 2));
            return;
          }
          reply(turn('chef', 'With microwave-only and no shopping, I need one more confirmed ingredient, do you still have an egg, beans, or oats?', {
            chefTurn: chatTurn,
            answer: {
              asked, found: { total: 0, recipes: [] }, foods: useUp, chefTurn: chatTurn,
              decideActions: [
                { label: 'I have an egg', ask: 'I have an egg, microwave only, use up my spinach' },
                { label: 'I have beans', ask: 'I have beans, microwave only, use up my spinach' },
                { label: 'Surprise me', ask: 'Surprise me' },
              ],
            },
          }));
          return;
        }

        // Kitchen-aware tired picks: beans + confirmed tortillas → crispy tacos; beans without → beans on toast.
        if (tired && hasBeans && !microwaveOnly) {
          const canUseTortillas = !noTortillas && (yesTortillas || pantryHas(pantry, 'tortilla'));
          const localPick = (canUseTortillas
            ? TIRED_FALLBACKS.find((item) => item.id === 'chloe-bean-tacos')
            : TIRED_FALLBACKS.find((item) => item.id === 'chloe-beans-on-toast'))
            || TIRED_FALLBACKS.find((item) => item.id === 'chloe-eggs-toast')
            || TIRED_FALLBACKS[0];
          if (localPick && rankChloePicks([localPick], { maxActive, excludeIds, constraints: pickConstraints }).length) {
            const noCheese = excludedFoods.current.includes('cheese');
            const line = localPick.id === 'chloe-bean-tacos'
              ? `Crispy black bean tacos it is. Mash some beans with a pinch of salt, fold them into two tortillas, and crisp them in a skillet. About 10 minutes and one pan.${noCheese ? ' No cheese.' : ''}`
              : `Let’s switch it up. If you’ve got bread and canned tomatoes, I’d warm the black beans with a few spoonfuls of tomato and pile them on toast. Still one pan, and dinner in about 10 minutes.`;
            offerLocal(localPick, line, ['black beans']);
            return;
          }
        }

        const query = [
          region && /africa/i.test(region) ? 'Cameroonian' : region,
          tired ? 'easy quick' : '',
          useUp[0] || '',
          microwaveOnly ? 'microwave' : '',
          meal,
        ].filter(Boolean).join(' ').trim() || `Find me ${meal}`;
        const answer = await search(query, {
          meal,
          time: String(maxActive),
          sort: 'fastest',
          ...(kitchenLimits.country ? { country: kitchenLimits.country } : {}),
          ...(/africa|cameroon/i.test(region) ? { country: kitchenLimits.country || 'CM' } : {}),
          difficulty: 'Easy',
          limit: '12',
        }).catch(() => null);
        if (!answer) { reply(turn('chef', chefLine('trouble', { asked }), { retry: asked })); return; }

        const bannedFoods = excludedFoods.current.map((food) => food.toLowerCase());
        const filtered = (answer.found.recipes || []).filter((recipe) => {
          const names = (recipe.ingredients || []).map((item) => String(item.name || '').toLowerCase());
          return !bannedFoods.some((food) => names.some((name) => name.includes(food)));
        });
        let ranked = rankChloePicks(filtered, {
          maxActive: tired ? Math.min(maxActive, 25) : maxActive,
          excludeIds,
          tired,
          guests,
          constraints: pickConstraints,
        });
        if (!ranked.length && tired) {
          ranked = rankChloePicks(TIRED_FALLBACKS as Recipe[], {
            maxActive: Math.min(25, maxActive),
            excludeIds,
            tired: true,
            guests: guests || 1,
            constraints: pickConstraints,
          });
        }
        if (!ranked.length && (microwaveOnly || useUp.length)) {
          ranked = rankChloePicks(TIRED_FALLBACKS as Recipe[], {
            maxActive: Math.min(15, maxActive),
            excludeIds,
            tired: true,
            guests: 1,
            constraints: { ...pickConstraints, required: [] },
          });
        }
        const top = ranked[0];
        if (!top) {
          reply(turn('chef', 'Nothing low-effort fit just now. Name an ingredient you have, or say Use my pantry.', {
            chefTurn: chatTurn,
            answer: { asked, found: { total: 0, recipes: [] }, foods: [], chefTurn: chatTurn, decideActions: DECIDE_ACTIONS },
          }));
          return;
        }
        if (top.id) {
          suggestedIds.current = [...suggestedIds.current.filter((id) => id !== top.id), String(top.id)].slice(-12);
          rememberFocus({ id: top.id, title: top.title });
        }
        const pantryNames = pantry.map((item) => item.name.toLowerCase());
        const need: string[] = (top.ingredients || []).map((item: { name: string }) => item.name).filter(Boolean).slice(0, 3);
        const missingBasics = need.filter((name: string) => !pantryNames.some((have) => have.includes(name.toLowerCase().split(' ')[0])));
        const pantryHint = missingBasics.length ? missingBasics.slice(0, 2).join(' and ').toLowerCase() : need.slice(0, 2).join(' and ').toLowerCase();
        const nextTurn = {
          ...chatTurn,
          constraints: {
            ...pickConstraints,
            meal,
            guests: guests || (tired ? 1 : guests),
            mood: tired ? 'quick' : kitchenLimits.mood,
            minutes: maxActive,
            excludedIds: suggestedIds.current,
          },
        };
        const textLine = chloePickLine(top, { tired, guests: guests || (tired ? 1 : 0), pantryHint });
        reply(turn('chef', textLine, {
          chefTurn: nextTurn,
          answer: {
            asked,
            found: { total: 1, recipes: [top] },
            foods: useUp,
            suggest: true,
            meal,
            mood: tired ? 'quick' : '',
            focus: { id: top.id, title: top.title },
            chefTurn: nextTurn,
            explore: `/explore?meal=${encodeURIComponent(meal)}&time=${maxActive}&difficulty=Easy&mode=all`,
            decideActions: [
              { label: 'Start cooking', ask: `Walk through ${top.title}` },
              { label: 'Where do I start?', ask: 'Where do I start?' },
              { label: 'Surprise me', ask: 'Surprise me' },
            ],
          },
        }));
        return;
      }
      if (chatTurn.kind === 'narrow') {
        const meal = chatTurn.constraints?.meal || mealForHour();
        const tired = /quick|easy|tired/i.test(String(chatTurn.constraints?.mood || ''));
        const maxActive = Number(chatTurn.constraints?.minutes) || (tired ? 20 : 35);
        const answer = await search([chatTurn.constraints?.countryName, tired ? 'easy' : '', meal].filter(Boolean).join(' ') || `Find me ${meal}`, {
          meal,
          time: String(maxActive),
          sort: 'fastest',
          difficulty: 'Easy',
          ...(chatTurn.constraints?.country ? { country: chatTurn.constraints.country } : {}),
          limit: '12',
        }).catch(() => null);
        if (!answer) { reply(turn('chef', chefLine('trouble', { asked }), { retry: asked })); return; }
        const ranked = rankChloePicks(answer.found.recipes || [], {
          maxActive,
          excludeIds: suggestedIds.current,
          tired,
          guests: Number(chatTurn.constraints?.guests) || 0,
        });
        const top = ranked[0];
        if (top?.id) {
          suggestedIds.current = [...suggestedIds.current, String(top.id)].slice(-12);
          rememberFocus({ id: top.id, title: top.title });
        }
        reply(turn('chef', top
          ? chloePickLine(top, { tired, guests: Number(chatTurn.constraints?.guests) || 0 })
          : 'Want to loosen a limit, or name an ingredient?', {
          chefTurn: chatTurn,
          answer: {
            asked,
            found: { total: top ? 1 : 0, recipes: top ? [top] : [] },
            foods: [],
            suggest: true,
            meal,
            country: chatTurn.constraints?.country,
            countryName: chatTurn.constraints?.countryName,
            focus: top ? { id: top.id, title: top.title } : undefined,
            chefTurn: chatTurn,
            decideActions: top
              ? [
                { label: 'Start cooking', ask: `Walk through ${top.title}` },
                { label: 'Surprise me', ask: 'Surprise me' },
              ]
              : DECIDE_ACTIONS,
          },
        }));
        return;
      }

      // “Where do I start?” → first verified step in chat (don’t re-pitch the shortlist).
      if (isWalkThrough(asked) || chatTurn.kind === 'guide') {
        const current = focus.current || focusFromThread(history);
        const lastRecipes = [...history].reverse().find((item) => (item.answer?.found?.recipes || []).length)?.answer?.found?.recipes || [];
        const pick = current?.id
          ? (lastRecipes.find((recipe) => recipe.id === current.id) || current)
          : lastRecipes[0];
        if (!pick?.id && !pick?.title) {
          reply(turn('chef', 'Which dish should we start, name it, or tap Start cooking on a card.'));
          return;
        }
        rememberFocus({ id: String(pick.id), title: String(pick.title || 'this dish') });
        let recipe = pick as Recipe;
        if (!firstRecipeStep(recipe)) {
          const loaded = await requestJson<Recipe>(`${getApiUrl()}/api/recipes/${encodeURIComponent(String(pick.id))}`, {}, 'Could not load that recipe.', 15000).catch(() => null);
          if (loaded?.steps?.length) recipe = loaded;
        }
        const step = firstRecipeStep(recipe);
        if (!step) {
          startCook({ id: String(pick.id), title: String(pick.title) }, spoken);
          return;
        }
        reply(turn('chef', step, {
          chefTurn: { kind: 'guide', mode: 'step', dish: recipe.title, constraints: chatTurn.constraints || {} },
          answer: {
            asked,
            found: { total: 1, recipes: [recipe] },
            foods: [],
            focus: { id: String(recipe.id), title: String(recipe.title) },
            decideActions: [
              { label: 'Next step', ask: 'What’s the next step?' },
              { label: 'Open full recipe', ask: `OPEN_RECIPE:${recipe.id}` },
              { label: 'Surprise me', ask: 'Surprise me' },
            ],
          },
        }));
        return;
      }

      // Naming the shortlisted dish again → open/walk it, don’t re-pitch the shortlist.
      if (chatTurn.kind === 'recipe' && chatTurn.dish) {
        const named = String(chatTurn.dish).toLowerCase();
        const current = focus.current || focusFromThread(history);
        const lastRecipes = [...history].reverse().find((item) => (item.answer?.found?.recipes || []).length)?.answer?.found?.recipes || [];
        const match = [current, ...lastRecipes.map((recipe) => ({ id: recipe.id, title: recipe.title }))]
          .find((item) => item?.id && item.title && named.includes(item.title.toLowerCase().slice(0, 12)));
        if (match?.id) {
          startCook({ id: match.id, title: match.title }, spoken);
          return;
        }
        const answer = await search(String(chatTurn.dish), { limit: '3' }).catch(() => null);
        if (answer?.found?.recipes?.[0]?.id) {
          const top = answer.found.recipes[0];
          rememberFocus({ id: top.id, title: top.title });
          reply(turn('chef', `I have ${top.title}. Want me to walk you through the steps, or open the full recipe?`, {
            answer: { ...answer, asked, foods: [], focus: { id: top.id, title: top.title }, chefTurn: chatTurn },
          }));
          return;
        }
      }

      const prior = priorChefIntent(history) as Parameters<typeof interpretCookingRequest>[1];
      const intent = interpretCookingRequest(asked, prior) as ReturnType<typeof interpretCookingRequest> & {
        country?: string; countryName?: string; category?: string; categoryLabel?: string; tags?: string[]; mood?: string; queryHint?: string;
      };

      const shortlist = (answer: Answer, extras: Partial<Answer> = {}) => {
        const recipes = (answer.found.recipes || []).slice(0, RECOMMENDATION_LIMIT);
        answer.found = { ...answer.found, recipes, total: Number(answer.found.total) || recipes.length };
        Object.assign(answer, extras);
        return answer;
      };

      // Soft “help me cook / decide dinner” is a meal suggestion, not a signed-in chat turn.
      if (/^(?:help me (?:cook|decide|choose)|help me cook (?:dinner|lunch|breakfast|tonight)|i need (?:dinner|lunch|breakfast) ideas?)\b/i.test(asked)) {
        const meal = /\b(?:breakfast|brunch)\b/i.test(asked) ? 'breakfast' : /\blunch\b/i.test(asked) ? 'lunch' : 'dinner';
        const answer = await search(`Find me ${meal}`, { meal, time: '45', difficulty: 'Easy', limit: String(RECOMMENDATION_LIMIT) }).catch(() => null);
        if (!answer) { reply(turn('chef', chefLine('trouble', { asked }), { retry: asked })); return; }
        shortlist(answer, { suggest: true, meal, explore: `/explore?meal=${encodeURIComponent(meal)}&time=45&difficulty=Easy&mode=all` });
        reply(turn('chef', chefLine('suggest', { asked, total: Math.min(RECOMMENDATION_LIMIT, Number(answer.found.total) || 0), meal }), { answer }));
        return;
      }
      if (intent.intent === 'suggest') {
        const meal = intent.meal || mealForHour();
        const answer = await search(`Find me ${meal}`, { meal, time: '45', difficulty: 'Easy', limit: String(RECOMMENDATION_LIMIT) }).catch(() => null);
        if (!answer) { reply(turn('chef', chefLine('trouble', { asked }), { retry: asked })); return; }
        shortlist(answer, { suggest: true, meal, explore: `/explore?meal=${encodeURIComponent(meal)}&time=45&difficulty=Easy&mode=all` });
        reply(turn('chef', chefLine('suggest', { asked, total: Math.min(RECOMMENDATION_LIMIT, Number(answer.found.total) || 0), meal }), { answer }));
        return;
      }
      if (intent.intent === 'recommend_category') {
        const label = intent.categoryLabel || intent.category || 'dish';
        const query = (intent.queryHint
          || [intent.mood, intent.category === 'with_ingredient' ? '' : (intent.category || label), intent.countryName || intent.country].filter(Boolean).join(' ').trim()
          || String(intent.category || label));
        const extra: Record<string, string> = { limit: String(RECOMMENDATION_LIMIT) };
        if (intent.meal) extra.meal = intent.meal;
        if (intent.country) extra.country = intent.country;
        if (intent.mood === 'quick') extra.time = '30';
        const answer = await search(query, extra).catch(() => null);
        if (!answer) { reply(turn('chef', chefLine('trouble', { asked }), { retry: asked })); return; }
        const shown = Math.min(RECOMMENDATION_LIMIT, (answer.found.recipes || []).length);
        shortlist(answer, {
          suggest: true,
          meal: intent.meal || '',
          category: intent.category || '',
          categoryLabel: label,
          tags: intent.tags || [],
          mood: intent.mood || '',
          country: intent.country || '',
          countryName: intent.countryName || '',
          explore: `/explore?q=${encodeURIComponent(query)}&mode=all`,
        });
        reply(turn('chef', recommendationCopy({
          categoryLabel: label,
          meal: intent.meal || '',
          mood: intent.mood || '',
          total: Number(answer.found.total) || shown,
          shown,
        }), { answer }));
        return;
      }
      if (intent.intent === 'pantry') {
        reply(turn('chef', 'Sure, let’s see what your pantry can make. I’ll compare your saved foods to real recipes.', {
          answer: { asked, found: { total: 0, recipes: [], notice: intent.reason }, foods: [], pantry: true },
        }), false);
        return;
      }

      // Live GPT agent when we’re already in a chat, on a dish, or asking a real question.
      const wantsChat = Boolean(focus.current || focusFromThread(history) || HELP.test(asked) || isSeriousTalk(asked) || /\?\s*$/.test(asked) || history.filter((item) => item.role === 'user').length > 1);
      if (wantsChat) {
        try {
          const result = await chatAgent(asked, history);
          if (result.reply?.trim()) {
            const recipes = (result.recipes || []).slice(0, 4);
            if (recipes.length === 1) rememberFocus({ id: recipes[0].id, title: recipes[0].title });
            else if (result.actions?.some((action) => action.type === 'start_cooking')) {
              const cook = result.actions.find((action) => action.type === 'start_cooking');
              if (cook) rememberFocus({ id: cook.recipeId, title: cook.title });
            }
            reply(turn('chef', result.reply.trim(), {
              chat: true,
              actions: result.actions,
              answer: recipes.length ? { asked, found: { total: recipes.length, recipes }, foods: [], focus: focus.current || undefined } : undefined,
            }));
            return;
          }
        } catch (reason) {
          const needsAccount = /sign in/i.test(reason instanceof Error ? reason.message : '') || (reason as { status?: number }).status === 401;
        if (isEmergencyTalk(asked)) { reply(turn('chef', seriousLine(asked), { signIn: needsAccount })); return; }
          if (needsAccount && !intent.dish && !intent.required?.length && !intent.country) {
            reply(turn('chef', chefLine('sign-in', { asked }), { signIn: true, searchFor: asked }));
            return;
          }
        }
      }

      // Foods + country (or foods alone): structured catalog search.
      if ((intent.required?.length || intent.country) && !intent.dish) {
        const foods = (intent.required || []).map((item: unknown) => String(item));
        const queryBits = [intent.countryName || '', foods.slice(0, 4).join(' '), intent.meal || ''].filter(Boolean).join(' ').trim() || asked;
        const extra: Record<string, string> = {};
        if (intent.country) extra.country = intent.country;
        if (intent.meal) extra.meal = intent.meal;
        if (intent.minutes) extra.time = String(intent.minutes);
        if (foods.length) extra.ingredients = foods.join(',');
        let answer = await search(queryBits, extra).catch(() => null);
      if (!answer) { reply(turn('chef', chefLine('trouble', { asked }), { retry: asked })); return; }
        if (!(Number(answer.found.total) > 0) && intent.country && foods.length) {
          const softBits = [intent.countryName, intent.meal].filter(Boolean).join(' ').trim() || intent.countryName || asked;
          const softExtra: Record<string, string> = { country: intent.country };
          if (intent.meal) softExtra.meal = intent.meal;
          if (intent.minutes) softExtra.time = String(intent.minutes);
          const soft = await search(softBits, softExtra).catch(() => null);
          if (soft && Number(soft.found.total) > 0) {
            soft.found.notice = intent.reason
              || `No exact match for every food, here are ${intent.countryName || 'those'} dishes you can adapt with ${foods.slice(0, 3).join(', ')}.`;
            answer = soft;
          }
        }
        const near = [...(answer.found.alternatives || []), ...(answer.found.excluded || [])];
        if (near.length && !(answer.found.alternatives || []).length) answer.found.alternatives = near.slice(0, 4);
        answer.foods = foods;
        answer.country = intent.country || '';
        answer.countryName = intent.countryName || '';
        answer.meal = intent.meal || '';
        const explore = new URLSearchParams({ mode: 'all', q: queryBits });
        if (intent.country) explore.set('country', intent.country);
        if (intent.meal) explore.set('meal', intent.meal);
        if (foods.length && Number(answer.found.total) > 0 && extra.ingredients) explore.set('ingredients', foods.join(','));
        answer.explore = `/explore?${explore.toString()}`;
        if (intent.reason && !answer.found.notice) answer.found.notice = intent.reason;
        reply(turn('chef', wording(answer), { answer }));
        return;
      }

      const placeExtra: Record<string, string> = {};
      if (intent.country) placeExtra.country = intent.country;
      if (intent.meal) placeExtra.meal = intent.meal;
      if (intent.minutes) placeExtra.time = String(intent.minutes);
      const answer = await search(intent.dish || asked, placeExtra).catch(() => null);
      if (!answer) { reply(turn('chef', chefLine('trouble', { asked }), { retry: asked })); return; }
      if (intent.countryName) {
        answer.country = intent.country || '';
        answer.countryName = intent.countryName;
      }
      reply(turn('chef', wording(answer), { answer }));
    } finally { if (id === latest.current) setBusy(false); }
  };
  askRef.current = ask;

  const pickRecipe = (recipe: Recipe) => {
    const nextFocus = { id: recipe.id, title: recipe.title };
    rememberFocus(nextFocus);
    const nextTurn = turn('chef', `Got it, ${recipe.title}. Want me to walk you through the steps, or open the full recipe?`, {
      answer: { asked: recipe.title, found: { total: 1, recipes: [recipe] }, foods: [], focus: nextFocus },
    });
    setThread((list) => [...list, nextTurn]);
    if (aloudRef.current) say(nextTurn.text, keepTalking.current);
  };

  const row = (recipe: Recipe) => (
    <Pressable key={recipe.id} accessibilityRole="button" accessibilityLabel={`${recipe.title}. ${line(recipe)}`} onPress={() => pickRecipe(recipe)} style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.surfaceSoft : 'transparent' }]}>
      <DishPhoto recipe={recipe} style={{ width: 56, height: 56, borderRadius: 12 }} />
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text numberOfLines={2} style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 15, lineHeight: 20 }}>{recipe.title}</Text>
      <Text numberOfLines={1} style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 13 }}>{line(recipe)}</Text>
    </View>
    </Pressable>
  );
  const action = (label: string, onPress: () => void, primary = false) => (
    <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.action, primary ? { backgroundColor: colors.accentFill } : { borderWidth: 1, borderColor: colors.line }]}>
      <Text style={{ color: primary ? colors.onAccent : colors.text, fontFamily: 'Figtree_700Bold', fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
  const muted = { color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 14, lineHeight: 20 } as const;

  const details = (item: Turn) => {
    const answer = item.answer;
    if (item.actions?.length) {
      return <View style={{ gap: 8, marginTop: 10 }}>
        {item.actions.map((entry) => {
          if (entry.type === 'start_cooking') {
            return action(`Walk through ${entry.title}`, () => startCook({ id: entry.recipeId, title: entry.title }), true);
          }
          if (entry.type === 'save_recipe') {
            return action(`Save ${entry.title}`, () => go(`/home/recipe/${entry.recipeId}`));
          }
          return action(`Groceries for ${entry.title}`, () => go(`/home/recipe/${entry.recipeId}`));
        })}
      </View>;
    }
    if (!answer) return null;
    const total = Number(answer.found.total) || 0;
    const shown = (answer.found.recipes || []).slice(0, RECOMMENDATION_LIMIT);
    const near = (answer.found.alternatives || []).slice(0, RECOMMENDATION_LIMIT);
    const named = (answer.found.dishes || []).filter((dish) => dish.name).slice(0, RECOMMENDATION_LIMIT);
    const refused = answer.found.plan?.fallback?.kind === 'refuse';
    const explore = answer.explore || `/explore?q=${encodeURIComponent(answer.asked)}&mode=all`;
    const current = answer.focus || focusFromAnswer(answer);
    if (answer.hello || (answer.decideActions || []).length) {
      const chips = answer.decideActions?.length
        ? answer.decideActions
        : [
          { label: 'What should I cook?', ask: 'What should I cook?' },
          { label: 'Use my pantry', ask: 'Use my pantry' },
        ];
      return <View style={{ gap: 8, marginTop: 10 }}>
        {chips.map((chip) => action(chip.label, () => {
          if (/pantry/i.test(chip.ask) && !/what should/i.test(chip.ask)) go('/home/ingredients-discovery?pantry=1');
          else void ask(chip.ask);
        }, chip.label === chips[0]?.label))}
      </View>;
    }
    if (answer.pantry) {
      return <View style={{ gap: 8, marginTop: 10 }}>
        {action('Find recipes from my pantry', () => go('/home/ingredients-discovery?pantry=1'), true)}
        {action('Suggest something anyway', () => { void ask('What should I cook?'); })}
      </View>;
    }
    return <View style={{ gap: 8, marginTop: 10 }}>
      {total > 0 ? <>
        {answer.found.notice ? <Text style={muted}>{answer.found.notice}</Text> : null}
        {shown.map(row)}
        {current ? action(`Walk through ${current.title}`, () => startCook(current), true) : null}
        {current ? action('Open full recipe', () => go(`/home/recipe/${current.id}`)) : null}
        {total > 1 ? action(answer.suggest ? `See more ${extraMeal(answer)}` : `See all ${total.toLocaleString()}`, () => go(explore)) : null}
        {answer.foods.length ? action('Cook with these ingredients', () => go(`/home/ingredients-discovery?ingredients=${encodeURIComponent(answer.foods.join(','))}`)) : null}
      </> : refused ? action('Browse every dish', () => go('/explore?mode=all'), true) : <>
        {answer.found.notice ? <Text style={muted}>{answer.found.notice}</Text> : null}
        {near.length ? near.map(row) : null}
        {!near.length && named.length ? <Text style={muted}>Known as {named.map((dish) => dish.name).join(', ')}, not fully written here yet.</Text> : null}
        {action(answer.suggest ? 'Browse every dish' : 'Write an AI-assisted recipe', () => go(explore), true)}
      </>}
    </View>;
  };

  const bubble = (item: Turn) => item.role === 'user'
    ? <View key={item.id} style={[styles.bubble, styles.mine, { backgroundColor: colors.accentFill }]}><Text selectable style={{ color: colors.onAccent, fontFamily: 'Figtree_600SemiBold', fontSize: 15, lineHeight: 21 }}>{item.text}</Text></View>
    : <View key={item.id} style={[styles.bubble, styles.theirs, { backgroundColor: colors.surfaceSoft }]}>
      <Text selectable style={{ color: colors.text, fontFamily: 'Figtree_500Medium', fontSize: 15, lineHeight: 22 }}>{item.text}</Text>
      {details(item)}
      {item.retry ? <View style={{ marginTop: 8 }}>{action('Try again', () => { void ask(item.retry); })}</View> : null}
      {item.searchFor ? <View style={{ marginTop: 8 }}>{action('Search recipes instead', () => go(`/explore?q=${encodeURIComponent(item.searchFor || '')}&mode=all`))}</View> : null}
    </View>;

  const footer = (
    <View style={{ gap: 8 }}>
      {hearing ? (
        <View style={[styles.talking, { backgroundColor: colors.accentSoft }]}>
          <ChefVoiceMeter state={speaking ? 'speaking' : 'listening'} compact />
          <Text accessibilityLiveRegion="polite" style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 14, flex: 1 }}>
            {speaking ? 'Speaking… just talk to cut in' : chefLine('listening', { asked: String(thread.length) })}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Stop listening" onPress={stopListening} style={[styles.round, { backgroundColor: colors.accentFill }]}>
            <Icon name="close" size={18} color={colors.onAccent} />
          </Pressable>
        </View>
      ) : null}
      {speaking && !hearing ? (
        <View style={[styles.talking, { backgroundColor: colors.accentSoft }]}>
          <ChefVoiceMeter state="speaking" compact />
          <Text accessibilityLiveRegion="polite" style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 14, flex: 1 }}>Chloe is speaking, just talk to cut in</Text>
        </View>
      ) : null}
      {busy && !hearing && !speaking ? <ChefVoiceMeter state="thinking" compact /> : null}
      {heardNote && !hearing ? (
        <View style={[styles.note, { backgroundColor: colors.warningSoft }]}>
          <Text accessibilityLiveRegion="polite" style={{ color: colors.warning, fontFamily: 'Figtree_600SemiBold', fontSize: 13, flex: 1, lineHeight: 18 }}>{heardNote}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Dismiss" onPress={() => setHeardNote('')} hitSlop={8}>
            <Text style={{ color: colors.warning, fontFamily: 'Figtree_700Bold', fontSize: 13 }}>OK</Text>
          </Pressable>
        </View>
      ) : null}
      {!hearing ? (
    <View style={[styles.box, { backgroundColor: colors.surface, borderColor: colors.line }]}>
          <TextInput
            value={text}
            onChangeText={setText}
            onSubmitEditing={() => { void ask(); }}
            autoFocus={Platform.OS === 'web' && !keepTalking.current}
            placeholder={focus.current ? `Ask about ${focus.current.title}…` : 'Talk or type…'}
            placeholderTextColor={colors.textMuted}
            accessibilityLabel="Ask Cuisine"
            returnKeyType="send"
            maxLength={500}
            style={[styles.input, { color: colors.text, outlineStyle: 'none' } as object]}
          />
          <Pressable accessibilityRole="button" accessibilityLabel="Send" onPress={() => { void ask(); }} style={[styles.round, { backgroundColor: colors.accentFill }]}>
            <Icon name="arrowRight" size={18} color={colors.onAccent} />
          </Pressable>
    </View>
      ) : null}
      {!hearing && thread.length ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Start a new chat" onPress={() => { stopEnglishVoice(); keepTalking.current = false; focus.current = null; setThread([]); setHeardNote(''); AsyncStorage.removeItem(CHEF_THREAD_KEY).catch(() => undefined); }} hitSlop={8} style={{ alignSelf: 'flex-end', minHeight: 36, justifyContent: 'center' }}>
          <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_600SemiBold', fontSize: 13 }}>New chat</Text>
        </Pressable>
      ) : null}
    </View>
  );

  return (
    <Sheet visible={open} onClose={() => setOpen(false)} title="Chloe" placement="side" footer={footer} scrollKey={thread.length * 2 + (busy ? 1 : 0)}>
      <View style={{ gap: 12 }}>
        <Pressable
          accessibilityRole="switch"
          accessibilityLabel={aloud ? 'Sound on' : 'Sound off'}
          accessibilityState={{ checked: aloud }}
          onPress={() => {
            const next = !aloud;
            setAloud(next);
            aloudRef.current = next;
            if (!next) stopEnglishVoice();
            else {
              unlockEnglishVoice();
              const last = [...thread].reverse().find((item) => item.role === 'chef');
              if (last?.text) say(last.text, false);
              else setHeardNote('Sound on, Chloe will speak her next reply.');
            }
          }}
          style={{ alignSelf: 'flex-start', minHeight: 40, borderRadius: 20, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: aloud ? colors.accentFill : colors.surfaceSoft }}
        >
          <Text style={{ color: aloud ? colors.onAccent : colors.text, fontFamily: 'Figtree_700Bold', fontSize: 13 }}>{aloud ? 'Sound on' : 'Sound off'}</Text>
        </Pressable>
        {thread.length === 0 && !hearing ? (
          <View style={{ gap: 12 }}>
            <View style={[styles.intro, { backgroundColor: colors.surfaceSoft }]}>
              <View style={[styles.mark, { backgroundColor: colors.accentSoft }]}>
                <Icon name="hat" size={18} color={colors.accent} />
        </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>Talk while you cook</Text>
                <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 14, lineHeight: 20 }}>{GREETING}</Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {STARTERS.map((item) => (
                <Pressable
                  key={item.label}
                  accessibilityRole="button"
                  accessibilityLabel={item.label}
                  onPress={() => {
                    if (item.href) go(item.href);
                    else if (item.ask) void ask(item.ask);
                  }}
                  style={({ pressed }) => [styles.chip, { backgroundColor: pressed ? colors.accentSoft : colors.surface, borderColor: colors.line }]}
                >
                  <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 13 }}>{item.label}</Text>
                </Pressable>
              ))}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Start talking"
                onPress={() => listen()}
                style={({ pressed }) => [styles.chip, { backgroundColor: pressed ? colors.accentSoft : colors.accentFill, borderColor: colors.accentFill }]}
              >
                <Text style={{ color: colors.onAccent, fontFamily: 'Figtree_600SemiBold', fontSize: 13 }}>Tap to talk</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
        <View accessibilityLiveRegion="polite" style={{ gap: 10 }}>{thread.map(bubble)}</View>
        {busy ? <Text accessibilityLiveRegion="polite" style={[muted, { fontFamily: 'Figtree_500Medium' }]}>Thinking…</Text> : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  intro: { borderRadius: 18, padding: 14, flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  mark: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  chip: { minHeight: 40, borderRadius: 999, borderWidth: 1, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  note: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 10 },
  talking: { minHeight: 56, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 10 },
  box: { minHeight: 52, borderRadius: 999, borderWidth: 1, paddingLeft: 16, paddingRight: 6, flexDirection: 'row', alignItems: 'center', gap: 6 },
  input: { flex: 1, minHeight: 44, fontFamily: 'Figtree_500Medium', fontSize: 16, minWidth: 0 },
  round: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 4, borderRadius: 14 },
  action: { minHeight: 44, borderRadius: 999, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  bubble: { borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, maxWidth: '94%' },
  mine: { alignSelf: 'flex-end', borderBottomRightRadius: 6 },
  theirs: { alignSelf: 'flex-start', borderTopLeftRadius: 6 },
});
