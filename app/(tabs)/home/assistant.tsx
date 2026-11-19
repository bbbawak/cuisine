import { useLocalSearchParams, useRouter } from 'expo-router';
import { formatMinutes } from '@/lib/time';
import React, { useEffect, useRef, useState } from 'react';
import { Linking, Platform, Pressable, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LiveVoiceCoach } from '@/features/voice/LiveVoiceCoach';
import { Button } from '@/kit/Button';
import { chefApi } from '@/lib/chefApi';
import { kitchen, PantryItem } from '@/lib/kitchen';
import { chefMemory } from '@/lib/chefMemory';
import { addPantryGroceries } from '@/lib/pantryGroceries';
import { requestJson } from '@/lib/http';
import { searchPublishedCatalog } from '@/lib/catalog';
import { speakEnglish, stopEnglishVoice } from '@/lib/englishVoice';
import { mergeGroceries } from '../../../shared/grocery-merge';
import { mealsForRequest, parseSearchIntent } from '../../../shared/catalog-search';
import { interpretCookingRequest } from '../../../shared/cooking-intent';
import { recommendationCopy, RECOMMENDATION_LIMIT } from '../../../shared/chef-conversation';
import {
  DECIDE_ACTIONS,
  decideAskCuisineLine,
  decideAskMealLine,
  interpretChefChatTurn,
} from '../../../shared/chef-turn';
import {
  advancePlanStep,
  applyPlanSubstitution,
  currentStepLine,
  describePantryAgainstPlan,
  detectRetailer,
  extractZip,
  improviseCookingPlan,
  missingGroceryItems,
  parseHaveFoods,
  parseServingsAsk,
  parseThighsSub,
  recommendLine,
  retailerSearchUrl,
  scalePlanServings,
  wantsGroceryAdd,
  wantsGuide,
  wantsPantryCheck,
  wantsSavePlan,
} from '../../../shared/chef-session';
import { CHEF_NAME, chefLine, mealForHour, mealIdeasLine } from '../../../shared/chef-voice';
import { recipes as writtenRecipes } from '../../../backend/data.js';
import type { Recipe } from '@/lib/chefApi';
import { getApiUrl } from '@/utils/api';
import { pantryReadiness } from '../../../shared/pantry-match';
import { recordEvent } from '@/lib/events';
import { Page } from '@/features/menu/ui';
import { Icon } from '@/kit/Icon';
import { Waveform } from '@/kit/Waveform';
import { useTheme } from '@/theme/ThemeProvider';

type Line = { role: 'user' | 'assistant'; content: string; chefTurn?: Record<string, unknown> };
type CookOption = { id: string; title: string; cuisine: string; minutes: number | null; author: string; label: string; why?: string[]; missing: { name: string; text: string }[]; unknown: string[] };
type CookProposal = { understood: { store?: boolean; signals?: { cooked: number; saved: number; dismissed: number }; place: string; region?: string; meal?: string; gearMissing?: string[]; diets?: string[]; minutes: number | null; ingredients: string[]; pantryItems?: number; stale?: string[] }; notes: string[]; options: CookOption[]; longer: CookOption[] };
type Heard = {
  lang: string;
  start: () => void;
  onresult: ((event: { results: { 0?: { 0?: { transcript?: string } } } }) => void) | null;
  onerror: (() => void) | null;
};

