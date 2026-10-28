console.log(">>> ✅ Correct index.js is running");

import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import OpenAI from 'openai';
import axios from 'axios';
import FormData from 'form-data';
import { AccessToken } from 'livekit-server-sdk';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Server } from 'socket.io';
import { recipes as catalog, challenges, events, kitchens, badges, leaderboard, notifications, filterRecipes } from './data.js';
import { cuisineName, knownCuisine, matchRecipe, withRequiredIngredients } from './matching.js';
import { cleanPlaceText, cleanTitle } from './places.js';
import { createLibrary } from './images.js';
import { createFeed } from './feed.js';
import { createGroups } from './groups.js';
import {
  acceptInvite,
  addComment,
  addQuestion,
  blockPerson,
  createSession,
  endSession,
  followHost,
  hideMessage,
  inbox,
  listFriends,
  matchContacts,
  invitePerson,
  joinSession,
  joinStage,
  leaveStage,
  listSessions,
  loadStudio,
  mediaGrant,
  pinQuestion,
  present as presentStudio,
  profileFor,
  rateSession,
  reactToComment,
  reportMessage,
  requestStage,
  reviewFollow,
  reviewStage,
  rsvp,
  saveProfile,
  personState,
  searchProfiles,
  saveStudio,
  setFollow,
  setPace,
  setStep,
  setTimer,
  toggleIngredient,
  startSession,
  updateSession,
  cancelSession,
  cookBoard,
  leaveSession,
} from './studio.js';
import { loadCreatorLibrary, readVisibleRecipe, removeOwnedRecipe, saveCreatorLibrary, saveOwnedRecipe, visibleRecipes } from './creator-library.js';
import { loadAccounts, loginAccount, registerAccount, saveAccounts } from './accounts.js';
import { askedWords, hasIngredients, planMeals, planOccasion } from './planner.js';
import { hasHardConstraint, screenRecipes } from './safety.js';
import { familyIsThin, freshFamily, mergeFamily, recipeKey } from './family.js';
import { countryCount, countryOf, hasSharedIngredient, sharedFood, spreadCuisines } from './shared.js';

const photoFile = process.env.VERCEL
  ? '/tmp/image-library.json'
  : path.join(path.dirname(fileURLToPath(import.meta.url)), 'image-library.json');
const studioFile = process.env.VERCEL
  ? '/tmp/studio-sessions.json'
  : path.join(path.dirname(fileURLToPath(import.meta.url)), 'studio-sessions.json');
const studioStore = loadStudio(studioFile);
const creatorFile = process.env.VERCEL
  ? '/tmp/creator-library.json'
  : path.join(path.dirname(fileURLToPath(import.meta.url)), 'creator-library.json');
const accountFile = process.env.VERCEL
  ? '/tmp/accounts.json'
  : path.join(path.dirname(fileURLToPath(import.meta.url)), 'accounts.json');
const accountStore = loadAccounts(accountFile);
const creatorStore = loadCreatorLibrary(creatorFile);
function persistCreator() {
  try {
    saveCreatorLibrary(creatorFile, creatorStore);
  } catch (error) {
    console.error('Could not save the recipe library.');
  }
}
function creatorFollows(ownerName, viewerName) {
  return studioStore.follows.some((row) => String(row.hostName || '').trim().toLowerCase() === String(ownerName || '').trim().toLowerCase()
    && String(row.followerName || '').trim().toLowerCase() === String(viewerName || '').trim().toLowerCase()
    && row.status !== 'pending' && row.status !== 'declined');
}
function creatorSend(res, work) {
  try {
    const body = work();
    persistCreator();
    res.json(body);
  } catch (error) {
    res.status(error.status || 500).json({ error: error.message || 'Could not save the recipe.' });
  }
}
function persistStudio() {
  try {
    saveStudio(studioFile, studioStore);
  } catch (error) {
    console.error('Could not save cooking sessions.');
  }
}
const photos = createLibrary({ file: photoFile });
const feedFile = process.env.VERCEL
  ? '/tmp/feed.json'
  : path.join(path.dirname(fileURLToPath(import.meta.url)), 'feed.json');
const feed = createFeed({ file: feedFile, follows: () => studioStore.follows || [] });
const groupFile = process.env.VERCEL
  ? '/tmp/groups.json'
  : path.join(path.dirname(fileURLToPath(import.meta.url)), 'groups.json');
const cookingGroups = createGroups({ file: groupFile });
photos.seed(catalog.map(withRequiredIngredients));

const app = express();
const server = http.createServer(app);

// Configure CORS
const corsOptions = {
  origin: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true
};

app.use(cors(corsOptions));
app.use(express.json({ limit: '8mb' }));

const joined = new Set();

const nutrition = {
  jollof: { calories: 480, protein: 9, carbs: 78, fat: 14 },
  ndole: { calories: 420, protein: 18, carbs: 22, fat: 28 },
  egusi: { calories: 510, protein: 24, carbs: 16, fat: 36 },
  waakye: { calories: 460, protein: 16, carbs: 74, fat: 8 },
  groundnut: { calories: 440, protein: 18, carbs: 20, fat: 32 },
  moambe: { calories: 560, protein: 34, carbs: 12, fat: 40 },
  griot: { calories: 590, protein: 32, carbs: 14, fat: 42 },
  padthai: { calories: 520, protein: 18, carbs: 68, fat: 18 },
  chana: { calories: 380, protein: 16, carbs: 52, fat: 12 },
  tacos: { calories: 360, protein: 14, carbs: 48, fat: 12 },
  aglio: { calories: 540, protein: 14, carbs: 72, fat: 20 },
  greek: { calories: 220, protein: 8, carbs: 14, fat: 16 },
  miso: { calories: 90, protein: 7, carbs: 8, fat: 3 },
  shakshuka: { calories: 310, protein: 16, carbs: 18, fat: 18 },
  curry: { calories: 410, protein: 8, carbs: 24, fat: 30 },
  tagine: { calories: 470, protein: 36, carbs: 16, fat: 26 },
  cornchaff: { calories: 430, protein: 14, carbs: 62, fat: 14 },
  koki: { calories: 460, protein: 22, carbs: 42, fat: 22 },
  eru: { calories: 340, protein: 18, carbs: 10, fat: 26 },
};

function present(recipe) {
  const full = withRequiredIngredients(recipe);
  const place = knownCuisine(`${full.title} ${full.id}`, full.cuisine);
  const titled = place
    ? { ...full, title: cleanTitle(full.title, place), description: cleanPlaceText(full.description, place), cuisine: place }
    : full;
  const numbers = titled.nutrition || nutrition[titled.id] || { calories: 400, protein: 14, carbs: 40, fat: 16 };
  const photo = photos.attach(titled);
  return {
    ...titled,
    cuisine: cuisineName(titled.cuisine),
    nutrition: numbers,
    image: photo.url,
    imageId: photo.id,
    imageSource: photo.source,
    imageStatus: photo.status,
    imageLevel: photo.level,
    imageLabel: photo.label,
    imageCredit: photo.attribution || '',
  };
}

app.get('/api/recipes', (req, res) => {
  res.json({ recipes: filterRecipes(catalog, req.query).filter(hasIngredients).map(present) });
});

app.get('/api/recipes/:id', (req, res) => {
  const recipe = catalog.find((item) => item.id === req.params.id) || generatedRecipes.get(req.params.id);
  if (!recipe) return res.status(404).json({ error: 'not found' });
  res.json({ recipe: present(recipe) });
});

const searchAliases = {
  cinrnchaff: 'corn chaff',
  cornchaff: 'corn chaff',
  cornchaf: 'corn chaff',
  okok: 'eru',
  katikati: 'kati kati',
  katikatti: 'kati kati',
};

function resolveSearch(q) {
  const compact = q.toLowerCase().replace(/[^a-z0-9]+/g, '');
  if (searchAliases[compact]) return searchAliases[compact];
  const shared = sharedFood(q);
  return shared ? shared.query : q.trim();
}

function sharedPayload(q) {
  const food = sharedFood(q);
  return food ? { name: food.name, note: food.note } : null;
}

function dishCards(recipes) {
  return recipes.filter(hasIngredients).map((recipe) => present({ ...recipe, family: 'dish', dish: recipe.dish || recipe.title }));
}

app.post('/api/recipes/search', async (req, res) => {
  const q = resolveSearch(String(req.body.q || ''));
  if (!q) return res.json({ recipes: catalog.filter(hasIngredients).map(present), more: false, expand: false });
  const shared = sharedFood(q);
  const known = dishCards(filterRecipes(catalog, { q })).map((recipe) => (shared ? { ...recipe, family: 'recipe', dish: shared.name, variation: '' } : recipe));
  const saved = savedMatches(q).filter(hasIngredients).map(present);
  if (known.length) {
    const recipes = spreadCuisines(mergeFamily(known, saved));
    const thin = shared ? countryCount(recipes) < Math.min(3, shared.places.length) : familyIsThin(recipes);
    return res.json({ recipes, more: true, expand: thin, dish: shared?.name || known[0].dish || known[0].title, shared: sharedPayload(q) });
  }
  if (saved.length >= 4 && !shared) {
    const recipes = mergeFamily([], saved);
    return res.json({ recipes, more: true, expand: false, dish: recipes[0]?.dish || q });
  }
  try {
    const cookable = await collectFamily(q, { includeDish: true, avoid: saved.map((recipe) => recipe.title) }, saved.map((recipe) => recipe.title));
    const kept = cookable.length ? keepGenerated(cookable) : [];
    const merged = mergeFamily([], [...saved, ...kept.map(present)]);
    if (merged.length) return res.json({ recipes: shared ? spreadCuisines(merged) : merged, more: true, expand: false, dish: shared?.name || merged.find((recipe) => recipe.family === 'dish')?.dish || q, shared: sharedPayload(q) });
  } catch (error) {
    console.error('Search failed:', error.message);
  }
  const fallback = mergeFamily([], saved);
  res.json({ recipes: shared ? spreadCuisines(fallback) : fallback, more: fallback.length > 0, expand: false, fallback: true, shared: sharedPayload(q) });
});