export function AssistantChat({ title, subtitle, voice = false }: { title: string; subtitle: string; voice?: boolean }) {
  const { colors } = useTheme();
  const [text, setText] = useState('');
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [hearing, setHearing] = useState(false);
  const [proposal, setProposal] = useState<CookProposal | null>(null);
  // Published recipes that match the question, shown when the assistant cannot answer.
  const [fallback, setFallback] = useState<Recipe[]>([]);
  const [notice, setNotice] = useState('');
  // My Kitchen is read only when the cook allows it, and a country is only a saved hint for "local" requests. Both stay on this device.
  const [useKitchen, setUseKitchen] = useState(true);
  const [country, setCountry] = useState('');
  const [prefsOpen, setPrefsOpen] = useState(false);
  // Where the cook is asking from. It starts from the page and the cook can change it.
  type Place = 'discover' | 'kitchen' | 'cooking';
  const [place, setPlace] = useState<Place | null>(null);
  const [memoryOn, setMemoryOn] = useState(false);
  const [remembered, setRemembered] = useState({ cooked: 0, dismissed: 0 });
  // "Not for me" in this visit. It is only remembered after the cook opts in.
  const [hidden, setHidden] = useState<string[]>([]);
  const [cooking, setCooking] = useState<{ recipeId: string; title: string } | null>(null);
  const [decideActions, setDecideActions] = useState<{ label: string; ask: string }[]>([]);
  const [aloud, setAloud] = useState(true);
  const [shopZip, setShopZip] = useState('');
  const [activePlan, setActivePlan] = useState<ReturnType<typeof improviseCookingPlan> | null>(null);
  const asked = useRef(false);
  const sending = useRef(false);
  const chefMemoryTurn = useRef<Record<string, unknown> | null>(null);
  const aloudRef = useRef(true);
  const planRef = useRef<ReturnType<typeof improviseCookingPlan> | null>(null);
  const params = useLocalSearchParams<{ q?: string; recipe?: string; voice?: string }>();
  const router = useRouter();
  aloudRef.current = aloud;
  planRef.current = activePlan;

  const speakReply = (value: string) => {
    if (!aloudRef.current || !value?.trim()) return;
    void speakEnglish(value).catch(() => undefined);
  };


  useEffect(() => {
    AsyncStorage.multiGet(['cuisine.chefUseKitchen', 'cuisine.chefCountry']).then((rows) => {
      if (rows[0]?.[1] === 'off') setUseKitchen(false);
      if (rows[1]?.[1]) setCountry(rows[1][1] as string);
    }).catch(() => undefined);
  }, []);
  const refreshMemory = () => chefMemory.read().then((memory) => { setMemoryOn(memory.on); setRemembered({ cooked: memory.cooked.length, dismissed: memory.dismissed.length }); });
  useEffect(() => { void refreshMemory(); kitchen.cook().then((session) => setCooking(session?.recipeId ? { recipeId: session.recipeId, title: session.title || 'your recipe' } : null)).catch(() => undefined); }, []);
  const context: Place = place ?? (params.recipe ? 'cooking' : useKitchen ? 'kitchen' : 'discover');
  const changeMemory = async (value: boolean) => { await chefMemory.setOn(value); await refreshMemory(); };
  const forgetMemory = async () => { await chefMemory.forget(); setHidden([]); await refreshMemory(); setNotice(`${CHEF_NAME} has forgotten your cooks and your “not for me” choices. Your saved recipes are untouched.`); };
  async function notForMe(option: CookOption) {
    setHidden((list) => [...list, option.id]);
    const kept = await chefMemory.dismiss(option.id);
    await refreshMemory();
    setNotice(kept ? `${option.title} will be left out of future ideas. You can clear that under What Chef can use.` : `${option.title} is hidden for this visit. Turn on “Remember what I cook” to keep that.`);
  }
  const changeKitchen = (value: boolean) => { setUseKitchen(value); AsyncStorage.setItem('cuisine.chefUseKitchen', value ? 'on' : 'off').catch(() => undefined); };
  const changeCountry = (value: string) => { const next = value.slice(0, 60); setCountry(next); AsyncStorage.setItem('cuisine.chefCountry', next).catch(() => undefined); };

  function rememberTurn(turn: Record<string, unknown>) {
    chefMemoryTurn.current = turn;
  }

  function reply(history: Line[], content: string, turn: Record<string, unknown>, extras: { picks?: Recipe[]; proposal?: CookProposal | null; actions?: { label: string; ask: string }[]; plan?: ReturnType<typeof improviseCookingPlan> | null } = {}) {
    rememberTurn(turn);
    setDecideActions(extras.actions || []);
    setProposal(extras.proposal === undefined ? null : extras.proposal);
    setFallback(extras.picks || []);
    if (extras.plan !== undefined) {
      setActivePlan(extras.plan);
      planRef.current = extras.plan;
    }
    setLines([...history, { role: 'assistant', content, chefTurn: turn }]);
    speakReply(content);
  }

  async function addMissingFromReview(review: ReturnType<typeof describePantryAgainstPlan>['review'], planTitle: string) {
    if (!review) return 'Nothing to add yet.';
    if (review.missing?.length) {
      try {
        return await addPantryGroceries(planRef.current?.recipeId || planRef.current?.id || 'session-plan', review, planTitle);
      } catch {
        /* fall through to manual merge */
      }
    }
    const items = missingGroceryItems(review).map((item) => ({
      id: `chef-gap:${planRef.current?.id || 'plan'}:${item.name}`,
      name: item.name,
      amount: item.amount ? Number(item.amount) || item.amount : '',
      unit: item.unit || '',
      recipeRefs: [{ id: planRef.current?.id || 'session-plan', title: planTitle }],
    }));
    if (!items.length) return 'No missing amounts to add. Unverified quantities stay for you to check.';
    const result = mergeGroceries(await kitchen.shop(), items as never, { ensure: true });
    if (result.added.length || result.increased.length || result.referencesChanged) await kitchen.saveShop(result.items);
    return `${result.added.length ? `I added ${result.added.join(', ')} to your grocery list.` : ''}${result.increased.length ? ` Increased ${result.increased.join(', ')}.` : ''}${!result.added.length && !result.increased.length ? 'Those items were already on your list.' : ''}`.trim();
  }

  function shortlistFromConstraints(constraints: { meal?: string; countryName?: string; country?: string; minutes?: number | null; mood?: string; excluded?: string[] }, queryHint = '') {
    const meal = constraints.meal || mealForHour();
    const query = [constraints.mood === 'quick' || constraints.minutes ? 'quick' : '', constraints.countryName || '', queryHint, meal].filter(Boolean).join(' ').trim() || `Find me ${meal}`;
    let meals = mealsForRequest(writtenRecipes, query, meal);
    let picks = (meals.recipes || []).filter((recipe: Recipe) => recipe.source !== 'historical' && (recipe.steps || []).length > 0);
    if (constraints.minutes) {
      const timed = picks.filter((recipe) => !recipe.minutes || recipe.minutes <= Number(constraints.minutes));
      picks = timed.length ? timed : picks.filter((recipe) => !recipe.minutes || recipe.minutes <= Number(constraints.minutes) + 15);
    }
    if (constraints.countryName) {
      const place = String(constraints.countryName).toLowerCase();
      const local = picks.filter((recipe) => [recipe.cuisine, ...(((recipe as Recipe & { regions?: string[] }).regions) || []), ...(((recipe as Recipe & { traditions?: string[] }).traditions) || [])].some((bit) => String(bit || '').toLowerCase().includes(place)));
      if (local.length) picks = local;
    }
    for (const food of constraints.excluded || []) {
      const key = String(food).toLowerCase();
      picks = picks.filter((recipe) => !(recipe.ingredients || []).some((item) => String(item?.name || item || '').toLowerCase().includes(key)));
    }
    if (!picks.length) {
      meals = mealsForRequest(writtenRecipes, constraints.minutes || constraints.mood === 'quick' ? `quick ${meal}` : meal, meal);
      picks = (meals.recipes || []).filter((recipe: Recipe) => recipe.source !== 'historical' && (recipe.steps || []).length > 0);
      if (constraints.minutes) picks = picks.filter((recipe) => !recipe.minutes || recipe.minutes <= Math.max(45, Number(constraints.minutes) + 20));
    }
    picks = picks.slice(0, 3);
    const top = picks[0];
    const why = picks.map((recipe, index) => {
      const bits = [recipe.cuisine, recipe.minutes ? formatMinutes(recipe.minutes) : ''].filter(Boolean).join(', ');
      return `${index + 1}. ${recipe.title}${bits ? ` (${bits})` : ''}`;
    }).join('\n');
    const pickLine = top
      ? `I’d go with ${top.title}${top.cuisine ? ` if you want ${top.cuisine}` : ''}${top.minutes ? ` in about ${formatMinutes(top.minutes)}` : ''}. Want me to open that one, check your pantry, or tweak the list?`
      : 'I don’t have a tight match in the catalog for those limits yet — name an ingredient you have, or say Surprise me again and I’ll loosen up.';
    const line = picks.length
      ? `Here are ${picks.length} ideas:\n${why}\n\n${pickLine}`
      : pickLine;
    return { picks, line, meal };
  }

  async function send(spoken?: string, retry = false) {
    if (sending.current) return;
    const content = (spoken ?? text).trim();
    if (!content) return;
    sending.current = true;
    const history: Line[] = retry ? lines : [...lines, { role: 'user', content }];
    setLines(history);
    if (!spoken) setText('');
    setBusy(true);
    setError('');
    setFallback([]);
    setDecideActions([]);
    try {
      const previous = (chefMemoryTurn.current || [...history].reverse().find((line) => line.chefTurn)?.chefTurn || null) as Parameters<typeof interpretChefChatTurn>[1] extends { previous?: infer P } ? P : null;
      const turn = interpretChefChatTurn(content, { previous });
      const plan = planRef.current;

      if (turn.kind === 'pause') {
        stopEnglishVoice();
        reply(history, chefLine('pause', { asked: content }), turn, {
          plan: plan || undefined,
          actions: [
            { label: 'Continue', ask: `${CHEF_NAME}, continue` },
            ...(plan ? [{ label: 'Next step', ask: 'Next step' }] : []),
          ],
        });
        return;
      }
      if (turn.kind === 'continue') {
        if (plan) {
          reply(history, `${chefLine('continue', { asked: content })} ${currentStepLine(plan)}`, turn, {
            plan,
            actions: [
              { label: 'Next step', ask: 'Next step' },
              { label: 'Repeat that', ask: 'Repeat that' },
            ],
          });
          return;
        }
        reply(history, chefLine('continue', { asked: content }), turn, {
          actions: [
            { label: 'What should I cook?', ask: 'What should I cook?' },
            { label: 'Use my pantry', ask: 'Use my pantry' },
          ],
        });
        return;
      }

      // Session actions on an accepted plan (pantry, groceries, guide, save, retailer).
      if (plan) {
        const servings = parseServingsAsk(content);
        if (servings) {
          const scaled = scalePlanServings(plan, servings);
          planRef.current = scaled;
          setActivePlan(scaled);
          if (wantsPantryCheck(content)) {
            const inventory = useKitchen ? await kitchen.pantry() : [];
            const { line, review } = describePantryAgainstPlan(scaled, inventory);
            (scaled as { lastReview?: unknown }).lastReview = review;
            reply(history, `Got it — ${scaled.title} for ${servings}. ${inventory.length ? line : 'Your saved pantry is empty, so I can’t compare amounts yet. Name what you have, or add groceries to My Kitchen.'}`, turn, {
              plan: scaled,
              actions: [
                { label: 'Add missing + show stores', ask: 'Add the missing ingredients and show me where to buy them' },
                { label: 'Walk me through it', ask: 'Walk me through it' },
              ],
            });
            return;
          }
          reply(history, `Got it — ${scaled.title} for ${servings}. ${recommendLine(scaled).replace(/^I’d make[^.]+.\s*/, '')} Check pantry, or walk through it?`, turn, {
            plan: scaled,
            actions: [
              { label: 'Check my pantry', ask: 'Check my pantry' },
              { label: 'Walk me through it', ask: 'Walk me through it' },
              { label: 'Add missing to list', ask: 'Add the missing ingredients to my list' },
            ],
          });
          return;
        }
        const sub = parseThighsSub(content);
        if (sub) {
          const next = applyPlanSubstitution(plan, sub);
          reply(history, `Yes — using ${sub.to}. I updated the plan. ${currentStepLine(next)}`, turn, {
            plan: next,
            actions: [
              { label: 'Continue', ask: 'Walk me through it' },
              { label: 'Check my pantry', ask: 'Check my pantry' },
            ],
          });
          return;
        }
        if (wantsPantryCheck(content)) {
          const inventory = useKitchen ? await kitchen.pantry() : [];
          const { line, review } = describePantryAgainstPlan(plan, inventory);
          reply(history, inventory.length ? line : 'Your saved pantry is empty. Tell me two or three things you have on hand, or add groceries to My Kitchen.', turn, {
            plan,
            actions: [
              { label: 'Add missing to list', ask: 'Add the missing ingredients to my list' },
              { label: 'Walk me through it', ask: 'Walk me through it' },
              { label: 'Show Publix', ask: 'Where can I buy the missing items? Try Publix.' },
            ],
          });
          (plan as { lastReview?: unknown }).lastReview = review;
          return;
        }
        if (wantsGroceryAdd(content) || /\bshow me where to buy\b/i.test(content)) {
          const inventory = useKitchen ? await kitchen.pantry() : [];
          const { review } = describePantryAgainstPlan(plan, inventory);
          (plan as { lastReview?: unknown }).lastReview = review;
          const note = await addMissingFromReview(review, plan.title);
          const store = detectRetailer(content) || (/where to buy|show me where/i.test(content) ? 'Publix' : '');
          const zip = extractZip(content) || shopZip;
          if (zip) setShopZip(zip);
          const missing = missingGroceryItems(review);
          const query = missing.slice(0, 3).map((item) => item.name).join(' ') || plan.ingredients?.[0]?.name || plan.title;
          const shopActions = [
            { label: 'Open groceries', ask: 'Open groceries' },
            { label: 'Publix list', ask: 'Try Publix' },
            { label: 'Kroger', ask: 'Try Kroger' },
            { label: 'Walmart', ask: 'Try Walmart' },
            { label: 'Resume prep', ask: 'Walk me through it' },
          ];
          if (/open groceries/i.test(content)) {
            router.push('/cookbook/shopping' as never);
            reply(history, `${note} Opening your grocery list.`, turn, { plan, actions: shopActions });
            return;
          }
          if (store) {
            const url = retailerSearchUrl(store, query, zip);
            reply(history, `${note} Here’s ${store} for “${query}”${zip ? ` near ${zip}` : ''}. Review matches there — checkout stays on their site. Resume prep brings you back to ${plan.title} for ${plan.servings}.`, turn, {
              plan,
              actions: [{ label: `Open ${store}`, ask: `OPEN_URL:${url}` }, ...shopActions],
            });
            Linking.openURL(url).catch(() => undefined);
            return;
          }
          reply(history, `${note} Pick a store to see where to buy them.`, turn, { plan, actions: shopActions });
          return;
        }
        const store = detectRetailer(content);
        if (store || /\bwhere can i (?:get|buy|find)\b/i.test(content)) {
          const zip = extractZip(content) || shopZip;
          if (zip) setShopZip(zip);
          const missing = ((plan as { lastReview?: { lines?: { state: string; name: string }[] } }).lastReview?.lines || [])
            .filter((line) => line.state === 'missing')
            .map((line) => line.name);
          const query = missing.slice(0, 3).join(' ') || plan.ingredients?.[0]?.name || plan.title;
          const chosen = store || 'Publix';
          const url = retailerSearchUrl(chosen, query, zip);
          reply(history, `${chosen}: opening a search for “${query}”${zip ? ` near ${zip}` : '. Share a ZIP if you want a closer store'}. This is a retailer handoff — review matches there. Checkout stays on their site.`, turn, {
            plan,
            actions: [
              { label: `Open ${chosen}`, ask: `OPEN_URL:${url}` },
              { label: 'Resume prep', ask: 'Walk me through it' },
            ],
          });
          if (!content.startsWith('OPEN_URL:')) Linking.openURL(url).catch(() => undefined);
          return;
        }
        if (content.startsWith('OPEN_URL:')) {
          const url = content.slice('OPEN_URL:'.length);
          Linking.openURL(url).catch(() => undefined);
          reply(history, 'Opened the retailer link. Come back here and say Resume prep when you’re ready.', turn, { plan });
          return;
        }
        if (wantsGuide(content) || /\b(?:next step|repeat that|continue)\b/i.test(content)) {
          let nextPlan = plan;
          if (/\bnext step\b/i.test(content)) nextPlan = advancePlanStep(plan, 'next');
          if (/\b(?:go back|previous step)\b/i.test(content)) nextPlan = advancePlanStep(plan, 'back');
          const line = currentStepLine(nextPlan);
          reply(history, line, turn, {
            plan: nextPlan,
            actions: [
              { label: 'Next step', ask: 'Next step' },
              { label: 'Repeat that', ask: 'Repeat that' },
              { label: 'Save this version', ask: 'Save this version' },
            ],
          });
          if (nextPlan.recipeId) {
            /* catalog recipes can also open Cook Mode */
          }
          return;
        }
        if (/\brepeat that\b/i.test(content)) {
          reply(history, currentStepLine(plan), turn, { plan });
          return;
        }
        if (wantsSavePlan(content)) {
          try {
            await AsyncStorage.setItem('cuisine.chef.sessionPlan', JSON.stringify(plan));
            reply(history, `Saved “${plan.title}” for ${plan.servings} on this device. Say Continue where I left off anytime this session.`, turn, {
              plan,
              actions: [{ label: 'Continue where I left off', ask: 'Continue where I left off' }],
            });
          } catch {
            reply(history, 'I could not save that version just now. The plan is still in this chat — try Save again.', turn, { plan });
          }
          return;
        }
        if (/\bcontinue where i left off\b/i.test(content)) {
          reply(history, `Resuming ${plan.title}. ${currentStepLine(plan)}`, turn, { plan });
          return;
        }
      }

      // “I have chicken and cooked rice, no oven” → conversational plan (catalog optional).
      const namedFoods = parseHaveFoods(content);
      if (namedFoods.length || (turn.kind === 'decide' && turn.mode === 'surprise' && (turn.constraints as { required?: string[] })?.required?.length)) {
        const foods = namedFoods.length ? namedFoods : ((turn.constraints as { required?: string[] })?.required || []);
        const constraints = {
          ...(turn.constraints || {}),
          noOven: /\bno oven\b|without (?:an |the )?oven\b/i.test(content) || ((turn.constraints as { gearMissing?: string[] })?.gearMissing || []).includes('oven'),
          minutes: (turn.constraints as { minutes?: number })?.minutes || (/\bquick/i.test(content) ? 30 : null),
        };
        const catalogOff = true; // dinner agent must work without depending on catalog hits
        const planNext = improviseCookingPlan({
          foods,
          constraints,
          catalogRecipes: catalogOff ? [] : writtenRecipes,
        });
        reply(history, recommendLine(planNext), turn, {
          plan: planNext,
          actions: [
            { label: 'Check my pantry', ask: 'Check my pantry' },
            { label: 'Make it for four', ask: 'Make it for four' },
            { label: 'Walk me through it', ask: 'Walk me through it' },
            { label: 'Something quicker', ask: 'Something quicker' },
          ],
        });
        return;
      }

      if (turn.kind === 'chat') {
        reply(history, chefLine('hello', { asked: content }), turn, {
          actions: [
            { label: 'What should I cook?', ask: 'What should I cook?' },
            { label: 'Use my pantry', ask: 'Use my pantry' },
          ],
        });
        return;
      }

      if (turn.kind === 'decide' && (turn.mode === 'ideas' || turn.mode === 'ask')) {
        reply(history, mealIdeasLine(), {
          ...turn,
          mode: 'ideas',
          ideas: (turn as { ideas?: string[] }).ideas || ['Egg Fried Rice', 'Red Lentil Soup', 'Black Bean Quesadillas'],
          pick: (turn as { pick?: string }).pick || 'Egg Fried Rice',
        }, {
          actions: [
            { label: 'Egg fried rice', ask: 'How do I make egg fried rice?' },
            { label: 'Red lentil soup', ask: 'How do I make red lentil soup?' },
            { label: 'Black bean quesadillas', ask: 'How do I make black bean quesadillas?' },
          ],
        });
        return;
      }

      if (turn.kind === 'decide' && turn.mode === 'ask_cuisine') {
        reply(history, decideAskCuisineLine(), turn, {
          actions: [
            { label: 'Cameroonian', ask: 'Something Cameroonian' },
            { label: 'Italian', ask: 'Something Italian' },
            { label: 'Surprise me', ask: 'Surprise me' },
          ],
        });
        return;
      }

      if (turn.kind === 'decide' && turn.mode === 'ask_meal') {
        reply(history, decideAskMealLine(), turn, {
          actions: [
            { label: 'Breakfast', ask: 'Breakfast' },
            { label: 'Lunch', ask: 'Lunch' },
            { label: 'Dinner', ask: 'Dinner' },
            { label: 'Surprise me', ask: 'Surprise me' },
          ],
        });
        return;
      }

      if (turn.kind === 'pantry') {
        if (planRef.current) {
          const inventory = useKitchen ? await kitchen.pantry() : [];
          const { line } = describePantryAgainstPlan(planRef.current, inventory);
          reply(history, inventory.length ? line : 'Your pantry is empty. Name two or three foods you have, and I’ll plan around them.', turn, {
            plan: planRef.current,
            actions: [
              { label: 'Add missing to list', ask: 'Add the missing ingredients to my list' },
              { label: 'Walk me through it', ask: 'Walk me through it' },
            ],
          });
          return;
        }
        const inventory = useKitchen ? await kitchen.pantry() : [];
        if (!inventory.length) {
          reply(history, 'Your saved pantry is empty. Tell me what you have — like “I have chicken, cooked rice, and no oven” — and I’ll pick a plan in chat.', turn, {
            actions: [{ label: 'Surprise me', ask: 'Surprise me' }],
          });
          return;
        }
        reply(history, `I see ${inventory.slice(0, 6).map((item) => item.name).join(', ')} in your pantry. Say what you’re in the mood for, or “You pick” and I’ll plan from those foods.`, turn, {
          actions: [
            { label: 'You pick', ask: `You pick. I have ${inventory.slice(0, 4).map((item) => item.name).join(', ')}` },
            { label: 'Open full pantry match', ask: 'OPEN_PANTRY_UI' },
          ],
        });
        return;
      }
      if (content === 'OPEN_PANTRY_UI') {
        router.push('/home/ingredients-discovery?pantry=1' as never);
        reply(history, 'Opening the full pantry matcher. Your chat meal stays here when you come back.', turn);
        return;
      }

      if (turn.kind === 'draft') {
        const dish = String(turn.dish || 'this dish');
        reply(history, `I can draft an AI-assisted ${dish} recipe — labeled, not kitchen-tested. Opening the draft flow now.`, turn);
        router.push(`/cookbook/ai-recipe?q=${encodeURIComponent(dish)}` as never);
        return;
      }

      if (turn.kind === 'decide' && turn.mode === 'surprise') {
        const constraints = {
          ...(turn.constraints || {}),
          noOven: ((turn.constraints as { gearMissing?: string[] })?.gearMissing || []).includes('oven'),
        } as { meal?: string; countryName?: string; minutes?: number | null; mood?: string; excluded?: string[]; noOven?: boolean; gearMissing?: string[]; required?: string[] };
        const foods = constraints.required || planRef.current?.foods || [];
        const planNext = improviseCookingPlan({ foods, constraints, catalogRecipes: [] });
        reply(history, recommendLine(planNext), turn, {
          plan: planNext,
          actions: [
            { label: 'Check my pantry', ask: 'Check my pantry' },
            { label: 'Walk me through it', ask: 'Walk me through it' },
            { label: 'Something quicker', ask: 'Something quicker' },
          ],
        });
        return;
      }

      if (turn.kind === 'narrow') {
        const constraints = {
          ...(turn.constraints || previous?.constraints || {}),
          minutes: (turn.constraints as { minutes?: number })?.minutes || 25,
          mood: 'quick',
          noOven: planRef.current?.noOven || ((turn.constraints as { gearMissing?: string[] })?.gearMissing || []).includes('oven'),
        };
        const planNext = improviseCookingPlan({
          foods: planRef.current?.foods || parseHaveFoods(content),
          constraints,
          catalogRecipes: [],
        });
        reply(history, `Keeping your earlier limits. ${recommendLine(planNext)}`, turn, {
          plan: planNext,
          actions: [
            { label: 'Check my pantry', ask: 'Check my pantry' },
            { label: 'Walk me through it', ask: 'Walk me through it' },
          ],
        });
        return;
      }

      if (turn.kind === 'recommend_category') {
        const label = String(turn.categoryLabel || turn.category || 'dish');
        const cooking = turn.cooking as { mood?: string; meal?: string; category?: string } | undefined;
        const query = [cooking?.mood, turn.category || label].filter(Boolean).join(' ').trim() || label;
        const meals = mealsForRequest(writtenRecipes, query, cooking?.meal || '');
        const picks = (meals.recipes || []).filter((recipe: Recipe) => recipe.source !== 'historical' && (recipe.steps || []).length > 0).slice(0, 3);
        reply(history, recommendationCopy({
          categoryLabel: label,
          meal: cooking?.meal || '',
          mood: cooking?.mood || '',
          total: Number(meals.total) || picks.length,
          shown: picks.length,
        }), turn, { picks });
        return;
      }

      if (turn.kind === 'recipe') {
        const dish = String(turn.dish || content);
        const found = await searchPublishedCatalog({ q: dish } as never, 0).catch(() => ({ recipes: [] as Recipe[] }));
        const picks = (found.recipes || []).filter((recipe: Recipe) => recipe.source !== 'historical' && (recipe.steps || []).length > 0).slice(0, 3);
        if (picks.length) {
          const top = picks[0];
          const stepTexts = (top.steps || []).map((step) => (typeof step === 'string' ? step : (step as { text?: string })?.text || '')).filter(Boolean);
          const overview = stepTexts.slice(0, 2).map((step, index) => `${index + 1}. ${step}`).join(' ');
          const planNext = improviseCookingPlan({
            foods: [],
            constraints: { meal: (top.meals || [])[0] || mealForHour(), countryName: top.cuisine || '' },
            catalogRecipes: [top],
          });
          reply(history, `For ${dish}, here’s the idea in conversation — ${top.title}${top.cuisine ? ` (${top.cuisine})` : ''}. ${overview || top.description || 'Open it when you want every amount.'} Want me to walk you through it step by step, or open the full recipe?`, turn, {
            picks,
            plan: planNext,
            actions: [
              { label: 'Walk me through it', ask: 'Walk me through it' },
              { label: 'Open full recipe', ask: `OPEN_RECIPE:${top.id}` },
              { label: 'Check my pantry', ask: 'Check my pantry' },
            ],
          });
          return;
        }
        // No catalog hit — still teach from a conversation plan when possible.
        const improvised = improviseCookingPlan({
          foods: [dish],
          constraints: { meal: mealForHour() },
          catalogRecipes: [],
        });
        reply(history, `I don’t have a kitchen-tested ${dish} card ready, but I can walk you through a home version in chat. ${recommendLine(improvised)}`, turn, {
          plan: improvised,
          actions: [
            { label: 'Walk me through it', ask: 'Walk me through it' },
            { label: `Draft ${dish}`, ask: `Can you write a ${dish} recipe?` },
          ],
        });
        return;
      }
      if (content.startsWith('OPEN_RECIPE:')) {
        const id = content.slice('OPEN_RECIPE:'.length);
        router.push(`/home/recipe/${id}` as never);
        reply(history, 'Opening the full recipe. Say walk me through it anytime and we’ll cook from the plan in this chat.', turn, { plan: planRef.current });
        return;
      }

      if (turn.kind === 'refuse' || turn.kind === 'contradiction' || turn.kind === 'clarify') {
        reply(history, String(turn.reason || 'Tell me a dish, a cuisine, or what you have on hand.'), turn);
        return;
      }

      const notes = await kitchen.notes();
      const messages = [
        ...(notes ? [{ role: 'user', content: `Cook-provided context: ${notes}`.slice(0, 2000) }] : []),
        ...history.slice(-8),
      ];
      const pantry = useKitchen && context !== 'discover' ? await kitchen.pantry() : [];
      const life = await kitchen.life().catch(() => null);
      const memory = await chefMemory.signals();
      const dismissed = [...(memory?.dismissed || []), ...hidden];
      const signals = memory || dismissed.length ? { cooked: memory?.cooked || [], saved: memory?.saved || [], dismissed } : undefined;
      const planned = await requestJson<{ kind: string; proposal?: CookProposal }>(`${getApiUrl()}/api/agent/cook`, { method: 'POST', body: JSON.stringify({ message: content, recipeId: params.recipe || '', country: country.trim(), life, signals, pantry: pantry.map((item: PantryItem) => ({ name: item.name, amount: item.amount, unit: item.unit, uncertain: item.uncertain, updatedAt: item.updatedAt, purchased: item.purchased })) }) }, 'Could not plan that.', 12000).catch(() => ({ kind: 'chat', proposal: undefined }));
      if (planned.kind === 'plan' && planned.proposal && (planned.proposal.options || []).length) {
        reply(history, 'Here is what published recipes and your pantry can support. Nothing is added until you choose it.', turn, { proposal: planned.proposal });
        return;
      }
      setProposal(null);
      const result = await chefApi.assistant(messages);
      reply(history, result.reply, turn);
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : '';
      const needsAccount = /sign in/i.test(message);
      const heard = interpretCookingRequest(content);
      const askedMeal = parseSearchIntent({ q: content }).meal || (heard.intent === 'suggest' ? (heard.meal || mealForHour()) : '');
      setError(needsAccount
        ? askedMeal
          ? `A conversation with ${CHEF_NAME} needs an account. Sign in to continue this question. These published ${askedMeal} recipes are open without an account.`
          : `A conversation with ${CHEF_NAME} needs an account. Sign in to continue this question. The question stays on this screen.`
        : 'Cuisine could not answer right now. Your question is saved above. Retry, or open a published recipe below.');
      if (askedMeal) {
        const meals = mealsForRequest(writtenRecipes, askedMeal === parseSearchIntent({ q: content }).meal ? content : `Find me ${askedMeal}`, askedMeal);
        setFallback((meals.recipes || []).filter((recipe: Recipe) => recipe.source !== 'historical' && (recipe.steps || []).length > 0).slice(0, 3));
      } else if (!needsAccount) {
        searchPublishedCatalog({ q: content } as never, 0).then((found) => setFallback((found.recipes || []).filter((recipe: Recipe) => recipe.source !== 'historical' && (recipe.steps || []).length > 0).slice(0, 3))).catch(() => setFallback([]));
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  function speak() {
    if (Platform.OS !== 'web') {
      setError('Voice typing is available in the browser.');
      return;
    }
    const recognition = window as unknown as { SpeechRecognition?: new () => Heard; webkitSpeechRecognition?: new () => Heard };
    const Ctor = recognition.SpeechRecognition || recognition.webkitSpeechRecognition;
    if (!Ctor) {
      setError('This browser cannot hear you. Type the question instead.');
      return;
    }
    const heard = new Ctor();
    heard.lang = 'en-US';
    heard.onresult = (event) => {
      const said = event.results[0]?.[0]?.transcript || '';
      setHearing(false);
      if (said) send(said);
    };
    heard.onerror = () => {
      setHearing(false);
      setError('The microphone did not catch that. Type the question instead.');
    };
    setHearing(true);
    setError('');
    heard.start();
  }

  useEffect(() => {
    const question = typeof params.q === 'string' ? params.q : '';
    if (!question || asked.current) return;
    asked.current = true;
    setText(question);
    void send(question);
  }, [params.q]);

  async function addMissing(option: CookOption) {
    setNotice('');
    try {
      const { recipe } = await chefApi.recipe(option.id);
      const review = pantryReadiness(recipe, await kitchen.pantry(), { servings: recipe.servings, assumeStaples: false });
      setNotice(await addPantryGroceries(recipe.id, review));
      recordEvent('grocery.updated', 'recipe', recipe.id);
    } catch {
      setNotice('The missing items could not be added.');
    }
  }

  const suggestions = [
    { label: 'What should I cook?', ask: 'What should I cook?' },
    { label: 'Find me dinner', ask: 'Find me dinner' },
    { label: 'What can I make?', ask: 'What can I make with what I have?' },
  ];
  const quiet = lines.length > 0;
  return (
    <Page title={title} subtitle={subtitle} bare>
      <View style={{ alignItems: 'center', gap: 14, paddingTop: quiet ? 4 : 20 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={hearing ? 'Listening' : 'Start microphone'} accessibilityState={{ busy: hearing }} onPress={speak} style={{ width: quiet ? 72 : 132, height: quiet ? 72 : 132, borderRadius: 999, backgroundColor: colors.forest, alignItems: 'center', justifyContent: 'center', borderWidth: 6, borderColor: hearing ? colors.terracotta : colors.accentSoft }}>
          <View style={{ width: quiet ? 28 : 36, height: quiet ? 28 : 36, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="mic" size={quiet ? 26 : 34} color={colors.onAccent} />
          </View>
        </Pressable>
        <Waveform active={hearing} color={colors.forest} />
        <Text accessibilityLiveRegion="polite" style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 15 }}>{hearing ? 'Listening…' : busy ? 'Thinking…' : 'Tap the microphone, or type below.'}</Text>
      </View>
      <View style={{ alignItems: 'center', gap: 8, paddingTop: 0, paddingHorizontal: 12, backgroundColor: colors.surface, borderRadius: 22 }}>
        <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: quiet ? 22 : 32, lineHeight: quiet ? 28 : 38, textAlign: 'center' }}>{quiet ? `Chat with ${CHEF_NAME}` : `Hey — I’m ${CHEF_NAME}. What are we cooking?`}</Text>
        {quiet ? null : <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 16, lineHeight: 22, textAlign: 'center', maxWidth: 420 }}>{voice ? 'Tap the microphone and allow it, or type instead.' : 'Ask for a dish, what’s in the fridge, or just say hi — Chloe answers like a kitchen partner.'}</Text>}
      </View>
      {quiet ? null : <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
        {suggestions.map((item) => <Pressable key={item.label} accessibilityRole="button" accessibilityLabel={item.label} onPress={() => send(item.ask)} style={{ minHeight: 44, borderRadius: 22, paddingHorizontal: 16, justifyContent: 'center', backgroundColor: colors.accentSoft, borderWidth: 0 }}><Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 15 }}>{item.label}</Text></Pressable>)}
      </View>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <Pressable
          accessibilityRole="switch"
          accessibilityLabel={aloud ? 'Sound on' : 'Sound off'}
          accessibilityState={{ checked: aloud }}
          onPress={() => {
            const next = !aloud;
            setAloud(next);
            aloudRef.current = next;
            if (!next) stopEnglishVoice();
            else if (lines.length) {
              const last = [...lines].reverse().find((line) => line.role === 'assistant');
              if (last) speakReply(last.content);
            }
          }}
          style={{ minHeight: 44, borderRadius: 22, paddingHorizontal: 16, justifyContent: 'center', backgroundColor: aloud ? colors.accentFill : colors.surfaceSoft }}
        >
          <Text style={{ color: aloud ? colors.onAccent : colors.text, fontFamily: 'Figtree_700Bold', fontSize: 14 }}>{aloud ? 'Sound on' : 'Sound off'}</Text>
        </Pressable>
        {activePlan ? <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 13 }}>Plan: {activePlan.title}</Text> : null}
      </View>
      {decideActions.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {decideActions.map((item) => <Pressable key={item.label} accessibilityRole="button" accessibilityLabel={item.label} onPress={() => {
          if (item.ask.startsWith('OPEN_URL:')) {
            Linking.openURL(item.ask.slice(9)).catch(() => undefined);
            return;
          }
          void send(item.ask);
        }} style={{ minHeight: 44, borderRadius: 22, paddingHorizontal: 16, justifyContent: 'center', backgroundColor: colors.accentSoft }}><Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 15 }}>{item.label}</Text></Pressable>)}
      </View> : null}
      <View accessibilityRole="radiogroup" accessibilityLabel="Where you are asking from" style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
        {([['discover', 'Discover'], ['kitchen', 'My Kitchen'], ['cooking', 'Cooking']] as const).map(([id, label]) => <Pressable key={id} accessibilityRole="radio" aria-checked={context === id} accessibilityState={{ checked: context === id }} accessibilityLabel={`${label}${context === id ? ', selected' : ''}`} onPress={() => { if (id === 'cooking' && cooking && !params.recipe) { router.push(`/cook/${cooking.recipeId}?handsfree=1` as never); return; } setPlace(id); if (id === 'kitchen' && !useKitchen) changeKitchen(true); }} style={{ minHeight: 44, borderRadius: 22, paddingHorizontal: 16, justifyContent: 'center', borderWidth: 1, borderColor: context === id ? colors.accentFill : colors.line, backgroundColor: context === id ? colors.accentSoft : colors.surface }}><Text style={{ color: context === id ? colors.accent : colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 14 }}>{id === 'cooking' && cooking && !params.recipe ? `Cooking: resume ${cooking.title}` : label}</Text></Pressable>)}
      </View>
      <Text style={{ color: colors.textMuted, textAlign: 'center', lineHeight: 20 }}>{context === 'discover' ? 'Ideas from published recipes. Your pantry is not read.' : context === 'kitchen' ? (useKitchen ? 'Uses your saved pantry to say what you have and what is missing. Old items are flagged.' : 'My Kitchen is off, so only what you say is used.') : params.recipe ? 'Asking about the recipe you opened. Start hands-free cooking from any dish below.' : `Open a recipe and choose Cook Hands-Free with ${CHEF_NAME}. Nothing listens until you start it.`}</Text>
      <View style={{ gap: 10 }}>
        {lines.map((line, index) => (
          <View key={`${line.role}-${index}`} style={{ alignSelf: line.role === 'user' ? 'flex-end' : 'stretch', maxWidth: line.role === 'user' ? '85%' : '100%', backgroundColor: line.role === 'user' ? colors.accentSoft : colors.wash, borderRadius: 22, padding: line.role === 'user' ? 14 : 18, gap: 8 }}>
            {line.role === 'user' ? null : <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.lime }} /><Text style={{ color: colors.washMuted, fontFamily: 'Figtree_600SemiBold', fontSize: 12, letterSpacing: 1 }}>{CHEF_NAME.toUpperCase()}</Text></View>}
            <Text style={{ color: line.role === 'user' ? colors.text : colors.washInk, fontFamily: 'Figtree_400Regular', fontSize: 16, lineHeight: 23 }}>{line.content}</Text>
          </View>
        ))}
      </View>
      {proposal ? <View style={{ gap: 12 }}>
        <Text style={{ color: colors.textMuted, lineHeight: 20 }}>{[proposal.understood.place, proposal.understood.region, proposal.understood.meal, proposal.understood.minutes ? formatMinutes(proposal.understood.minutes) : '', ...(proposal.understood.gearMissing || []).map((gear) => `no ${gear}`), ...(proposal.understood.diets || []), proposal.understood.ingredients.join(', ')].filter(Boolean).join(' · ') || 'Checked this recipe'}</Text>
        {proposal.notes.map((note) => <Text key={note} style={{ color: colors.textMuted, lineHeight: 20 }}>{note}</Text>)}
        {proposal.understood.signals ? <Text style={{ color: colors.textMuted, lineHeight: 20 }}>{CHEF_NAME} weighed what you chose to share: {proposal.understood.signals.cooked} cooked, {proposal.understood.signals.saved} saved, {proposal.understood.signals.dismissed} marked not for me. They only change the order.</Text> : null}
        {proposal.understood.store ? <View style={{ gap: 6 }}>
          <Pressable accessibilityRole="button" onPress={() => router.push('/cookbook/shopping' as never)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>Open the grocery list</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => router.push('/profile/pantry' as never)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>Scan a receipt or groceries, then review before saving</Text></Pressable>
        </View> : null}
        {proposal.options.filter((option) => !hidden.includes(option.id)).map((option) => <View key={option.id} style={{ gap: 6, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 22 }}>{option.title}</Text>
          <Text style={{ color: colors.textMuted }}>{[option.cuisine, option.minutes ? formatMinutes(option.minutes) : '', option.author ? `By ${option.author}` : ''].filter(Boolean).join(' · ')}</Text>
          <Text style={{ color: colors.text }}>{option.label}</Text>
          {option.why?.length ? <Text style={{ color: colors.textMuted, lineHeight: 20 }}>Why this dish: {option.why.join('; ')}.</Text> : null}
          {[...option.missing.map((line) => line.text), ...option.unknown].map((line) => <Text key={line} style={{ color: colors.textMuted, lineHeight: 20 }}>{line}</Text>)}
          <Pressable accessibilityRole="button" accessibilityLabel={`Cook ${option.title} hands-free with ${CHEF_NAME}`} onPress={() => router.push(`/cook/${option.id}?handsfree=1`)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>Cook hands-free with {CHEF_NAME}</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => router.push(`/home/recipe/${option.id}`)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>Open recipe</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => addMissing(option)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>Add missing to grocery list</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`Not for me: ${option.title}`} onPress={() => { void notForMe(option); }} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.textMuted, fontFamily: 'Figtree_600SemiBold' }}>Not for me</Text></Pressable>
          <Text style={{ color: colors.textMuted, lineHeight: 20 }}>Open the recipe to put it on a day. That step is not done from here.</Text>
        </View>)}
        {proposal.longer.length ? <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>Longer than the time you asked for</Text> : null}
        {proposal.longer.map((option) => <Pressable key={option.id} accessibilityRole="button" onPress={() => router.push(`/home/recipe/${option.id}`)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.text }}>{option.title}{option.minutes ? ` · ${formatMinutes(option.minutes)}` : ''}</Text></Pressable>)}
      </View> : null}
      {notice ? <Text style={{ color: colors.success }}>{notice}</Text> : null}
      <View style={{ gap: 8 }}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: prefsOpen }} onPress={() => setPrefsOpen((open) => !open)} style={{ minHeight: 44, justifyContent: 'center' }}>
          <Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold', fontSize: 15 }}>{prefsOpen ? `Hide what ${CHEF_NAME} can use` : `What ${CHEF_NAME} can use: ${useKitchen ? 'My Kitchen' : 'only what you say'}${country.trim() ? `, ${country.trim()}` : ''}`}</Text>
        </Pressable>
        {prefsOpen ? <View style={{ gap: 10, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }}>
          <Pressable accessibilityRole="switch" aria-checked={useKitchen} accessibilityState={{ checked: useKitchen }} accessibilityLabel="Use My Kitchen" onPress={() => changeKitchen(!useKitchen)} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ width: 44, height: 26, borderRadius: 13, backgroundColor: useKitchen ? colors.accentFill : colors.line, justifyContent: 'center', paddingHorizontal: 3 }}><View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: colors.surface, alignSelf: useKitchen ? 'flex-end' : 'flex-start' }} /></View>
            <Text style={{ flex: 1, color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>Use My Kitchen</Text>
          </Pressable>
          <Text style={{ color: colors.textMuted, lineHeight: 20 }}>{useKitchen ? `Your saved pantry is sent with each question so ${CHEF_NAME} can say what you have and what is missing. It is not stored by the assistant. Items not updated in two weeks are flagged, because saved is not the same as in the fridge.` : `${CHEF_NAME} only uses the foods you name in the question.`}</Text>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>Country or region (optional)</Text>
          <TextInput accessibilityLabel="Country or region" value={country} onChangeText={changeCountry} placeholder="For example Cameroon" placeholderTextColor={colors.textMuted} style={{ minHeight: 44, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.line, color: colors.text }} />
          <Pressable accessibilityRole="switch" aria-checked={memoryOn} accessibilityState={{ checked: memoryOn }} accessibilityLabel="Remember what I cook" onPress={() => { void changeMemory(!memoryOn); }} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ width: 44, height: 26, borderRadius: 13, backgroundColor: memoryOn ? colors.accentFill : colors.line, justifyContent: 'center', paddingHorizontal: 3 }}><View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: colors.surface, alignSelf: memoryOn ? 'flex-end' : 'flex-start' }} /></View>
            <Text style={{ flex: 1, color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>Remember what I cook</Text>
          </Pressable>
          <Text style={{ color: colors.textMuted, lineHeight: 20 }}>{memoryOn ? `On. ${CHEF_NAME} keeps ${remembered.cooked} finished cooks and ${remembered.dismissed} “not for me” choices on this device, and uses your saved recipes, only to order ideas. A recipe you cooked this week is listed after fresher ones.` : 'Off. Nothing you cook, save or skip is used to shape ideas. Turn it on if you want fewer repeats and more of the cuisines you cook.'}</Text>
          {memoryOn ? <Pressable accessibilityRole="button" onPress={() => { void forgetMemory(); }} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.error, fontFamily: 'Figtree_700Bold' }}>Forget what {CHEF_NAME} remembers</Text></Pressable> : null}
          <Text style={{ color: colors.textMuted, lineHeight: 20 }}>Allergies and diets saved in your profile are sent with each question so a dish that conflicts is left out. They are not stored by the assistant.</Text>
          <Text style={{ color: colors.textMuted, lineHeight: 20 }}>Used only when you ask for local food, like “a local dinner”. It never decides what you want to eat, and Cuisine never reads your device location. It stays on this device.</Text>
        </View> : null}
      </View>
      <View style={{ minHeight: 60, borderRadius: 999, borderWidth: 1, borderColor: colors.glassLine, backgroundColor: colors.clearLightStrong, paddingLeft: 18, paddingRight: 6, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <TextInput accessibilityLabel="Type a cooking question" value={text} onChangeText={(value) => setText(value.slice(0, 2000))} onSubmitEditing={() => send()} placeholder="Type instead..." placeholderTextColor={colors.textMuted} style={{ flex: 1, minHeight: 48, color: colors.text, fontFamily: 'Figtree_400Regular', fontSize: 16, outlineStyle: 'none' } as object} />
        <Pressable accessibilityRole="button" accessibilityLabel={hearing ? 'Listening' : 'Speak instead'} onPress={speak} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="mic" size={20} color={colors.textMuted} /></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Send" onPress={() => send()} style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentFill }}><Icon name="sparkle" size={20} color={colors.lime} /></Pressable>
      </View>
      {/* Live voice is a separate, longer conversation, so it stays folded until the cook opens it. */}
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: voiceOpen }} onPress={() => setVoiceOpen((open) => !open)} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
        <Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold', fontSize: 15 }}>{voiceOpen ? 'Hide live voice' : 'Talk it through with live voice'}</Text>
      </Pressable>
      {voiceOpen ? <LiveVoiceCoach/> : null}
      {!error && fallback.length ? (
        <View style={{ gap: 6 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>Open one of these</Text>
          {fallback.map((recipe) => (
            <Pressable key={recipe.id} accessibilityRole="button" accessibilityLabel={`Open ${recipe.title}`} onPress={() => router.push(`/home/recipe/${recipe.id}`)} style={{ minHeight: 44, justifyContent: 'center' }}>
              <Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold' }}>{recipe.title}{recipe.minutes ? ` · ${formatMinutes(recipe.minutes)}` : ''}</Text>
            </Pressable>
          ))}
          <Pressable accessibilityRole="button" onPress={() => router.push(`/explore?meal=${encodeURIComponent(mealForHour())}&time=45&difficulty=Easy&mode=all` as never)} style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>Browse more meals</Text>
          </Pressable>
        </View>
      ) : null}
      {error ? <View style={{gap:10}}><Button label="Sign in and continue" onPress={() => router.push({ pathname: '/sign-in', params: { returnTo: `/home/assistant?q=${encodeURIComponent([...lines].reverse().find((line) => line.role === 'user')?.content || '')}` } })} /><Button label="Retry question" disabled={busy || !lines.length} onPress={() => send([...lines].reverse().find(line => line.role === 'user')?.content, true)} /><Button label="Find published recipes" variant="secondary" onPress={() => router.push(`/explore?q=${encodeURIComponent([...lines].reverse().find(line => line.role === 'user')?.content || '')}&mode=all`)} /><Text style={{ color: colors.error, fontFamily: 'Figtree_500Medium', lineHeight: 20 }}>{error}</Text>{fallback.length ? <View style={{ gap: 6 }}><Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>{parseSearchIntent({ q: [...lines].reverse().find((line) => line.role === 'user')?.content || '' }).meal ? 'Published meals you can open now' : 'Published recipes that match your question'}</Text>{fallback.map((recipe) => <Pressable key={recipe.id} accessibilityRole="button" onPress={() => router.push(`/home/recipe/${recipe.id}`)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold' }}>{recipe.title}{recipe.minutes ? ` · ${formatMinutes(recipe.minutes)}` : ''}</Text></Pressable>)}</View> : null}</View> : null}
    </Page>
  );
}

export default function AssistantScreen() {
  const params = useLocalSearchParams<{ voice?: string }>();
  const voice = params.voice === '1';
  return <AssistantChat voice={voice} title={voice ? `Talk to ${CHEF_NAME}` : `Ask ${CHEF_NAME}`} subtitle={voice ? 'Tap Start microphone and allow it. Say a dish, a time, or what you have.' : 'Ask for a dish, a cuisine, a time limit, or what to make with your pantry.'} />;
}