app.post('/api/recipes/family', async (req, res) => {
  const q = resolveSearch(String(req.body.q || ''));
  const avoid = Array.isArray(req.body.avoid) ? req.body.avoid.map((title) => String(title || '').trim()).filter(Boolean).slice(0, 40) : [];
  if (!q) return res.status(400).json({ error: 'Say which dish you want.' });
  const shared = sharedFood(q);
  const known = filterRecipes(catalog, { q });
  try {
    const blocked = [...known.map((recipe) => recipe.title), ...avoid];
    const cookable = await collectFamily(q, {
      includeDish: !shared && known.length === 0 && avoid.length === 0,
      avoid,
      avoidCuisines: shared ? known.map((recipe) => recipe.cuisine) : [],
    }, blocked);
    if (!cookable.length) return res.json({ recipes: [], more: true, dish: shared?.name || known[0]?.title || q, shared: sharedPayload(q) });
    const kept = keepGenerated(cookable).map(present);
    const recipes = mergeFamily([], kept);
    res.json({ recipes: shared ? spreadCuisines(recipes) : recipes, more: true, dish: shared?.name || kept[0]?.dish || known[0]?.title || q, shared: sharedPayload(q) });
  } catch (error) {
    console.error('Family failed:', error.message);
    res.status(503).json({ error: 'More recipes are not available right now.' });
  }
});

app.post('/api/challenges', (req, res) => {
  const item = {
    id: `c-${Date.now()}`,
    title: req.body.title || 'New challenge',
    description: req.body.description || '',
    reward: req.body.reward || 'Badge',
    points: 0,
    difficulty: req.body.difficulty || 'Easy',
    starts: 'Today',
    ends: 'In 7 days',
    members: 1,
  };
  challenges.unshift(item);
  res.json({ challenge: item });
});

app.get('/api/challenges', (req, res) => {
  res.json({ challenges: challenges.map((item) => ({ ...item, joined: joined.has(item.id) })) });
});

app.post('/api/challenges/:id/join', (req, res) => {
  joined.add(req.params.id);
  res.json({ success: true });
});

function withFollow(post, viewerId) {
  const state = personState(studioStore, post.authorId, viewerId);
  return { ...post, isPrivate: state?.isPrivate === true, youFollow: state?.youFollow === true, youPending: state?.youPending === true };
}

app.get('/api/groups', (req, res) => {
  feedSend(res, () => ({ groups: cookingGroups.list(req.query.personId, req.query.q) }));
});

app.post('/api/groups', (req, res) => {
  feedSend(res, () => ({ group: cookingGroups.create(feedAuthor(req.body.personId), req.body) }));
});

app.post('/api/groups/:id/join', (req, res) => {
  feedSend(res, () => cookingGroups.join(req.params.id, feedAuthor(req.body.personId)));
});

app.post('/api/groups/:id/review', (req, res) => {
  feedSend(res, () => ({ group: cookingGroups.review(req.params.id, req.body.personId, req.body.memberId, req.body.accept === true) }));
});

app.post('/api/groups/:id/leave', (req, res) => {
  feedSend(res, () => ({ group: cookingGroups.leave(req.params.id, req.body.personId) }));
});

app.get('/api/groups/:id/members', (req, res) => {
  feedSend(res, () => ({
    members: cookingGroups.members(req.params.id, req.query.personId, req.query.q).map((member) => ({
      ...member,
      ...(personState(studioStore, member.personId, req.query.personId) || { isPrivate: false, youFollow: false, youPending: false }),
    })),
  }));
});
app.get('/api/events', (req, res) => res.json({ events }));

const liveSessions = new Map();
const kitchenRooms = new Map();
const reports = [];

function liveCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i += 1) code += alphabet[Math.floor(Math.random() * alphabet.length)];
  return liveSessions.has(code) ? liveCode() : code;
}

function cookPerson(id, name, role) {
  return { id: String(id), name, role, note: '', pace: 0, timerEndsAt: 0 };
}

function aboutCooking(text) {
  const value = String(text || '').trim();
  if (!value) return true;
  const lower = value.toLowerCase();
  if (/https?:|www\.|@|\bwhatsapp\b|\btelegram\b|\bvenmo\b|\bpaypal\b|\bcash ?app\b|\bmy address\b|\bphone number\b/.test(lower)) return false;
  if (/\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b/.test(value)) return false;
  if (/\b[\w.+-]+@[\w.-]+\.\w{2,}\b/.test(value)) return false;
  return true;
}

function presentSession(session) {
  return {
    code: session.code,
    recipeId: session.recipeId,
    kind: session.kind || 'private',
    kitchenId: session.kitchenId || '',
    step: session.step,
    people: session.people,
    messages: session.messages.slice(-30),
    comments: session.comments || [],
    invites: session.invites || [],
  };
}

function pushLive(code) {
  const session = liveSessions.get(code);
  if (session) io.to(code).emit('session', presentSession(session));
}

app.get('/api/live/sessions', (req, res) => {
  res.json({ sessions: [...liveSessions.values()].map(presentSession) });
});

app.post('/api/live/sessions', (req, res) => {
  const code = liveCode();
  const you = cookPerson(req.body.personId || Date.now(), req.body.name || 'You', 'host');
  const session = {
    code,
    recipeId: req.body.recipeId || '',
    kind: 'private',
    kitchenId: '',
    step: 0,
    people: [you],
    messages: [{ id: String(Date.now()), name: you.name, text: 'Started the cook.' }],
    comments: [],
    invites: [],
  };
  liveSessions.set(code, session);
  res.json({ session: presentSession(session), you });
});

app.get('/api/live/sessions/:code', (req, res) => {
  const session = liveSessions.get(String(req.params.code || '').toUpperCase());
  if (!session) return res.status(404).json({ error: 'That cook is not open.' });
  res.json({ session: presentSession(session) });
});

app.post('/api/live/sessions/:code/join', (req, res) => {
  const session = liveSessions.get(String(req.params.code || '').toUpperCase());
  if (!session) return res.status(404).json({ error: 'That cook is not open.' });
  if (session.kind === 'global' && req.body.adult !== true) {
    return res.status(400).json({ error: 'Global sessions are for adults 18 and older.' });
  }
  if (session.kind === 'global' && req.body.conduct !== true) {
    return res.status(400).json({ error: 'Agree to keep the session about cooking.' });
  }
  const existing = session.people.find((person) => person.id === String(req.body.personId || ''));
  if (existing) return res.json({ session: presentSession(session), you: existing });
  const hasFriend = session.people.some((person) => person.role === 'friend');
  const role = session.kind === 'global'
    ? (req.body.role === 'viewer' ? 'viewer' : 'friend')
    : (req.body.role === 'viewer' || hasFriend ? 'viewer' : 'friend');
  const you = cookPerson(req.body.personId || Date.now(), req.body.name || 'Friend', role);
  session.people.push(you);
  (session.invites || []).forEach((invite) => {
    if (invite.name.toLowerCase() === you.name.toLowerCase()) invite.status = 'joined';
  });
  session.messages.push({
    id: String(Date.now()),
    name: you.name,
    text: role === 'friend' ? 'Joined to cook beside you.' : 'Joined to watch.',
  });
  pushLive(session.code);
  res.json({ session: presentSession(session), you });
});

app.post('/api/live/sessions/:code/step', (req, res) => {
  const session = liveSessions.get(String(req.params.code || '').toUpperCase());
  if (!session) return res.status(404).json({ error: 'That cook is not open.' });
  const leader = session.people.find((person) => person.id === String(req.body.personId || ''));
  if (!leader || leader.role !== 'host') return res.status(403).json({ error: 'Only the host moves the step.' });
  const step = Number(req.body.step);
  if (!Number.isFinite(step) || step < 0) return res.status(400).json({ error: 'bad step' });
  session.step = step;
  leader.pace = step;
  pushLive(session.code);
  res.json({ session: presentSession(session) });
});

app.post('/api/live/sessions/:code/note', (req, res) => {
  const session = liveSessions.get(String(req.params.code || '').toUpperCase());
  if (!session) return res.status(404).json({ error: 'That cook is not open.' });
  const person = session.people.find((item) => item.id === String(req.body.personId || ''));
  if (!person) return res.status(404).json({ error: 'Join the cook first.' });
  const note = String(req.body.note || '').slice(0, 140);
  if (!aboutCooking(note)) return res.status(400).json({ error: 'Keep notes about the recipe. No links, phone numbers, or addresses.' });
  person.note = note;
  pushLive(session.code);
  res.json({ session: presentSession(session) });
});

app.post('/api/live/sessions/:code/invite', (req, res) => {
  const session = liveSessions.get(String(req.params.code || '').toUpperCase());
  if (!session) return res.status(404).json({ error: 'That cook is not open.' });
  const host = session.people.find((person) => person.id === String(req.body.personId || ''));
  if (!host) return res.status(404).json({ error: 'Join the cook first.' });
  const name = String(req.body.name || '').trim();
  if (!name) return res.status(400).json({ error: 'Pick someone to invite.' });
  session.invites = session.invites || [];
  if (!session.invites.some((invite) => invite.name.toLowerCase() === name.toLowerCase())) {
    session.invites.push({ name, from: host.name, status: 'invited' });
    session.messages.push({ id: String(Date.now()), name: host.name, text: `Invited ${name}.` });
  }
  pushLive(session.code);
  res.json({ session: presentSession(session) });
});

app.post('/api/live/sessions/:code/comments', (req, res) => {
  const session = liveSessions.get(String(req.params.code || '').toUpperCase());
  if (!session) return res.status(404).json({ error: 'That cook is not open.' });
  const person = session.people.find((item) => item.id === String(req.body.personId || ''));
  if (!person) return res.status(404).json({ error: 'Join the cook first.' });
  const text = String(req.body.text || '').trim();
  if (!text) return res.status(400).json({ error: 'Leave this blank to keep cooking without a comment.' });
  if (!aboutCooking(text)) return res.status(400).json({ error: 'Keep comments about the recipe. No links, phone numbers, or addresses.' });
  session.comments = session.comments || [];
  session.comments.push({ id: String(Date.now()), name: person.name, text: text.slice(0, 280) });
  pushLive(session.code);
  res.json({ session: presentSession(session) });
});

app.get('/api/live/invites', (req, res) => {
  const name = String(req.query.name || '').trim().toLowerCase();
  const invites = [];
  for (const session of liveSessions.values()) {
    for (const invite of session.invites || []) {
      if (invite.status === 'joined') continue;
      if (invite.name.toLowerCase() === name) {
        invites.push({ code: session.code, recipeId: session.recipeId, from: invite.from, name: invite.name });
      }
    }
  }
  res.json({ invites });
});

app.get('/api/kitchens', (req, res) => {
  res.json({
    kitchens: kitchens.map((item) => {
      const code = kitchenRooms.get(item.id) || '';
      const session = code ? liveSessions.get(code) : null;
      return { ...item, code, people: session ? session.people.length : 0 };
    }),
  });
});

app.post('/api/kitchens/:id/join', (req, res) => {
  const kitchen = kitchens.find((item) => item.id === req.params.id);
  if (!kitchen) return res.status(404).json({ error: 'That session is not open.' });
  if (req.body.adult !== true) return res.status(400).json({ error: 'Global sessions are for adults 18 and older.' });
  if (req.body.conduct !== true) return res.status(400).json({ error: 'Agree to keep the session about cooking.' });
  const display = String(req.body.name || '').trim().slice(0, 40);
  if (!display) return res.status(400).json({ error: 'Add a display name. Not your legal name.' });
  let code = kitchenRooms.get(kitchen.id);
  let session = code ? liveSessions.get(code) : null;
  if (!session) {
    code = liveCode();
    const host = cookPerson(`host-${kitchen.id}`, kitchen.host, 'host');
    session = {
      code,
      recipeId: kitchen.recipeId,
      kind: 'global',
      kitchenId: kitchen.id,
      step: 0,
      people: [host],
      messages: [{ id: String(Date.now()), name: host.name, text: 'Opened the session.' }],
      comments: [],
      invites: [],
    };
    liveSessions.set(code, session);
    kitchenRooms.set(kitchen.id, code);
  }
  const personId = String(req.body.personId || Date.now());
  let you = session.people.find((person) => person.id === personId);
  if (!you) {
    you = cookPerson(personId, display, 'friend');
    session.people.push(you);
    session.messages.push({ id: String(Date.now()), name: display, text: 'Joined the session.' });
  }
  pushLive(session.code);
  res.json({ session: presentSession(session), you });
});

app.post('/api/live/sessions/:code/pace', (req, res) => {
  const session = liveSessions.get(String(req.params.code || '').toUpperCase());
  if (!session) return res.status(404).json({ error: 'That cook is not open.' });
  const person = session.people.find((item) => item.id === String(req.body.personId || ''));
  if (!person) return res.status(404).json({ error: 'Join the cook first.' });
  if (person.role === 'viewer') return res.status(403).json({ error: 'Watchers follow the host.' });
  const step = Number(req.body.step);
  if (!Number.isFinite(step) || step < 0) return res.status(400).json({ error: 'bad step' });
  person.pace = step;
  if (person.role === 'host') session.step = step;
  pushLive(session.code);
  res.json({ session: presentSession(session) });
});

app.post('/api/live/sessions/:code/timer', (req, res) => {
  const session = liveSessions.get(String(req.params.code || '').toUpperCase());
  if (!session) return res.status(404).json({ error: 'That cook is not open.' });
  const person = session.people.find((item) => item.id === String(req.body.personId || ''));
  if (!person) return res.status(404).json({ error: 'Join the cook first.' });
  const minutes = Number(req.body.minutes);
  if (![0, 5, 10].includes(minutes)) return res.status(400).json({ error: 'Use a 5 or 10 minute timer.' });
  person.timerEndsAt = minutes === 0 ? 0 : Date.now() + minutes * 60000;
  pushLive(session.code);
  res.json({ session: presentSession(session) });
});

app.post('/api/live/sessions/:code/leave', (req, res) => {
  const code = String(req.params.code || '').toUpperCase();
  const session = liveSessions.get(code);
  if (!session) return res.json({ ok: true });
  const personId = String(req.body.personId || '');
  session.people = session.people.filter((person) => person.id !== personId);
  if (!session.people.length) {
    liveSessions.delete(code);
    for (const [kitchenId, room] of kitchenRooms) {
      if (room === code) kitchenRooms.delete(kitchenId);
    }
  } else if (!session.people.some((person) => person.role === 'host')) {
    const next = session.people.find((person) => person.role === 'friend') || session.people[0];
    next.role = 'host';
    session.step = next.pace || 0;
  }
  pushLive(code);
  res.json({ ok: true });
});

app.post('/api/live/sessions/:code/report', (req, res) => {
  const session = liveSessions.get(String(req.params.code || '').toUpperCase());
  if (!session) return res.status(404).json({ error: 'That cook is not open.' });
  const person = session.people.find((item) => item.id === String(req.body.personId || ''));
  if (!person) return res.status(404).json({ error: 'Join the cook first.' });
  const about = String(req.body.about || '').trim().slice(0, 80);
  const reason = String(req.body.reason || 'Something felt wrong.').trim().slice(0, 200);
  if (!about) return res.status(400).json({ error: 'Say who this is about.' });
  reports.push({ code: session.code, from: person.name, about, reason, at: Date.now() });
  res.json({ ok: true });
});

// Socket.IO configuration
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
    allowedHeaders: ["*"],
    credentials: true
  },
  transports: ['websocket', 'polling']
});

console.log('OPENAI_API_KEY:', process.env.OPENAI_API_KEY ? 'Set' : 'Not set');

// Correct OpenAI SDK v4+ usage
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const generatedRecipes = new Map();
const generatedFile = process.env.VERCEL
  ? path.join('/tmp', 'generated-recipes.json')
  : path.join(path.dirname(fileURLToPath(import.meta.url)), 'generated-recipes.json');

function loadGenerated() {
  try {
    const saved = JSON.parse(fs.readFileSync(generatedFile, 'utf8'));
    if (Array.isArray(saved)) saved.forEach((recipe) => generatedRecipes.set(recipe.id, recipe));
  } catch {
    // The file is created the first time a search makes a new recipe.
  }
}

function saveGenerated() {
  try {
    const recipes = [...generatedRecipes.values()].slice(-800);
    const temp = `${generatedFile}.tmp`;
    fs.writeFileSync(temp, JSON.stringify(recipes));
    fs.renameSync(temp, generatedFile);
  } catch (error) {
    console.error('Could not save generated recipes:', error.message);
  }
}

function isCookable(recipe) {
  const steps = (recipe.steps || []).map((step) => String(step).trim()).filter(Boolean);
  if (steps.length < 5) return false;
  const filler = /^(prep the ingredients|cook until done|serve and enjoy|mix everything)/i;
  if (steps.some((step) => filler.test(step) || step.length < 40)) return false;
  if (steps.filter((step) => step.length < 60).length > 1) return false;
  const measured = (recipe.ingredients || []).filter((item) => item.amount && !/^to taste$/i.test(String(item.amount).trim()));
  return measured.length >= 5 && Boolean(recipe.title);
}

function savedMatches(q) {
  const words = q.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 2);
  if (!words.length) return [];
  return [...generatedRecipes.values()].filter((recipe) => {
    const title = `${recipe.title} ${recipe.dish || ''} ${recipe.cuisine} ${recipe.description}`.toLowerCase();
    return words.every((word) => title.includes(word)) && isCookable(recipe);
  });
}

loadGenerated();

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
  ]);
}

function normalizeRecipe(raw, taken = new Set()) {
  const title = String(raw.title || 'Recipe').slice(0, 80);
  const ingredients = Array.isArray(raw.ingredients)
    ? raw.ingredients.slice(0, 16).map((item) => ({
      name: String(item?.name || item || '').slice(0, 40),
      amount: String(item?.amount || ''),
      unit: String(item?.unit || ''),
    })).filter((item) => item.name)
    : [];
  const steps = Array.isArray(raw.steps) ? raw.steps.slice(0, 8).map((step) => String(step).slice(0, 400)).filter(Boolean) : [];
  const id = recipeKey(title, taken);
  taken.add(id);
  const family = ['dish', 'recipe', 'variation'].includes(raw.role) ? raw.role : '';
  const nutritionNumbers = raw.nutrition || {};
  return present({
    id,
    title,
    description: String(raw.description || '').slice(0, 280),
    cuisine: String(raw.cuisine || ''),
    diet: Array.isArray(raw.diet) ? raw.diet.map(String) : [],
    minutes: Number(raw.minutes) || 30,
    servings: Number(raw.servings) || 4,
    difficulty: String(raw.difficulty || 'Easy'),
    tags: [],
    image: '',
    author: 'ChefBuddy',
    ingredients,
    steps,
    family,
    dish: String(raw.dish || title).slice(0, 80),
    variation: String(raw.variation || '').slice(0, 40),
    nutrition: {
      calories: Number(nutritionNumbers.calories) || 400,
      protein: Number(nutritionNumbers.protein) || 15,
      carbs: Number(nutritionNumbers.carbs) || 40,
      fat: Number(nutritionNumbers.fat) || 15,
    },
  });
}

async function askRecipes(instruction, options = {}) {
  const family = options.family === true;
  const limit = options.limit || 4;
  const shape = family
    ? '{"recipes":[{"role":"recipe","dish":"","variation":"","title":"","description":"","cuisine":"","diet":[],"minutes":35,"servings":4,"difficulty":"Easy","ingredients":[{"name":"onion","amount":"1","unit":"pcs"}],"steps":["Warm 2 tbsp oil in a wide pan over medium heat. Add the onion and cook 4 minutes, until the onion is soft and sweet."],"nutrition":{"calories":400,"protein":20,"carbs":40,"fat":12}}]}'
    : '{"recipes":[{"title":"","description":"","cuisine":"","diet":[],"minutes":35,"servings":4,"difficulty":"Easy","ingredients":[{"name":"onion","amount":"1","unit":"pcs"}],"steps":["Warm 2 tbsp oil in a wide pan over medium heat. Add the onion and cook 4 minutes, until soft and sweet."],"nutrition":{"calories":400,"protein":20,"carbs":40,"fat":12}}]}';
  const countLine = family
    ? 'Follow the roles in the instruction. Each recipe needs 6 to 10 ingredients with real amounts, and 5 to 7 steps.'
    : 'Exactly 3 different recipes. Each one needs 6 to 10 ingredients with real amounts, and 5 to 7 steps.\nDo not give the same dish three titles.';
  const response = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    response_format: { type: 'json_object' },
    temperature: 0.4,
    max_tokens: family ? 7000 : 3000,
    messages: [{
      role: 'user',
      content: `${instruction}
Write like a careful home cook explaining the dish to a friend.
Return JSON only with this shape: ${shape}
${countLine}
Every step names the ingredient, the heat or technique, and how you know it is ready.
Do not write "Prep the ingredients", "Cook until done", "Serve and enjoy", or "Mix everything together" as a step.`,
    }],
  });
  const raw = response.choices[0].message.content || '{}';
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    const last = raw.lastIndexOf('}');
    if (last < 0) throw new Error('bad json');
    parsed = JSON.parse(`${raw.slice(0, last + 1)}]}`);
  }
  const list = Array.isArray(parsed.recipes) ? parsed.recipes : [];
  const taken = new Set([...catalog.map((item) => item.id), ...generatedRecipes.keys()]);
  return list.map((item) => normalizeRecipe(item, taken)).filter((recipe) => recipe.title && recipe.steps.length).slice(0, limit);
}

function askFamily(q, { includeDish, avoid, avoidCuisines = [] }) {
  const skip = avoid.length ? `Do not reuse these titles: ${avoid.slice(0, 24).join('; ')}.` : '';
  const shared = sharedFood(q);
  if (shared) {
    const taken = new Set(avoidCuisines.map((cuisine) => countryOf(cuisine)));
    const places = shared.places.filter((place) => !taken.has(place));
    const list = places.length ? places : shared.places;
    return askRecipes(`Write one recipe for each of these countries, and no two from the same country: ${list.join(', ')}.
The food is: ${shared.name}.
Each role is "recipe". Set dish to "${shared.name}" on every item. Leave variation empty.
The title uses that country's usual name for this food. ${shared.naming || ''}
Set cuisine to the country adjective, such as Nigerian, Ghanaian, Cameroonian, or Beninese.
The cuisine says where this recipe is cooked. Do not write that the dish originated, was invented, or is the original version.
Every ingredient list includes ${shared.must}.
${skip}
If the spelling is off, use the food they meant.`, { limit: list.length, family: true });
  }
  const roles = includeDish
    ? 'Exactly 5 recipes. The first has role "dish" and is the classic version. The next two have role "recipe" and use a different method. The last two have role "variation".'
    : 'Exactly 4 recipes. Two have role "recipe" and use a different method. Two have role "variation". Do not repeat the classic version.';
  return askRecipes(`${roles}
The food is: ${q}.
A dish is one food. A recipe is another way to cook that same dish. A variation is still that dish with one change: vegan, spicy, gluten-free, or a regional style.
Set dish to the shared dish name on every item. Set variation to vegan, spicy, gluten-free, or the region, and leave variation empty unless the role is variation.
Set cuisine to the kitchen this version is cooked in, such as Nigerian, Ghanaian, Cameroonian, Senegalese, Italian, or Japanese. Do not use African, West African, Asian, or Fusion, and do not say where a dish was invented.
Kati Kati, Eru, Koki, Ndole, Poulet DG, Achu, Corn Chaff, Mbongo, and Ekwang are cooked in Cameroon. Suya is Nigerian. Waakye is Ghanaian. Do not move a dish into another country.
Jollof, egusi, fufu, and groundnut soup are cooked in more than one country. Name the country of this version only.
A variation's title names the change. Every title is different.
A variation keeps the foods that define the dish. Do not drop egusi seeds from egusi, palm nut sauce from poulet moambe, or rice, pepper, and tomato paste from jollof.
${skip}
If the spelling is off, use the food they meant.`, { limit: includeDish ? 5 : 4, family: true });
}

async function collectFamily(q, options, blocked) {
  const shared = sharedFood(q);
  const allowed = shared
    ? shared.places.filter((place) => !(options.avoidCuisines || []).some((cuisine) => countryOf(cuisine) === place))
    : [];
  const accept = (recipe) => isCookable(recipe)
    && (!shared || (hasSharedIngredient(recipe, shared) && (!allowed.length || allowed.includes(countryOf(recipe.cuisine)))));
  const first = await withTimeout(askFamily(q, options), 25000);
  let recipes = first;
  let ready = freshFamily(recipes.filter(accept), blocked);
  const needMore = shared ? countryCount(ready) < Math.min(3, shared.places.length) : ready.length < 2;
  if (needMore) {
    const skip = [...new Set([...blocked, ...recipes.map((recipe) => recipe.title)])];
    const second = await withTimeout(askFamily(q, {
      includeDish: false,
      avoid: skip,
      avoidCuisines: [...(options.avoidCuisines || []), ...ready.map((recipe) => recipe.cuisine)],
    }), 25000);
    recipes = [...recipes, ...second];
    ready = freshFamily(recipes.filter(accept), blocked);
  }
  const rejected = recipes.filter((recipe) => !isCookable(recipe));
  if (ready.length < 2) {
    console.error('Family kept little', {
      kept: ready.map((recipe) => recipe.title),
      rejected: rejected.map((recipe) => ({ title: recipe.title, steps: (recipe.steps || []).map((step) => step.length) })),
    });
  }
  return ready;
}

function recipeRichness(recipe) {
  return (recipe.steps || []).join(' ').length;
}

function keepGenerated(recipes) {
  recipes.forEach((recipe) => {
    const previous = generatedRecipes.get(recipe.id);
    if (previous && isCookable(previous) && recipeRichness(previous) >= recipeRichness(recipe)) return;
    generatedRecipes.set(recipe.id, recipe);
  });
  saveGenerated();
  return recipes.map((recipe) => generatedRecipes.get(recipe.id) || recipe);
}

// Helper: Parse LLM JSON safely
function safeJsonParse(str) {
  // Remove code block markers and any text before/after the JSON array
  str = str.replace(/```json|```/g, '').trim();
  // Find the first [ and last ] to extract the array
  const firstBracket = str.indexOf('[');
  const lastBracket = str.lastIndexOf(']');
  if (firstBracket !== -1 && lastBracket !== -1) {
    str = str.substring(firstBracket, lastBracket + 1);
  }
  try {
    return JSON.parse(str);
  } catch (e) {
    // Try to fix common JSON issues
    return JSON.parse(str.replace(/'/g, '"').replace(/,\s*}/g, '}').replace(/,\s*]/g, ']'));
  }
}

// Recipe generation by filters (returns multiple recipes with images)
function filterAsk(cuisine) {
  const plain = String(cuisine || '').toLowerCase();
  if (/asia/.test(plain)) return 'Write 4 different dishes from different Asian kitchens, such as Japan, Thailand, Korea, China, India, and Vietnam. Set cuisine to that country, such as Japanese or Korean. Do not set cuisine to Asian.';
  if (/africa/.test(plain)) return 'Write 4 different dishes from different African kitchens, such as Cameroon, Nigeria, Ghana, Senegal, Ethiopia, and Morocco. Set cuisine to that country, such as Cameroonian or Nigerian. Do not set cuisine to African.';
  if (/america/.test(plain)) return 'Write 4 different American dishes. Set cuisine to American.';
  if (cuisine && cuisine !== 'Any') return `Write 4 different ${cuisine} dishes. Set cuisine to the usual name for ${cuisine}, such as Cameroonian for Cameroon or Korean for Korea.`;
  return 'Write 4 different dishes from different countries. Set each cuisine to that country.';
}

app.post('/api/recipes/generateByFilters', async (req, res) => {
  const { diet, cuisine, time, difficulty, life } = req.body || {};
  const maxMinutes = Number(time) || 0;
  const asked = { cuisine, diet, difficulty, time };
  const pool = [...catalog, ...[...generatedRecipes.values()].filter((recipe) => !catalog.some((item) => item.id === recipe.id))];
  const known = filterRecipes(pool, asked).filter(hasIngredients);
  const screened = screenRecipes(known, life);
  if (screened.kept.length >= 4 || (hasHardConstraint(life) && screened.kept.length)) {
    const note = screened.note || (maxMinutes ? 'These recipes list a total time within that limit. Hands-on time is not stored.' : '');
    return res.json({ recipes: screened.kept.map(present), note });
  }
  try {
    const dietLine = diet && diet !== 'Any' ? `Every recipe is ${diet}. Put "${diet}" in the diet array.` : '';
    const timeLine = maxMinutes ? `Every recipe is ready in ${maxMinutes} minutes or less. Set minutes to that total time or less.` : '';
    const levelLine = difficulty && difficulty !== 'Any' ? `Set difficulty to ${difficulty}.` : '';
    const recipes = await withTimeout(askRecipes(`${filterAsk(cuisine)} ${dietLine} ${timeLine} ${levelLine}`), 12000);
    const fitting = filterRecipes(recipes, asked).filter(hasIngredients);
    const safe = screenRecipes(fitting, life);
    const saved = safe.kept.length ? keepGenerated(safe.kept) : [];
    const seen = new Set(screened.kept.map((recipe) => recipe.id));
    const merged = [...screened.kept, ...saved.filter((recipe) => !seen.has(recipe.id))];
    if (merged.length) {
      const note = [screened.note, safe.note, maxMinutes ? 'These recipes list a total time within that limit. Hands-on time is not stored.' : ''].filter(Boolean).join(' ');
      return res.json({ recipes: merged.map(present), note });
    }
  } catch (error) {
    console.error('Filter recipes failed:', error.message);
  }
  const note = screened.kept.length
    ? screened.note
    : `No recipes matched ${cuisine && cuisine !== 'Any' ? cuisine : 'those filters'}.`;
  res.json({ recipes: screened.kept.map(present), note });
});

app.post('/api/recipes/generateByIngredients', async (req, res) => {
  const ingredients = (Array.isArray(req.body.ingredients) ? req.body.ingredients : []).map((item) => String(item).trim()).filter(Boolean);
  const minUsed = ingredients.length > 1 ? 2 : 1;
  const pool = [...catalog, ...[...generatedRecipes.values()].filter(isCookable)].filter(hasIngredients);
  const ranked = pool
    .map((recipe) => matchRecipe(recipe, ingredients))
    .filter((item) => item.status !== 'skip' && item.used.length >= minUsed)
    .filter((item, index, list) => list.findIndex((other) => other.recipe.id === item.recipe.id) === index);
  const cookNow = ranked.filter((item) => item.status === 'cook');
  let generated = [];
  if (cookNow.length < 3) {
    try {
      const recipes = await withTimeout(askRecipes(
        `The cook has these foods: ${ingredients.join(', ')}. Write 3 different dinners whose ingredient lists use only foods from that list plus salt, oil, and water. Each dinner uses a different group of several foods. Do not name a classic dish unless every defining ingredient is in the list. Use a specific cuisine, never Asian, African, or Comfort Food. Put every food you use in the ingredient list.`
      ), 20000);
      generated = recipes.filter(isCookable).filter((recipe) => matchRecipe(recipe, ingredients).status === 'cook');
    } catch (error) {
      console.error('Ingredient recipes failed:', error.message);
    }
  }
  const saved = generated.length ? keepGenerated(generated) : [];
  const savedIds = new Set(saved.map((recipe) => recipe.id));
  const order = { cook: 0, almost: 1, explore: 2 };
  const merged = [
    ...saved.map((recipe) => matchRecipe(recipe, ingredients)),
    ...ranked.filter((item) => !savedIds.has(item.recipe.id)),
  ].sort((a, b) => order[a.status] - order[b.status] || a.missing.length - b.missing.length || b.used.length - a.used.length);
  const limited = [
    ...merged.filter((item) => item.status === 'cook'),
    ...merged.filter((item) => item.status === 'almost').slice(0, 6),
    ...merged.filter((item) => item.status === 'explore').slice(0, 6),
  ];
  res.json({
    recipes: limited.map((item) => ({
      ...present(item.recipe),
      availability: {
        status: item.status,
        used: item.used,
        missing: item.missing,
        assumed: item.assumed,
        definingMissing: item.definingMissing,
        variation: item.variation,
      },
    })),
    fallback: limited.length === 0,
  });
});

app.get('/api/images', (req, res) => {
  res.json({ images: photos.list(req.query.q || '') });
});

app.post('/api/images/:id', async (req, res) => {
  const action = String(req.body?.action || '');
  const url = req.body?.url || '';
  if (action === 'generate') {
    return res.status(400).json({ error: 'A generated picture is not used as a photograph.' });
  }
  const record = photos.review(req.params.id, action, url);
  if (!record) return res.status(404).json({ error: 'not found' });
  res.json({ image: record });
});

const FOOD_READ = 'You identify groceries in a photo. Return JSON only: {"items":[{"name":"","quantity":"","unit":"","uncertain":true}]}. Include only food, drinks, spices, herbs, sauces, oils, and other ingredients that are clearly visible. Leave out soap, cleaning products, paper goods, medicine, cosmetics, batteries, and anything that is not eaten or drunk. If the photo is blank, blurry, or has none of those, return {"items":[]}. Never guess a grocery list. quantity is digits only when the items can be counted. If you cannot count them, leave quantity empty and set uncertain true. Do not guess weight, price, or an expiration date. Do not add food that might be hidden. unit is piece, bag, bunch, bottle, can, lb, oz, g, kg, cup, or empty.';
const RECEIPT_READ = 'You read a grocery receipt. Return JSON only: {"items":[{"name":"","quantity":"","unit":"","price":"","uncertain":true}]}. Include only food, drinks, spices, herbs, sauces, and oils. Leave out soap, cleaning products, paper goods, medicine, cosmetics, tax, bags, and payment lines. Keep a printed abbreviation as printed and set uncertain true unless the food name is obvious. quantity and unit only when they are printed. price is the line price or empty. Do not invent an expiration date.';
const NOT_GROCERY = /\b(soap|detergent|bleach|shampoo|conditioner|toothpaste|lotion|deodorant|diaper|battery|batteries|medicine|vitamin|laundry|cleaner|sponge|tissue|toilet paper|paper towel|trash bag|light bulb|candle|cosmetic|makeup|pet food|dog food|cat food|motor oil)\b/i;

app.post('/api/pantry/read', async (req, res) => {
  const image = String(req.body?.image || '');
  const kind = req.body?.kind === 'receipt' ? 'receipt' : 'food';
  if (!image.startsWith('data:image/')) return res.status(400).json({ error: 'Choose a JPEG, PNG, or WebP photo.' });
  if (image.length > 5500000) return res.status(400).json({ error: 'That photo is too large. Use one under 4 MB.' });
  const payload = image.slice(image.indexOf(',') + 1);
  if (Buffer.from(payload, 'base64').length < 15000) return res.status(400).json({ error: 'That photo is too small to identify food.' });
  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      response_format: { type: 'json_object' },
      max_tokens: 800,
      temperature: 0,
      messages: [{
        role: 'user',
        content: [
          { type: 'text', text: kind === 'receipt' ? RECEIPT_READ : FOOD_READ },
          { type: 'image_url', image_url: { url: image } },
        ],
      }],
    });
    const parsed = JSON.parse(response.choices[0].message.content || '{}');
    const items = (Array.isArray(parsed.items) ? parsed.items : []).slice(0, 40).map((item) => ({
      name: String(item.name || '').replace(/\s+/g, ' ').trim().slice(0, 80),
      quantity: String(item.quantity || '').replace(/[^0-9.]/g, '').slice(0, 8),
      unit: String(item.unit || '').slice(0, 20),
      price: kind === 'receipt' ? String(item.price || '').slice(0, 20) : '',
      uncertain: Boolean(item.uncertain) || !String(item.quantity || '').trim(),
    })).filter((item) => item.name && !NOT_GROCERY.test(item.name));
    res.json({ items });
  } catch (error) {
    console.error('Pantry read failed:', error.message);
    res.status(502).json({ error: 'The photo could not be read. You can type the foods instead.' });
  }
});

app.get('/api/pantry/barcode/:code', async (req, res) => {
  const code = String(req.params.code || '').replace(/\D/g, '');
  if (code.length < 8 || code.length > 14) return res.status(400).json({ error: 'Enter the barcode numbers.' });
  try {
    const response = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json`, { headers: { 'User-Agent': 'ChefBuddy/1.0 (pantry)' } });
    const body = await response.json();
    if (!body || body.status !== 1 || !body.product) return res.json({ found: false });
    const product = body.product;
    res.json({
      found: true,
      name: product.product_name || product.product_name_en || '',
      size: product.quantity || '',
      brand: product.brands || '',
    });
  } catch (error) {
    console.error('Barcode lookup failed:', error.message);
    res.status(502).json({ error: 'The product lookup did not respond.' });
  }
});

// Meal planning uses the catalog first. A named meal that is not there is written once, then placed first.
app.post('/api/mealplan/generate', async (req, res) => {
  const body = req.body || {};
  const preferences = String(body.preferences || '').trim();
  const words = askedWords(preferences);
  let recipes = catalog;
  const titled = words.length && catalog.some((recipe) => {
    const title = String(recipe.title || '').toLowerCase();
    const hits = words.filter((word) => title.includes(word)).length;
    return words.length === 1 ? hits === 1 : hits >= Math.min(words.length, 2);
  });
  if (words.length && !titled && !hasHardConstraint(body.life)) {
    try {
      const saved = savedMatches(preferences).filter(hasIngredients);
      const cookable = saved.length ? [] : await collectFamily(preferences, { includeDish: true, avoid: [] }, []);
      const kept = cookable.length ? keepGenerated(cookable) : saved;
      if (kept.length) recipes = [...catalog, ...kept.map(present)];
    } catch (error) {
      console.error('Meal plan lookup failed:', error.message);
    }
  }
  const plan = planMeals(recipes, {
    goals: body.goals,
    days: body.days,
    preferences,
    notes: body.notes,
    life: body.life,
    maxMinutes: body.maxMinutes,
  });
  res.json(plan);
});

app.post('/api/celebrate/plan', (req, res) => {
  const body = req.body || {};
  res.json(planOccasion(catalog, {
    occasion: body.occasion,
    guests: body.guests,
    life: body.life,
    maxMinutes: body.maxMinutes,
  }));
});

// Conversational Assistant Endpoint
app.post('/api/assistant/message', async (req, res) => {
  const { messages } = req.body;
  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: 'You are ChefBuddy, a calm home-cooking assistant. Answer the cook in front of you with the next useful action: heat, time, doneness, and what to do if something looks wrong. Stay on the current step. Do not invent a whole new recipe unless they ask for one. Keep it to a short paragraph.' },
        ...(Array.isArray(messages) ? messages.slice(-8) : []),
      ],
      max_tokens: 400,
      temperature: 0.4,
    });
    res.json({ reply: response.choices[0].message.content });
  } catch (error) {
    const last = Array.isArray(messages) ? messages[messages.length - 1]?.content : '';
    res.json({
      reply: last
        ? `I can help with that. A simple start is to season well, taste as you go, and keep the heat steady. If you tell me what is in the pan, I will give the next step.`
        : `What are we cooking?`,
      fallback: true,
    });
  }
});

app.post('/api/voice/realtime', async (req, res) => {
  if (!process.env.OPENAI_API_KEY || process.env.OPENAI_API_KEY === 'your_openai_api_key_here') {
    return res.status(503).json({ error: 'Live voice is not configured.' });
  }
  const attempts = [
    {
      model: 'gpt-realtime',
      url: 'https://api.openai.com/v1/realtime/client_secrets',
      body: {
        session: {
          type: 'realtime',
          model: 'gpt-realtime',
          instructions: 'You are Chef Nala, a calm home-cooking assistant. Stay on the recipe and the step in front of the cook. Keep answers short enough to say aloud.',
        },
      },
    },
    {
      model: 'gpt-4o-realtime-preview',
      url: 'https://api.openai.com/v1/realtime/sessions',
      body: {
        model: 'gpt-4o-realtime-preview',
        voice: 'verse',
        instructions: 'You are Chef Nala, a calm home-cooking assistant. Stay on the recipe and the step in front of the cook. Keep answers short enough to say aloud.',
      },
    },
  ];
  for (const attempt of attempts) {
    try {
      const response = await fetch(attempt.url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(attempt.body),
      });
      const body = await response.json().catch(() => ({}));
      const token = body.value || body.client_secret?.value;
      if (response.ok && typeof token === 'string') return res.json({ token, model: attempt.model });
    } catch (error) {
      // Try the next voice session format.
    }
  }
  res.status(503).json({ error: 'Live voice is not available with the current key.' });
});

// ElevenLabs Text-to-Speech (TTS) Endpoint
app.post('/api/voice/tts', async (req, res) => {
  const { text, voice = 'Rachel', model = 'eleven_monolingual_v1' } = req.body;
  try {
    const response = await axios({
      method: 'POST',
      url: `https://api.elevenlabs.io/v1/text-to-speech/${voice}`,
      headers: {
        'xi-api-key': process.env.ELEVENLABS_API_KEY,
        'Content-Type': 'application/json',
      },
      data: {
        text,
        model_id: model,
      },
      responseType: 'arraybuffer',
    });
    // Return audio as base64 for frontend to play
    const audioBase64 = Buffer.from(response.data, 'binary').toString('base64');
    res.json({ audioBase64 });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ElevenLabs Speech-to-Text (STT) Endpoint
app.post('/api/voice/stt', async (req, res) => {
  // Expects audio file as base64 in req.body.audioBase64
  const { audioBase64, model = 'whisper-1' } = req.body;
  try {
    const audioBuffer = Buffer.from(audioBase64, 'base64');
    const formData = new FormData();
    formData.append('file', audioBuffer, { filename: 'audio.wav', contentType: 'audio/wav' });
    formData.append('model', model);
    const response = await axios.post('https://api.elevenlabs.io/v1/speech-to-text', formData, {
      headers: {
        ...formData.getHeaders(),
        'xi-api-key': process.env.ELEVENLABS_API_KEY,
      },
    });
    res.json({ transcript: response.data.text });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

function liveKitUrl(value) {
  const raw = String(value || '').trim();
  if (raw.startsWith('https://')) return `wss://${raw.slice('https://'.length)}`;
  if (raw.startsWith('http://')) return `ws://${raw.slice('http://'.length)}`;
  return raw;
}

// LiveKit Token Generation Endpoint
app.post('/api/livekit/token', async (req, res) => {
  const { userId, roomName } = req.body;
  
  if (!userId || !roomName) {
    return res.status(400).json({ error: 'Missing userId or roomName' });
  }
  
  try {
    const apiKey = process.env.LIVEKIT_API_KEY;
    const apiSecret = process.env.LIVEKIT_API_SECRET;
    const url = liveKitUrl(process.env.LIVEKIT_URL || process.env.LIVEKIT_WS_URL);
    if (!apiKey || !apiSecret || !url) {
      return res.status(503).json({ error: 'Live video is not configured.' });
    }

    const token = new AccessToken(apiKey, apiSecret, {
      identity: userId,
      name: userId,
      ttl: 60 * 60,
    });
    token.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: true,
      canSubscribe: true,
    });
    const jwt = await token.toJwt();
    res.json({ token: jwt, url });
  } catch (error) {
    console.error('Error generating LiveKit token:', error);
    res.status(500).json({ error: 'Failed to generate token' });
  }
});

function studioSend(res, work) {
  try {
    const body = work();
    persistStudio();
    res.json(body);
  } catch (error) {
    res.status(error.status || 500).json({ error: error.message || 'Could not update the session.' });
  }
}

app.get('/api/library/recipes', (req, res) => {
  creatorSend(res, () => ({
    recipes: visibleRecipes(creatorStore, { personId: String(req.query.personId || ''), name: String(req.query.name || '') }, creatorFollows),
  }));
});

app.get('/api/library/recipes/:id', (req, res) => {
  creatorSend(res, () => ({
    recipe: readVisibleRecipe(creatorStore, req.params.id, { personId: String(req.query.personId || ''), name: String(req.query.name || '') }, creatorFollows),
  }));
});

app.post('/api/library/recipes', (req, res) => {
  creatorSend(res, () => ({ recipe: saveOwnedRecipe(creatorStore, req.body || {}) }));
});

app.post('/api/library/recipes/:id/remove', (req, res) => {
  creatorSend(res, () => removeOwnedRecipe(creatorStore, req.params.id, req.body?.personId));
});

app.post('/api/accounts/register', (req, res) => {
  try {
    const account = registerAccount(accountStore, req.body || {});
    try {
      saveProfile(studioStore, { personId: account.id, name: account.name, username: account.username, bio: '', isPrivate: false });
    } catch (error) {
      accountStore.accounts = accountStore.accounts.filter((item) => item.id !== account.id);
      throw error;
    }
    saveAccounts(accountFile, accountStore);
    persistStudio();
    res.json({ account });
  } catch (error) {
    res.status(error.status || 500).json({ error: error.message || 'Could not create the account.' });
  }
});

app.post('/api/accounts/login', (req, res) => {
  try {
    const account = loginAccount(accountStore, req.body || {});
    if (!(studioStore.profiles || []).some((item) => item.id === account.id)) {
      saveProfile(studioStore, { personId: account.id, name: account.name, username: account.username, bio: '', isPrivate: false });
      persistStudio();
    }
    res.json({ account });
  } catch (error) {
    res.status(error.status || 500).json({ error: error.message || 'Could not sign in.' });
  }
});

app.get('/api/studio/board', (req, res) => {
  studioSend(res, () => ({ cooks: cookBoard(studioStore) }));
});

app.get('/api/studio/people', (req, res) => {
  studioSend(res, () => ({ people: searchProfiles(studioStore, req.query.q, req.query.personId) }));
});

app.get('/api/studio/sessions', (req, res) => {
  studioSend(res, () => ({
    sessions: listSessions(studioStore, req.query),
    following: studioStore.follows.filter((row) => row.followerId === String(req.query.personId || '') && row.status !== 'pending' && row.status !== 'declined').map((row) => row.hostName),
    friends: listFriends(studioStore, req.query.personId),
  }));
});

app.post('/api/studio/sessions', (req, res) => {
  studioSend(res, () => {
    const session = createSession(studioStore, req.body || {});
    const you = session.people[0];
    return { session: presentStudio(studioStore, session.code, { personId: you.id, name: you.name }), you };
  });
});

app.get('/api/studio/sessions/:code', (req, res) => {
  studioSend(res, () => ({ session: presentStudio(studioStore, req.params.code, req.query) }));
});

app.post('/api/studio/sessions/:code/join', (req, res) => {
  studioSend(res, () => {
    const you = joinSession(studioStore, req.params.code, req.body || {});
    return { session: presentStudio(studioStore, req.params.code, { personId: you.id, name: you.name }), you };
  });
});

app.post('/api/studio/sessions/:code/start', (req, res) => {
  studioSend(res, () => {
    startSession(studioStore, req.params.code, req.body.personId);
    return { session: presentStudio(studioStore, req.params.code, req.body) };
  });
});

app.post('/api/studio/sessions/:code/end', (req, res) => {
  studioSend(res, () => {
    endSession(studioStore, req.params.code, req.body.personId);
    return { session: presentStudio(studioStore, req.params.code, req.body) };
  });
});

app.post('/api/studio/sessions/:code/comments', (req, res) => {
  studioSend(res, () => {
    addComment(studioStore, req.params.code, req.body || {});
    return { session: presentStudio(studioStore, req.params.code, req.body) };
  });
});

app.post('/api/studio/sessions/:code/questions', (req, res) => {
  studioSend(res, () => {
    addQuestion(studioStore, req.params.code, req.body || {});
    return { session: presentStudio(studioStore, req.params.code, req.body) };
  });
});

app.post('/api/studio/sessions/:code/pin', (req, res) => {
  studioSend(res, () => {
    pinQuestion(studioStore, req.params.code, req.body.personId, req.body.questionId);
    return { session: presentStudio(studioStore, req.params.code, req.body) };
  });
});

app.post('/api/studio/sessions/:code/hide', (req, res) => {
  studioSend(res, () => {
    hideMessage(studioStore, req.params.code, req.body.personId, req.body.messageId);
    return { session: presentStudio(studioStore, req.params.code, req.body) };
  });
});

app.post('/api/studio/sessions/:code/block', (req, res) => {
  studioSend(res, () => {
    blockPerson(studioStore, req.params.code, req.body.personId, req.body.name);
    return { session: presentStudio(studioStore, req.params.code, req.body) };
  });
});

app.post('/api/studio/sessions/:code/stage/request', (req, res) => {
  studioSend(res, () => {
    requestStage(studioStore, req.params.code, req.body.personId);
    return { session: presentStudio(studioStore, req.params.code, req.body) };
  });
});

app.post('/api/studio/sessions/:code/stage/review', (req, res) => {
  studioSend(res, () => {
    reviewStage(studioStore, req.params.code, req.body.personId, req.body.targetId, req.body.decision);
    return { session: presentStudio(studioStore, req.params.code, req.body) };
  });
});

app.post('/api/studio/sessions/:code/stage/join', (req, res) => {
  studioSend(res, () => {
    joinStage(studioStore, req.params.code, req.body.personId);
    return { session: presentStudio(studioStore, req.params.code, req.body) };
  });
});

app.post('/api/studio/sessions/:code/stage/leave', (req, res) => {
  studioSend(res, () => {
    leaveStage(studioStore, req.params.code, req.body.personId);
    return { session: presentStudio(studioStore, req.params.code, req.body) };
  });
});

app.post('/api/studio/sessions/:code/invite', (req, res) => {
  studioSend(res, () => {
    invitePerson(studioStore, req.params.code, req.body.personId, req.body.name, req.body.role);
    return { session: presentStudio(studioStore, req.params.code, req.body) };
  });
});

app.post('/api/studio/sessions/:code/invite/accept', (req, res) => {
  studioSend(res, () => {
    const you = acceptInvite(studioStore, req.params.code, req.body || {});
    return { session: presentStudio(studioStore, req.params.code, { personId: you.id, name: you.name }), you };
  });
});

app.post('/api/studio/sessions/:code/step', (req, res) => {
  studioSend(res, () => {
    setStep(studioStore, req.params.code, req.body.personId, Number(req.body.step));
    return { session: presentStudio(studioStore, req.params.code, req.body) };
  });
});

app.post('/api/studio/sessions/:code/pace', (req, res) => {
  studioSend(res, () => {
    setPace(studioStore, req.params.code, req.body.personId, Number(req.body.step));
    return { session: presentStudio(studioStore, req.params.code, req.body) };
  });
});

app.post('/api/studio/sessions/:code/timer', (req, res) => {
  studioSend(res, () => {
    setTimer(studioStore, req.params.code, req.body.personId, Number(req.body.minutes), req.body.label || req.body.id || '');
    return { session: presentStudio(studioStore, req.params.code, req.body) };
  });
});

app.post('/api/studio/sessions/:code/follow-host', (req, res) => {
  studioSend(res, () => {
    setFollow(studioStore, req.params.code, req.body.personId, req.body.on === true);
    return { session: presentStudio(studioStore, req.params.code, req.body) };
  });
});

app.post('/api/studio/sessions/:code/ingredients', (req, res) => {
  studioSend(res, () => {
    toggleIngredient(studioStore, req.params.code, req.body.personId, req.body.name);
    return { session: presentStudio(studioStore, req.params.code, req.body) };
  });
});

app.post('/api/studio/sessions/:code/rsvp', (req, res) => {
  studioSend(res, () => {
    rsvp(studioStore, req.params.code, req.body || {}, req.body.on !== false);
    return { session: presentStudio(studioStore, req.params.code, req.body) };
  });
});

app.post('/api/studio/follow', (req, res) => {
  studioSend(res, () => followHost(studioStore, req.body || {}, req.body.on !== false));
});

app.post('/api/studio/contacts', (req, res) => {
  studioSend(res, () => ({ people: matchContacts(studioStore, req.body || {}) }));
});

app.get('/api/studio/inbox', (req, res) => {
  studioSend(res, () => inbox(studioStore, req.query));
});

app.post('/api/studio/profile', (req, res) => {
  studioSend(res, () => ({ profile: saveProfile(studioStore, req.body || {}) }));
});

app.get('/api/studio/profile/:username', (req, res) => {
  studioSend(res, () => ({ profile: profileFor(studioStore, req.params.username, String(req.query.personId || '')) }));
});

app.post('/api/studio/follow/review', (req, res) => {
  studioSend(res, () => ({ follow: reviewFollow(studioStore, req.body.personId, req.body.followerId, req.body.accept === true) }));
});

app.post('/api/studio/sessions/:code/update', (req, res) => {
  studioSend(res, () => {
    updateSession(studioStore, req.params.code, req.body || {});
    return { session: presentStudio(studioStore, req.params.code, req.body) };
  });
});

app.post('/api/studio/sessions/:code/cancel', (req, res) => {
  studioSend(res, () => {
    cancelSession(studioStore, req.params.code, req.body.personId);
    return { ok: true };
  });
});

app.post('/api/studio/sessions/:code/leave', (req, res) => {
  studioSend(res, () => {
    leaveSession(studioStore, req.params.code, req.body.personId);
    return { session: presentStudio(studioStore, req.params.code, req.body) };
  });
});

app.post('/api/studio/sessions/:code/react', (req, res) => {
  studioSend(res, () => {
    reactToComment(studioStore, req.params.code, req.body.personId, req.body.commentId, req.body.emoji);
    return { session: presentStudio(studioStore, req.params.code, req.body) };
  });
});

app.post('/api/studio/sessions/:code/report', (req, res) => {
  studioSend(res, () => {
    reportMessage(studioStore, req.params.code, req.body.personId, req.body.messageId, req.body.reason);
    return { session: presentStudio(studioStore, req.params.code, req.body) };
  });
});

app.post('/api/studio/sessions/:code/rate', (req, res) => {
  studioSend(res, () => {
    rateSession(studioStore, req.params.code, req.body.personId, req.body.stars, req.body.note);
    return { session: presentStudio(studioStore, req.params.code, req.body) };
  });
});

app.post('/api/studio/:code/media', async (req, res) => {
  try {
    const grant = mediaGrant(studioStore, req.params.code, req.body || {});
    const apiKey = process.env.LIVEKIT_API_KEY;
    const apiSecret = process.env.LIVEKIT_API_SECRET;
    const url = liveKitUrl(process.env.LIVEKIT_URL || process.env.LIVEKIT_WS_URL);
    if (!apiKey || !apiSecret || !url) return res.status(503).json({ error: 'Live video is not configured.' });
    const token = new AccessToken(apiKey, apiSecret, {
      identity: grant.identity,
      name: grant.name || grant.identity,
      ttl: 60 * 60,
    });
    token.addGrant({
      roomJoin: true,
      room: `studio-${String(req.params.code || '').toUpperCase()}`,
      canPublish: grant.publish === true,
      canSubscribe: true,
      canPublishData: false,
    });
    const jwt = await token.toJwt();
    res.json({ token: jwt, url, publish: grant.publish === true });
  } catch (error) {
    res.status(error.status || 500).json({ error: error.message || 'Live video is not available.' });
  }
});

const follows = [
  { follower: 'Mina Park', following: 'Sam' },
  { follower: 'Ama Mensah', following: 'Sam' },
  { follower: 'Lucas Ferreira', following: 'Sam' },
  { follower: 'Sam', following: 'Kwame Boateng' },
];

function circleFor(name) {
  const key = String(name || '').trim().toLowerCase();
  const followers = follows.filter((row) => row.following.toLowerCase() === key).map((row) => row.follower);
  const following = follows.filter((row) => row.follower.toLowerCase() === key).map((row) => row.following);
  return { name, followers, following, followerCount: followers.length, followingCount: following.length };
}

function feedAuthor(personId) {
  const profile = (studioStore.profiles || []).find((item) => item.id === String(personId || ''));
  if (!profile?.username) {
    const error = new Error('Create an account from Profile before posting.');
    error.status = 403;
    throw error;
  }
  return profile;
}

function feedSend(res, work) {
  try {
    res.json(work());
  } catch (error) {
    res.status(error.status || 500).json({ error: error.message || 'The feed could not be updated.' });
  }
}

app.get('/api/feed', (req, res) => {
  feedSend(res, () => ({
    posts: feed.list({ personId: req.query.personId, name: req.query.name, username: req.query.username }, String(req.query.lane || 'foryou')).map((post) => withFollow(post, req.query.personId)),
  }));
});

app.post('/api/feed', (req, res) => {
  feedSend(res, () => ({ post: feed.create(feedAuthor(req.body.personId), req.body) }));
});

app.post('/api/feed/:id/like', (req, res) => {
  feedSend(res, () => ({ post: feed.like(req.params.id, feedAuthor(req.body.personId)) }));
});

app.post('/api/feed/:id/comments', (req, res) => {
  feedSend(res, () => {
    const profile = feedAuthor(req.body.personId);
    return { post: feed.comment(req.params.id, profile, req.body.text) };
  });
});

app.post('/api/feed/:id/report', (req, res) => {
  feedSend(res, () => feed.report(req.params.id, feedAuthor(req.body.personId)));
});

app.delete('/api/feed/:id', (req, res) => {
  feedSend(res, () => feed.remove(req.params.id, feedAuthor(req.body.personId)));
});

// Social Features Endpoints (mock)
app.post('/api/social/like', (req, res) => res.json({ success: true }));
app.post('/api/social/comment', (req, res) => res.json({ success: true, commentId: 'mock-comment-id' }));
app.get('/api/social/circle', (req, res) => res.json(circleFor(req.query.name || 'Sam')));
app.post('/api/social/follow', (req, res) => {
  const following = String(req.body.userId || req.body.name || '').trim();
  const follower = String(req.body.from || 'Sam').trim();
  if (!following) return res.status(400).json({ error: 'Name someone to follow.' });
  const already = follows.some((row) => row.follower.toLowerCase() === follower.toLowerCase() && row.following.toLowerCase() === following.toLowerCase());
  if (!already && follower.toLowerCase() !== following.toLowerCase()) follows.push({ follower, following });
  res.json({ success: true, already, ...circleFor(following) });
});
app.get('/api/social/notifications', (req, res) => res.json({ notifications }));
app.get('/api/social/achievements', (req, res) => res.json({ achievements: badges }));
app.get('/api/social/leaderboard', (req, res) => res.json({ leaderboard }));

// In-memory storage for cookbook
let cookbookFolders = [];
let cookbookRecipes = [];

// Folders API
app.get('/api/cookbook/folders', (req, res) => {
  res.json({ folders: cookbookFolders });
});

app.post('/api/cookbook/folders', (req, res) => {
  const { name, icon, color } = req.body;
  const folder = { id: Date.now().toString(), name, icon, color };
  cookbookFolders.push(folder);
  res.json({ folder });
});

app.put('/api/cookbook/folders/:id', (req, res) => {
  const { id } = req.params;
  const { name, icon, color } = req.body;
  const folder = cookbookFolders.find(f => f.id === id);
  if (!folder) return res.status(404).json({ error: 'Folder not found' });
  folder.name = name ?? folder.name;
  folder.icon = icon ?? folder.icon;
  folder.color = color ?? folder.color;
  res.json({ folder });
});

app.delete('/api/cookbook/folders/:id', (req, res) => {
  const { id } = req.params;
  cookbookFolders = cookbookFolders.filter(f => f.id !== id);
  cookbookRecipes = cookbookRecipes.filter(r => r.folderId !== id);
  res.json({ success: true });
});

// Recipes API
app.get('/api/cookbook/folders/:id/recipes', (req, res) => {
  const { id } = req.params;
  const recipes = cookbookRecipes.filter(r => r.folderId === id);
  res.json({ recipes });
});

app.post('/api/cookbook/folders/:id/recipes', (req, res) => {
  const { id } = req.params;
  const { title, description, ingredients, steps, tags, images } = req.body;
  const recipe = { id: Date.now().toString(), folderId: id, title, description, ingredients, steps, tags, images, ...req.body };
  cookbookRecipes.push(recipe);
  res.json({ recipe });
});

app.put('/api/cookbook/recipes/:id', (req, res) => {
  const { id } = req.params;
  const { title, description, ingredients, steps, tags, images } = req.body;
  const recipe = cookbookRecipes.find(r => r.id === id);
  if (!recipe) return res.status(404).json({ error: 'Recipe not found' });
  recipe.title = title ?? recipe.title;
  recipe.description = description ?? recipe.description;
  recipe.ingredients = ingredients ?? recipe.ingredients;
  recipe.steps = steps ?? recipe.steps;
  recipe.tags = tags ?? recipe.tags;
  recipe.images = images ?? recipe.images;
  res.json({ recipe });
});

app.delete('/api/cookbook/recipes/:id', (req, res) => {
  const { id } = req.params;
  cookbookRecipes = cookbookRecipes.filter(r => r.id !== id);
  res.json({ success: true });
});

// Root route
app.get('/', (req, res) => {
  res.json({ message: 'ChefBuddy API Server is running!' });
});

// Socket.IO connection handler
io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);

  // Handle recipe search
  socket.on('searchRecipes', async ({ query }) => {
    console.log('Searching recipes for:', query);
    try {
      socket.emit('status', { message: 'Searching for recipes...' });
      
      let recipes;
      
      // Check if OpenAI API key is available
      if (!process.env.OPENAI_API_KEY || process.env.OPENAI_API_KEY === 'your_openai_api_key_here') {
        console.log('Using mock recipes (OpenAI API key not configured)');
        
        // Mock recipes for testing
        recipes = [
          {
            title: `Delicious ${query.charAt(0).toUpperCase() + query.slice(1)}`,
            description: `A wonderful and flavorful ${query} recipe that's perfect for any occasion.`,
            ingredients: [
              { name: "Main ingredient", amount: "2", unit: "cups", optional: false, substitution: "Can substitute with similar ingredient" },
              { name: "Onions", amount: "1", unit: "medium", optional: false, substitution: "Shallots work too" },
              { name: "Garlic", amount: "3", unit: "cloves", optional: false, substitution: "Garlic powder" },
              { name: "Salt", amount: "1", unit: "tsp", optional: false, substitution: "Sea salt" },
              { name: "Black pepper", amount: "1/2", unit: "tsp", optional: true, substitution: "White pepper" }
            ],
            steps: [
              "Prepare all ingredients by washing and chopping as needed.",
              "Heat oil in a large pan over medium heat.",
              "Add onions and cook until translucent, about 5 minutes.",
              "Add garlic and cook for another minute until fragrant.",
              "Add main ingredients and seasonings.",
              "Cook according to recipe requirements, stirring occasionally.",
              "Taste and adjust seasoning as needed.",
              "Serve hot and enjoy!"
            ],
            prep_time: "15 min",
            cook_time: "25 min", 
            total_time: "40 min",
            servings: "4 servings",
            tips: [
              "Fresh ingredients always taste better",
              "Don't rush the cooking process",
              "Taste and adjust seasonings throughout cooking"
            ]
          },
          {
            title: `Easy ${query.charAt(0).toUpperCase() + query.slice(1)} Bowl`,
            description: `A quick and healthy ${query} bowl that's perfect for busy weeknights.`,
            ingredients: [
              { name: "Base ingredient", amount: "1", unit: "cup", optional: false, substitution: "Rice or quinoa" },
              { name: "Protein", amount: "200", unit: "g", optional: false, substitution: "Tofu or beans" },
              { name: "Vegetables", amount: "2", unit: "cups", optional: false, substitution: "Any seasonal veggies" },
              { name: "Sauce", amount: "3", unit: "tbsp", optional: false, substitution: "Homemade dressing" }
            ],
            steps: [
              "Cook base ingredient according to package instructions.",
              "Prepare protein by seasoning and cooking until done.",
              "Steam or sauté vegetables until tender-crisp.",
              "Arrange all components in a bowl.",
              "Drizzle with sauce and serve immediately."
            ],
            prep_time: "10 min",
            cook_time: "20 min",
            total_time: "30 min", 
            servings: "2 servings",
            tips: [
              "Prep ingredients ahead for quick assembly",
              "Mix and match vegetables based on preference"
            ]
          }
        ];
      } else {
        // Use OpenAI for real recipe generation
        const prompt = `
          Return ONLY a valid JSON array of 4 recipes related to "${query}".
          Each recipe must have:
          - title (string)
          - description (string, 1-2 sentences about the dish)
          - ingredients (array of objects: { name, amount, unit, optional, substitution })
          - steps (array of strings, each step detailed and beginner-friendly)
          - prep_time (string)
          - cook_time (string)
          - total_time (string)
          - servings (string)
          - tips (array of strings)
          Make steps detailed and beginner-friendly. Include all ingredients and possible substitutions.
        `;

        const response = await openai.chat.completions.create({
          model: 'gpt-4o-mini',
          messages: [{ role: 'user', content: prompt }],
          max_tokens: 4000,
          temperature: 0.7,
        });

        const recipesRaw = response.choices[0].message.content;
        recipes = safeJsonParse(recipesRaw);
      }

      if (!Array.isArray(recipes) || recipes.length === 0) {
        socket.emit('error', 'No recipes found');
        return;
      }

      socket.emit('status', { message: 'Checking the photo library...' });

      for (const recipe of recipes) {
        const photo = photos.attach(recipe);
        recipe.image = photo.url;
        recipe.imageId = photo.id;
        recipe.imageSource = photo.source;
        recipe.imageStatus = photo.status;
        socket.emit('recipe', recipe);
      }
      
      socket.emit('done');
    } catch (error) {
      console.error('Search error:', error);
      socket.emit('error', 'Failed to search recipes');
    }
  });

  // Handle cooking session events
  socket.on('join-session', ({ sessionId, userId, userName, role }) => {
    socket.join(sessionId);
    const session = liveSessions.get(sessionId);
    if (session) socket.emit('session', presentSession(session));
    socket.to(sessionId).emit('user-joined', { userId, userName, role });
    console.log(`User ${userName} joined session ${sessionId} as ${role}`);
  });

  socket.on('leave-session', ({ sessionId, userId }) => {
    socket.leave(sessionId);
    socket.to(sessionId).emit('user-left', { userId });
  });

  socket.on('cooking-comment', ({ sessionId, comment, userId, userName }) => {
    socket.to(sessionId).emit('new-comment', { comment, userId, userName, timestamp: Date.now() });
  });

  socket.on('step-update', ({ sessionId, stepIndex, userId }) => {
    socket.to(sessionId).emit('step-updated', { stepIndex, userId });
  });

  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
  });
});

const PORT = process.env.PORT || 5555;
if (!process.env.VERCEL) {
  server.listen(PORT, () => {
    console.log(`Backend server running on port ${PORT}`);
  });
}

export default app; 