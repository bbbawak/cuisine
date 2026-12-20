import { readJsonStore, writeJsonStore } from './durable-store.js';
import fs from 'fs';

export const STAGE_CAP = 4;

export function problem(status, error) {
  const err = new Error(error);
  err.status = status;
  return err;
}

export function createStudio() {
  return { sessions: [], follows: [], profiles: [], notices: [], messages: [], shelves: {} };
}

export function loadStudio(file) {
  try {
    const parsed = readJsonStore(file);
    return {
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      follows: Array.isArray(parsed.follows) ? parsed.follows : [],
      profiles: Array.isArray(parsed.profiles) ? parsed.profiles : [],
      notices: Array.isArray(parsed.notices) ? parsed.notices : [],
      messages: Array.isArray(parsed.messages) ? parsed.messages : [],
      shelves: parsed.shelves && typeof parsed.shelves === 'object' ? parsed.shelves : {},
    };
  } catch {
    return createStudio();
  }
}

export function saveStudio(file, store) {
  if (writeJsonStore(file, { sessions: store.sessions, follows: store.follows, profiles: store.profiles || [], notices: store.notices || [], messages: store.messages || [], shelves: store.shelves || {} })) return;
  fs.writeFileSync(file, JSON.stringify({
    sessions: store.sessions.slice(0, 80),
    follows: store.follows.slice(-500),
    profiles: store.profiles || [],
    notices: (store.notices || []).slice(0, 200),
    messages: (store.messages || []).slice(0, 400),
    shelves: store.shelves || {},
  }));
}

function liveCode(store) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i += 1) code += alphabet[Math.floor(Math.random() * alphabet.length)];
  return store.sessions.some((item) => item.code === code) ? liveCode(store) : code;
}

function person(id, name, role) {
  return {
    id: String(id),
    name: String(name || '').trim().slice(0, 40),
    role,
    pace: 0,
    timerEndsAt: 0,
    followHost: false,
    checked: [],
    timers: [],
    onStage: false,
    moderate: role === 'host',
  };
}

function must(store, code) {
  const session = store.sessions.find((item) => item.code === String(code || '').toUpperCase());
  if (!session || session.status === 'canceled') throw problem(404, 'That session is not open.');
  return session;
}

function blocked(session, personId, name = '') {
  const id = String(personId || '');
  if (id && (session.blockedIds || []).includes(id)) return true;
  const known = (session.people || []).find(item => item.id === id);
  // Retain old restrictions without resolving an invitation from a display name.
  return (session.blocks || []).some(value => sameName(value, name) || (known && sameName(value, known.name)));
}

function member(session, personId) {
  if (blocked(session, personId)) throw problem(403, 'The host has blocked this account.');
  return session.people.find((item) => item.id === String(personId || ''));
}

function inviteMatches(invite, personId) {
  // Name-only legacy invitations must be reissued by the host. Names are not account identifiers.
  return Boolean(personId && invite.personId && invite.personId === String(personId));
}

function sameName(a, b) {
  return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
}

export function phoneDigits(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return '';
  return digits.length > 10 ? digits.slice(-10) : digits;
}

function followsHost(store, followerName, hostName, followerId = '', hostId = '') {
  return (Array.isArray(store.follows) ? store.follows : []).some((row) => {
    if (!row || row.status !== 'accepted') return false;
    const person = Boolean(followerId && row.followerId === followerId);
    const host = Boolean(hostId && row.hostId === hostId);
    return person && host;
  });
}

function profileOfHost(store, row) {
  return (store.profiles || []).find((item) => (row.hostId && item.id === row.hostId) || (!row.hostId && sameName(item.name, row.hostName)));
}

function rowForProfile(row, profile) {
  if (row.hostId) return row.hostId === profile.id;
  return sameName(row.hostName, profile.name);
}

export function notify(store, personId, text, code, extra = {}) {
  if (!personId) return;
  store.notices = store.notices || [];
  if(extra.key&&store.notices.some(notice=>notice.key===extra.key))return;
  store.notices.unshift({
    key:extra.key||'',postId:extra.postId||'',
    id: `${Date.now()}-${personId}-${Math.random().toString(36).slice(2, 6)}`,
    personId: String(personId),
    personName: extra.personName || '',
    text,
    code: code || '',
    kind: extra.kind || '',
    startsAt: extra.startsAt || '',
    at: Date.now(),
  });
  store.notices = store.notices.slice(0, 200);
}

/** Private community messages between signed-in Cuisine users (friend / follow graph). */
export function sendCommunityMessage(store, { fromId, fromName, toId, toName, body, requestId }) {
  const text = String(body || '').trim().slice(0, 280);
  const sender = String(fromId || '').trim();
  const recipient = String(toId || '').trim();
  if (!sender || !recipient) throw problem(400, 'Sender and recipient are required.');
  if (!text) throw problem(400, 'Write a short message first.');
  if (sender === recipient) throw problem(400, 'Pick someone else to message.');
  store.messages = Array.isArray(store.messages) ? store.messages : [];
  const earlier = requestId && store.messages.find(row => row.fromId === sender && row.requestId === requestId);
  if (earlier) {
    if (earlier.toId !== recipient || earlier.body !== text) throw problem(409, 'Prepare a new draft before changing the recipient or text.');
    return earlier;
  }
  const row = {
    ...(requestId ? { requestId } : {}),
    id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    fromId: sender,
    fromName: String(fromName || '').slice(0, 40),
    toId: recipient,
    toName: String(toName || '').slice(0, 40),
    body: text,
    at: Date.now(),
    read: false,
  };
  store.messages.unshift(row);
  store.messages = store.messages.slice(0, 400);
  notify(store, recipient, `${row.fromName || 'Someone'}: ${text}`, '', {
    kind: 'message',
    personName: row.fromName,
    key: `msg-${row.id}`,
  });
  return row;
}

export function listCommunityMessages(store, personId, { withId } = {}) {
  const you = String(personId || '').trim();
  if (!you) return [];
  return (store.messages || [])
    .filter((row) => {
      if (row.toId !== you && row.fromId !== you) return false;
      if (withId) return row.toId === withId || row.fromId === withId;
      return true;
    })
    .slice(0, 80);
}

function tellFollowers(store, session, kind) {
  const text = kind === 'live'
    ? `${session.hostName} is live: ${session.title}`
    : `${session.hostName} scheduled a cook: ${session.title}`;
  (store.follows || []).filter((row) => row.status === 'accepted' && (row.hostId ? row.hostId === session.hostId : sameName(row.hostName, session.hostName))).forEach((row) => {
    if (row.followerId === session.hostId || sameName(row.followerName, session.hostName)) return;
    const profile = (store.profiles || []).find((item) => item.id === row.followerId);
    if (profile && profile.notifyLive === false) return;
    notify(store, row.followerId, text, session.code, { personName: row.followerName, kind, startsAt: session.startsAt || '' });
  });
}

function invited(session, personId) {
  return (session.invites || []).some((row) => inviteMatches(row, personId) && row.status !== 'declined');
}

function viewerOf(input) {
  const personId = String(input?.personId || '').trim();
  const name = String(input?.name || '').trim();
  if (!personId && !name) return null;
  return { personId, name };
}

function canSee(store, session, viewer) {
  if (viewer && blocked(session, viewer.personId, viewer.name)) return false;
  if (session.visibility === 'public') return true;
  if (!viewer) return false;
  if (session.hostId ? session.hostId === viewer.personId : sameName(session.hostName, viewer.name)) return true;
  if (member(session, viewer.personId)) return true;
  if (invited(session, viewer.personId)) return true;
  if (session.visibility === 'followers' && followsHost(store, viewer.name, session.hostName, viewer.personId, session.hostId)) return true;
  return false;
}

function canModerate(session, you) {
  if (!you) return false;
  if (you.role === 'host' || you.role === 'moderator') return true;
  return you.role === 'cohost' && you.moderate === true;
}

function card(session) {
  return {
    code: session.code,
    title: session.title,
    description: session.description,
    recipeId: session.recipeId,
    cuisine: session.cuisine,
    language: session.language,
    hostId: session.hostId,
    hostName: session.hostName,
    visibility: session.visibility,
    status: session.status,
    startsAt: session.startsAt,
    endedAt: session.endedAt,
    chat: session.chat !== false,
    stageOpen: session.stageOpen !== false,
    recording: false,
    stageCap: session.stageCap === 2 ? 2 : 4,
    guestsCanInvite: session.guestsCanInvite === true,
    duration: session.duration || 60,
    here: session.status === 'live' ? session.people.length : 0,
    onStage: session.people.filter((item) => item.onStage).map((item) => ({ name: item.name, role: item.role })),
    cohosts: session.people.filter((item) => item.role === 'cohost').map((item) => item.name),
  };
}

export function present(store, code, input) {
  const session = must(store, code);
  const viewer = viewerOf(input);
  if (!canSee(store, session, viewer)) throw problem(403, 'This session is not open to you.');
  const you = viewer ? member(session, viewer.personId) : null;
  const staff = canModerate(session, you) || you?.role === 'host';
  return {
    ...card(session),
    step: session.step,
    people: session.people.map((item) => ({
      id: item.id,
      name: item.name,
      role: item.role,
      pace: item.pace,
      timerEndsAt: item.timerEndsAt || 0,
      followHost: item.id === you?.id ? item.followHost === true : false,
      checked: item.id === you?.id ? (item.checked || []) : [],
      timers: item.id === you?.id ? (item.timers || []) : [],
      onStage: item.onStage,
    })),
    comments: session.comments.filter((item) => !item.hidden || staff).slice(-80),
    questions: session.questions.filter((item) => !item.hidden || staff).slice(-40),
    stageRequests: staff
      ? session.stageRequests.filter((item) => item.status === 'pending')
      : session.stageRequests.filter((item) => item.personId === you?.id),
    invites: staff ? session.invites : (session.invites || []).filter((item) => inviteMatches(item, viewer?.personId)),
    rsvpCount: session.rsvps.length,
    youRsvp: Boolean(viewer && session.rsvps.some((item) => item.personId === viewer.personId)),
    attendance: session.joined.length,
    ratingCount: (session.ratings || []).length,
    ratingAverage: (session.ratings || []).length
      ? Math.round(((session.ratings.reduce((sum, row) => sum + row.stars, 0) / session.ratings.length) * 10)) / 10
      : 0,
    yourStars: (session.ratings || []).find((row) => row.personId === you?.id)?.stars || 0,
    reports: staff ? (session.reports || []).slice(-20) : [],
    related: store.sessions
      .filter((item) => item.code !== session.code && item.cuisine === session.cuisine && item.visibility === 'public' && (item.status === 'live' || item.status === 'scheduled'))
      .slice(0, 4)
      .map(card),
    guide: session.guide || null,
  };
}

function cleanGuide(guide) {
  if (!guide || typeof guide !== 'object') return null;
  const title = String(guide.title || '').trim().slice(0, 80);
  const ingredients = (Array.isArray(guide.ingredients) ? guide.ingredients : []).slice(0, 24).map((item) => ({
    name: String(item?.name || '').trim().slice(0, 40),
    amount: String(item?.amount || '').trim().slice(0, 12),
    unit: String(item?.unit || '').trim().slice(0, 16),
  })).filter((item) => item.name && item.amount);
  const steps = (Array.isArray(guide.steps) ? guide.steps : []).map((step) => String(step || '').trim().slice(0, 400)).filter((step) => step.length >= 20).slice(0, 12);
  if (!title || !ingredients.length || !steps.length) return null;
  return { title, servings: Math.min(24, Math.max(1, Number(guide.servings) || 4)), ingredients, steps };
}

export function listSessions(store, input) {
  const viewer = viewerOf(input);
  return (Array.isArray(store.sessions) ? store.sessions : [])
    .filter((session) => session && Array.isArray(session.people) && session.status !== 'canceled' && (session.status !== 'draft' || viewer?.personId === session.hostId) && canSee(store, session, viewer))
    .map(card);
}

export function createSession(store, input) {
  const title = String(input.title || '').trim().slice(0, 80);
  const hostName = String(input.hostName || '').trim().slice(0, 40);
  const hostId = String(input.hostId || '').trim();
  const guide = cleanGuide(input.guide);
  const recipeId = String(input.recipeId || '').trim() || (guide ? 'library' : '');
  if (!title) throw problem(400, 'Add a title.');
  if (!hostName || !hostId) throw problem(400, 'Add a display name.');
  if (!recipeId) throw problem(400, 'Choose a recipe.');
  if (input.adult !== true || input.conduct !== true) {
    throw problem(400, 'Confirm you are 18 or older and will keep this about cooking.');
  }
  const visibility = ['public', 'followers', 'invite'].includes(input.visibility) ? input.visibility : 'public';
  const draft = input.draft === true;
  const goLive = input.goLive === true && !draft;
  let startsAt = null;
  if (!goLive && !draft) {
    const when = Date.parse(input.startsAt);
    if (!Number.isFinite(when)) throw problem(400, 'Choose a date and time, or go live now.');
    startsAt = new Date(when).toISOString();
  }
  const minutes = Number(input.duration);
  const host = person(hostId, hostName, 'host');
  host.onStage = goLive;
  const session = {
    code: liveCode(store),
    title,
    description: String(input.description || '').trim().slice(0, 280),
    recipeId,
    guide,
    cuisine: String(input.cuisine || '').slice(0, 40),
    language: String(input.language || 'English').slice(0, 40) || 'English',
    hostId,
    hostName,
    visibility,
    status: draft ? 'draft' : goLive ? 'live' : 'scheduled',
    startsAt,
    duration: Number.isFinite(minutes) && minutes >= 15 && minutes <= 180 ? minutes : 60,
    endedAt: null,
    chat: input.chat !== false,
    stageOpen: input.stageOpen !== false,
    recording: false,
    stageCap: Number(input.stageCap) === 2 ? 2 : 4,
    guestsCanInvite: input.guestsCanInvite === true,
    step: 0,
    progress: {},
    people: [host],
    invites: [],
    comments: [],
    questions: [],
    stageRequests: [],
    rsvps: [],
    blocks: [],
    blockedIds: [],
    ratings: [],
    reports: [],
    joined: [hostId],
    lastCommentAt: {},
  };
  store.sessions.unshift(session);
  store.sessions = store.sessions.slice(0, 80);
  if (session.status === 'live') tellFollowers(store, session, 'live');
  if (session.status === 'scheduled') tellFollowers(store, session, 'scheduled');
  return session;
}

function requireAdult(input) {
  if (input.adult !== true) throw problem(400, 'Sessions are for adults 18 and older.');
  if (input.conduct !== true) throw problem(400, 'Agree to keep the session about cooking.');
  const name = String(input.name || '').trim().slice(0, 40);
  const personId = String(input.personId || '').trim();
  if (!name || !personId) throw problem(400, 'Add a display name. Not your legal name.');
  return { name, personId };
}

export function joinSession(store, code, input) {
  const session = must(store, code);
  if (session.status === 'draft') throw problem(400, 'The host has not published this session.');
  if (session.status === 'ended') throw problem(400, 'This session has ended.');
  const { name, personId } = requireAdult(input);
  if (blocked(session, personId, name)) throw problem(403, 'The host has blocked this account.');
  const viewer = { personId, name };
  if (!canSee(store, session, viewer) && !sameName(session.hostName, name)) {
    throw problem(403, session.visibility === 'invite' ? 'This session is invite only.' : 'This session is for followers of the host.');
  }
  if (session.visibility !== 'public' && !canSee(store, session, viewer)) {
    throw problem(403, 'This session is not open to you.');
  }
  let you = member(session, personId);
  const invite = (session.invites || []).find((item) => inviteMatches(item, personId) && item.status === 'invited');
  if (!you) {
    you = person(personId, name, invite ? invite.role : 'viewer');
    restoreProgress(session, you);
    session.people.push(you);
    if (!session.joined.includes(personId)) session.joined.push(personId);
  } else if (invite && you.role === 'viewer') {
    you.role = invite.role;
  }
  if (invite) {
    invite.status = 'accepted';
    you.role = invite.role;
    you.moderate = invite.role === 'moderator';
    you.onStage = false;
  }
  return you;
}

export function startSession(store, code, personId) {
  const session = must(store, code);
  const you = member(session, personId);
  if (!you || you.role !== 'host') throw problem(403, 'Only the host can start the session.');
  if (session.status === 'ended') throw problem(400, 'This session has ended.');
  session.status = 'live';
  you.onStage = true;
  tellFollowers(store, session, 'live');
  return session;
}

export function endSession(store, code, personId) {
  const session = must(store, code);
  const you = member(session, personId);
  if (!you || you.role !== 'host') throw problem(403, 'Only the host can end the session.');
  session.status = 'ended';
  session.endedAt = new Date().toISOString();
  session.recording = false;
  session.people.forEach((item) => {
    item.onStage = false;
  });
  return session;
}

function assertChat(session, you, text) {
  if (!you) throw problem(404, 'Join the session before commenting.');
  if (session.chat === false) throw problem(403, 'The host turned comments off.');
  if (blocked(session, you.id, you.name)) throw problem(403, 'The host has blocked this account.');
  const clean = String(text || '').trim();
  if (!clean) throw problem(400, 'Write a comment about the cooking.');
  if (!aboutCooking(clean)) throw problem(400, 'Keep comments about the recipe. No links, phone numbers, or addresses.');
  const last = session.lastCommentAt[you.id] || 0;
  if (Date.now() - last < 2000) throw problem(429, 'Wait a moment before another comment.');
  session.lastCommentAt[you.id] = Date.now();
  return clean.slice(0, 280);
}

export function aboutCooking(text) {
  const value = String(text || '').trim();
  if (!value) return true;
  const lower = value.toLowerCase();
  if (/https?:|www\.|@|\bwhatsapp\b|\btelegram\b|\bvenmo\b|\bpaypal\b|\bcash ?app\b|\bmy address\b|\bphone number\b/.test(lower)) return false;
  if (/\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b/.test(value)) return false;
  if (/\b[\w.+-]+@[\w.-]+\.\w{2,}\b/.test(value)) return false;
  return true;
}

export function addComment(store, code, input) {
  const session = must(store, code);
  const you = member(session, input.personId);
  const text = assertChat(session, you, input.text);
  const row = { id: `${Date.now()}-${you.id}`, name: you.name, personId: you.id, text, hidden: false, at: Date.now(), reactions: [] };
  session.comments.push(row);
  return row;
}

export function addQuestion(store, code, input) {
  const session = must(store, code);
  const you = member(session, input.personId);
  const text = assertChat(session, you, input.text);
  const row = { id: `q-${Date.now()}-${you.id}`, name: you.name, personId: you.id, text, hidden: false, pinned: false, at: Date.now() };
  session.questions.push(row);
  return row;
}

export function pinQuestion(store, code, personId, questionId) {
  const session = must(store, code);
  const you = member(session, personId);
  if (!you || you.role !== 'host') throw problem(403, 'Only the host can pin a question.');
  session.questions.forEach((item) => {
    item.pinned = item.id === questionId;
  });
  if (!session.questions.some((item) => item.id === questionId)) throw problem(404, 'That question is not in this session.');
  return session;
}

export function hideMessage(store, code, personId, messageId) {
  const session = must(store, code);
  const you = member(session, personId);
  if (!canModerate(session, you)) throw problem(403, 'Only a host or moderator can hide a comment.');
  const row = [...session.comments, ...session.questions].find((item) => item.id === messageId);
  if (!row) throw problem(404, 'That message is not in this session.');
  row.hidden = true;
  return session;
}

export function blockPerson(store, code, personId, name, targetId) {
  const session = must(store, code);
  const you = member(session, personId);
  if (!canModerate(session, you)) throw problem(403, 'Only a host or moderator can block someone.');
  const targetName = String(name || '').trim();
  const targets = session.people.filter(item => targetId ? item.id === String(targetId) : sameName(item.name, targetName));
  if (targets.length !== 1 || targets[0].id === session.hostId) throw problem(400, 'Choose one account in the session. Duplicate display names need a unique account.');
  const target = targets[0];
  session.blockedIds = [...new Set([...(session.blockedIds || []), target.id])];
  target.onStage = false;
  if (target.role === 'stage') target.role = 'viewer';
  session.stageRequests.forEach(item => { if (item.personId === target.id && item.status === 'pending') item.status = 'removed'; });
  session.comments.forEach(item => { if (item.personId === target.id) item.hidden = true; });
  return session;
}

export function requestStage(store, code, personId) {
  const session = must(store, code);
  if (session.stageOpen === false) throw problem(403, 'The host is not taking camera requests.');
  const you = member(session, personId);
  if (!you) throw problem(404, 'Join the session first.');
  if (you.role === 'host' || you.role === 'cohost') throw problem(400, 'You can join the stage directly.');
  const existing = session.stageRequests.find((item) => item.personId === you.id && item.status === 'pending');
  if (existing) return existing;
  const row = { personId: you.id, name: you.name, status: 'pending' };
  session.stageRequests.push(row);
  return row;
}

export function reviewStage(store, code, personId, targetId, decision) {
  const session = must(store, code);
  const you = member(session, personId);
  if (!you || you.role !== 'host') throw problem(403, 'Only the host can review camera requests.');
  if (decision === 'remove') {
    const request = [...session.stageRequests].reverse().find((item) => item.personId === String(targetId));
    const target = member(session, targetId);
    if (!request && !target) throw problem(404, 'That person is not in this session.');
    if (request) request.status = 'removed';
    if (target) {
      target.onStage = false;
      if (target.role === 'stage') target.role = 'viewer';
    }
    return request || { personId: String(targetId), status: 'removed' };
  }
  const request = session.stageRequests.find((item) => item.personId === String(targetId) && item.status === 'pending');
  if (!request) throw problem(404, 'That camera request is not waiting.');
  if (decision === 'approve') {
    request.status = 'approved';
    notify(store, request.personId, `${session.hostName} approved your camera request for ${session.title}.`, session.code);
  }
  else if (decision === 'decline') request.status = 'declined';
  else throw problem(400, 'Approve, decline, or remove the request.');
  return request;
}

export function joinStage(store, code, personId) {
  const session = must(store, code);
  if (session.status !== 'live') throw problem(400, 'The host has not started this session.');
  const you = member(session, personId);
  if (!you) throw problem(404, 'Join the session first.');
  if (you.role === 'viewer') {
    const request = session.stageRequests.find((item) => item.personId === you.id && item.status === 'approved');
    if (!request) throw problem(403, 'Ask the host before joining the camera.');
    you.role = 'stage';
  }
  if (!['host', 'cohost', 'stage'].includes(you.role)) throw problem(403, 'Ask the host before joining the camera.');
  const cap = session.stageCap === 2 ? 2 : STAGE_CAP;
  const already = session.people.filter((item) => item.onStage).length;
  const word = cap === 2 ? 'Two' : 'Four';
  if (!you.onStage && already >= cap) throw problem(400, `The camera stage is full. ${word} people can be on camera.`);
  you.onStage = true;
  return you;
}

export function leaveStage(store, code, personId) {
  const session = must(store, code);
  const you = member(session, personId);
  if (!you) throw problem(404, 'Join the session first.');
  you.onStage = false;
  if (you.role === 'stage') you.role = 'viewer';
  return you;
}

export function invitePerson(store, code, personId, name, role) {
  const session = must(store, code);
  const you = member(session, personId);
  if (!you) throw problem(403, 'Join the session before inviting someone.');
  if (role !== 'cohost' && role !== 'viewer' && role !== 'moderator') {
    throw problem(400, 'Choose an invite to join or a co-host invite.');
  }
  const nextRole = role;
  if (you.role !== 'host' && !(session.guestsCanInvite === true && nextRole === 'viewer')) {
    throw problem(403, nextRole === 'cohost' ? 'Only the host can invite a co-host.' : 'Only the host can invite someone to join.');
  }
  const clean = String(name || '').trim().slice(0, 40);
  if (!clean) throw problem(400, 'Add the display name to invite.');
  const needle = clean.replace(/^@/, '').toLowerCase();
  const exact = (store.profiles || []).find(item => item.username === needle);
  const candidates = exact ? [exact] : clean.startsWith('@') ? [] : [
    ...(store.profiles || []).filter(item => sameName(item.name, clean)),
    ...(session.people || []).filter(item => sameName(item.name, clean)),
  ];
  const unique = [...new Map(candidates.map(item => [item.id, item])).values()];
  if (unique.length !== 1) throw problem(400, 'Choose one existing account by @username. Display names may be shared.');
  const profile = unique[0];
  const inviteName = profile.name;
  if (profile.id === session.hostId) throw problem(400, 'Choose someone else to invite. You already host this session.');
  if (blocked(session, profile.id, inviteName)) throw problem(403, 'That account is blocked from this session.');
  const existing = session.invites.find(item => inviteMatches(item, profile.id) && item.status === 'invited');
  if (existing && existing.role !== nextRole) {
    throw problem(400, existing.role === 'cohost'
      ? `${inviteName} already has a co-host invite. An invite to join is separate.`
      : `${inviteName} already has an invite to join. A co-host invite is separate.`);
  }
  const present = session.people.find((item) => item.id === profile.id && item.role !== 'host');
  if (present?.role === 'cohost' && nextRole === 'viewer') {
    throw problem(400, `${inviteName} is a co-host. An invite to join does not change that.`);
  }
  if (!existing) {
    session.invites.push({ personId: profile.id, name: inviteName, role: nextRole, status: 'invited', moderate: nextRole === 'moderator' });
    const line = nextRole === 'cohost'
      ? `${session.hostName} invited you to co-host ${session.title}.`
      : nextRole === 'moderator'
        ? `${session.hostName} invited you to moderate ${session.title}.`
        : `${session.hostName} invited you to join ${session.title}.`;
    if (profile) notify(store, profile.id, line, session.code);
  }
  return session;
}

export function acceptInvite(store, code, input) {
  const session = must(store, code);
  const { name, personId } = requireAdult(input);
  if (blocked(session, personId, name)) throw problem(403, 'The host has blocked this account.');
  const invite = session.invites.find((item) => inviteMatches(item, personId) && item.status === 'invited');
  if (!invite) throw problem(403, 'There is no invitation for that display name.');
  invite.status = 'accepted';
  let you = member(session, personId);
  if (!you) {
    you = person(personId, name, invite.role);
    restoreProgress(session, you);
    session.people.push(you);
    if (!session.joined.includes(personId)) session.joined.push(personId);
  }
  you.role = invite.role;
  you.moderate = invite.role === 'moderator';
  you.onStage = false;
  return you;
}

export function declineInvite(store, code, input) {
  const session = must(store, code);
  const { name, personId } = requireAdult(input);
  if (blocked(session, personId, name)) throw problem(403, 'The host has blocked this account.');
  const invite = session.invites.find((item) => inviteMatches(item, personId) && item.status === 'invited');
  if (!invite) throw problem(404, 'There is no invitation for that display name.');
  invite.status = 'declined';
  return session;
}

export function setStep(store, code, personId, step) {
  const session = must(store, code);
  const you = member(session, personId);
  if (!you || you.role !== 'host') throw problem(403, 'Only the host moves the shared step.');
  if (!Number.isFinite(step) || step < 0) throw problem(400, 'That step is not in the recipe.');
  session.step = step;
  you.pace = step;
  session.people.forEach((item) => {
    if (item.id !== you.id && item.followHost === true) item.pace = step;
  });
  return session;
}

export function setFollow(store, code, personId, on) {
  const session = must(store, code);
  const you = member(session, personId);
  if (!you) throw problem(404, 'Join the session first.');
  you.followHost = on === true;
  if (you.followHost) you.pace = session.step;
  return you;
}

export function setPace(store, code, personId, step) {
  const session = must(store, code);
  const you = member(session, personId);
  if (!you) throw problem(404, 'Join the session first.');
  if (!Number.isFinite(step) || step < 0) throw problem(400, 'That step is not in the recipe.');
  you.pace = step;
  return session;
}

export function setTimer(store, code, personId, minutes, label = '') {
  const session = must(store, code);
  const you = member(session, personId);
  if (!you) throw problem(404, 'Join the session first.');
  you.timers = Array.isArray(you.timers) ? you.timers : [];
  if (minutes === 0) {
    const id = String(label || '');
    you.timers = id ? you.timers.filter((item) => item.id !== id) : [];
    you.timerEndsAt = you.timers.reduce((soon, item) => (soon && soon < item.endsAt ? soon : item.endsAt), 0);
    return you;
  }
  if (![5, 10, 15, 20].includes(minutes)) throw problem(400, 'Use a 5, 10, 15, or 20 minute timer.');
  if (you.timers.length >= 4) throw problem(400, 'Four personal timers can run at once.');
  const name = String(label || 'Timer').trim().slice(0, 40) || 'Timer';
  const endsAt = Date.now() + minutes * 60000;
  you.timers.push({ id: `${Date.now()}-${you.timers.length}`, label: name, endsAt });
  you.timerEndsAt = endsAt;
  return you;
}

export function toggleIngredient(store, code, personId, name) {
  const session = must(store, code);
  const you = member(session, personId);
  if (!you) throw problem(404, 'Join the session first.');
  const clean = String(name || '').trim().slice(0, 40);
  if (!clean) throw problem(400, 'Name the ingredient.');
  you.checked = Array.isArray(you.checked) ? you.checked : [];
  you.checked = you.checked.includes(clean) ? you.checked.filter((item) => item !== clean) : [...you.checked, clean].slice(0, 40);
  return you;
}

function rememberProgress(session, you) {
  session.progress = session.progress || {};
  session.progress[you.id] = {
    pace: you.pace || 0,
    followHost: you.followHost === true,
    checked: you.checked || [],
    timers: you.timers || [],
  };
}

function restoreProgress(session, you) {
  const saved = (session.progress || {})[you.id];
  if (!saved) return;
  you.pace = saved.pace || 0;
  you.followHost = saved.followHost === true;
  you.checked = saved.checked || [];
  you.timers = saved.timers || [];
  you.timerEndsAt = (you.timers || []).reduce((soon, item) => (soon && soon < item.endsAt ? soon : item.endsAt), 0);
}

export function rsvp(store, code, input, on) {
  const session = must(store, code);
  const { name, personId } = requireAdult(input);
  if (!canSee(store, session, { personId, name })) throw problem(403, 'This session is not open to you.');
  session.rsvps = session.rsvps.filter((item) => item.personId !== personId);
  if (on) session.rsvps.push({ personId, name });
  return session;
}

function hostProfile(store, input) {
  const username = String(input.hostUsername || input.username || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
  const hostName = String(input.hostName || '').trim().slice(0, 40);
  const profiles = store.profiles || [];
  if (username) {
    const profile = profiles.find((item) => item.username === username);
    if (!profile) throw problem(404, 'That chef is not on this server.');
    return profile;
  }
  const named = hostName ? profiles.filter((item) => sameName(item.name, hostName)) : [];
  if (named.length > 1) throw problem(400, 'More than one chef uses that name. Search by @username.');
  return named[0] || null;
}

export function followHost(store, input, on, accounts = []) {
  const followerName = String(input.followerName || '').trim().slice(0, 40);
  const followerId = String(input.followerId || '').trim();
  const username = String(input.hostUsername || input.username || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
  let profile = username
    ? (store.profiles || []).find((item) => item.username === username) || null
    : hostProfile(store, input);
  if (!profile && username) {
    const account = (accounts || []).find((item) => item?.id && String(item.username || '').toLowerCase() === username);
    if (!account) throw problem(404, 'That chef is not on this server.');
    saveProfile(store, { personId: account.id, name: String(account.name || account.username).slice(0, 40), username: account.username, bio: '', isPrivate: false });
    profile = (store.profiles || []).find((item) => item.id === account.id) || null;
  }
  const hostName = profile?.name || String(input.hostName || '').trim().slice(0, 40);
  if (!followerName || !followerId || !hostName) throw problem(400, 'Add a display name before following.');
  if (profile?.id === followerId || (!profile && sameName(followerName, hostName))) throw problem(400, 'That is your profile.');
  store.follows = (Array.isArray(store.follows) ? store.follows : []).filter((row) => {
    if (!row) return false;
    if (row.followerId !== followerId) return true;
    if (profile?.id && row.hostId === profile.id) return false;
    if (profile?.username && row.hostUsername === profile.username) return false;
    return !sameName(row.hostName, hostName);
  });
  const status = profile?.isPrivate ? 'pending' : 'accepted';
  if (on) {
    store.follows.push({
      followerId,
      followerName,
      hostName,
      hostId: profile?.id || '',
      hostUsername: profile?.username || '',
      status,
    });
    if (profile && status === 'pending') notify(store, profile.id, `${followerName} asked to follow you.`, '', { kind: 'follow', personName: followerName });
  }
  const following = store.follows.filter((row) => row.followerId === followerId && row.status !== 'declined');
  return { status: on ? status : 'none', hostName, username: profile?.username || '', following };
}

export function listFriends(store, personId) {
  return (store.follows || [])
    .filter((row) => row.followerId === String(personId || '') && row.status === 'accepted')
    .map((row) => {
      const profile = profileOfHost(store, row);
      return {
        id: profile?.id || row.hostId || '',
        name: profile?.name || row.hostName,
        username: profile?.username || row.hostUsername || '',
      };
    })
    .filter((row) => row.id || row.name);
}

export function inbox(store, input) {
  const viewer = viewerOf(input);
  if (!viewer) return { invites: [], rsvps: [] };
  const invites = [];
  const rsvps = [];
  for (const session of store.sessions) {
    for (const invite of session.invites || []) {
      if (invite.status === 'invited' && inviteMatches(invite, viewer.personId)) {
        invites.push({ code: session.code, title: session.title, from: session.hostName, role: invite.role });
      }
    }
    if (session.rsvps.some((item) => item.personId === viewer.personId) && session.status !== 'canceled') {
      rsvps.push(card(session));
    }
  }
  return {
    invites,
    rsvps,
    notices: (store.notices || []).filter((item) => item.personId ? item.personId === viewer.personId : (viewer.name && item.personName && sameName(item.personName, viewer.name))).slice(0, 20),
    requests: store.follows
      .filter((row) => row.status === 'pending' && ((store.profiles || []).some((item) => item.id === viewer.personId && rowForProfile(row, item)) || sameName(row.hostName, viewer.name)))
      .map((row) => ({ followerId: row.followerId, followerName: row.followerName })),
  };
}

export function saveProfile(store, input) {
  const id = String(input.personId || '').trim();
  const name = String(input.name || '').trim().slice(0, 40);
  const username = String(input.username || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 24);
  const bio = String(input.bio || '').trim().slice(0, 280);
  if (!id || !name) throw problem(400, 'Add a display name.');
  if (!username) throw problem(400, 'Choose a username with letters or numbers.');
  if (bio && !aboutCooking(bio)) throw problem(400, 'Keep the bio about cooking. No links, phone numbers, or addresses.');
  store.profiles = store.profiles || [];
  if (store.profiles.some((item) => item.username === username && item.id !== id)) throw problem(400, 'That username is already used.');
  const previous = store.profiles.find((item) => item.id === id);
  const phone = input.phone === undefined ? (previous?.phone || '') : phoneDigits(input.phone);
  if (input.phone !== undefined && String(input.phone).trim() && !phone) throw problem(400, 'Use a phone number with at least 7 digits. It stays hidden on your profile.');
  const next = { id, name, username, bio, isPrivate: input.isPrivate === true, notifyLive: input.notifyLive !== false, phone };
  const index = store.profiles.findIndex((item) => item.id === id);
  if (index >= 0) store.profiles[index] = next;
  else store.profiles.push(next);
  return { id, name, username, bio, isPrivate: next.isPrivate, notifyLive: next.notifyLive, phone };
}

function personCard(store, item, viewerId) {
  const youFollow = Boolean(viewerId) && (Array.isArray(store.follows) ? store.follows : []).some((row) => row && row.followerId === viewerId && row.status === 'accepted' && rowForProfile(row, item));
  const youPending = Boolean(viewerId) && (Array.isArray(store.follows) ? store.follows : []).some((row) => row && row.followerId === viewerId && row.status === 'pending' && rowForProfile(row, item));
  return { name: item.name, username: item.username, bio: item.bio || '', isPrivate: item.isPrivate === true, youFollow, youPending };
}

export function personState(store, personId, viewerId) {
  const profile = (store.profiles || []).find((item) => item.id === String(personId || ''));
  return profile ? personCard(store, profile, String(viewerId || '')) : null;
}

export function cookBoard(store) {
  return (store.profiles || [])
    .filter((item) => item.username && item.name)
    .map((item) => ({
      name: item.name,
      username: item.username,
      cooks: (store.sessions || []).filter((session) => session.hostId === item.id && session.status !== 'draft' && session.status !== 'canceled').length,
    }))
    .sort((a, b) => b.cooks - a.cooks || a.name.localeCompare(b.name));
}

function accountCard(account) {
  const username = String(account?.username || '').trim().toLowerCase();
  const id = String(account?.id || '').trim();
  if (!id || !username) return null;
  return { id, name: String(account.name || username).slice(0, 40), username, bio: '', isPrivate: false };
}

// Every account with a username can be found. A saved profile keeps its privacy and follow state.
export function searchProfiles(store, query, viewerId = '', accounts = []) {
  const needle = String(query || '').trim().toLowerCase().replace(/^@/, '');
  const byId = new Map();
  for (const account of accounts || []) {
    const card = accountCard(account);
    if (card) byId.set(card.id, card);
  }
  for (const profile of store.profiles || []) {
    if (profile?.id && profile.username) byId.set(profile.id, profile);
  }
  const list = [...byId.values()];
  const matched = needle
    ? list.filter((item) => String(item.username || '').includes(needle) || String(item.name || '').toLowerCase().includes(needle))
    : list;
  const rank = (item) => {
    const username = String(item.username || '');
    return username === needle ? 0 : username.startsWith(needle) ? 1 : String(item.name || '').toLowerCase() === needle ? 2 : username.includes(needle) ? 3 : 4;
  };
  matched.sort((a, b) => rank(a) - rank(b) || String(a.username || '').localeCompare(String(b.username || '')));
  const limit = needle ? 200 : 40;
  const page = matched.slice(0, limit);
  const exact = needle ? matched.find((item) => item.username === needle) : null;
  if (exact && !page.some((item) => item.id === exact.id)) page.unshift(exact);
  return page.map((item) => personCard(store, item, String(viewerId || '')));
}

export function matchContacts(store, input) {
  const phones = [...new Set((Array.isArray(input?.phones) ? input.phones : []).slice(0, 200).map(phoneDigits).filter(Boolean))];
  const names = [...new Set((Array.isArray(input?.names) ? input.names : []).slice(0, 200).map((item) => String(item || '').trim().toLowerCase()).filter((item) => item.length >= 2 && item.length <= 40))];
  const viewerId = String(input?.personId || '');
  const found = new Map();
  (store.profiles || []).forEach((item) => {
    if (!item.username || item.id === viewerId) return;
    const phone = phoneDigits(item.phone);
    const byPhone = Boolean(phone && phones.includes(phone));
    const byName = names.includes(String(item.name || '').toLowerCase()) || names.includes(item.username);
    if (!byPhone && !byName) return;
    found.set(item.username, { ...personCard(store, item, viewerId), matchedBy: byPhone ? 'phone' : 'name' });
  });
  return [...found.values()].slice(0, 40);
}

export function profileFor(store, username, viewerId, accounts = []) {
  const wanted = String(username || '').trim().toLowerCase().replace(/^@/, '');
  const account = (accounts || []).find((item) => String(item?.username || '').toLowerCase() === wanted);
  const profile = (store.profiles || []).find((item) => item.username === wanted) || (account ? { id: account.id, name: account.name || account.username, username: account.username, bio: '', isPrivate: false } : null);
  if (!profile) throw problem(404, 'No account uses that username.');
  const followers = (store.follows || []).filter((row) => row && row.status !== 'pending' && row.status !== 'declined' && rowForProfile(row, profile));
  const following = (store.follows || []).filter((row) => row && row.followerId === profile.id && row.status !== 'pending' && row.status !== 'declined');
  const sessions = store.sessions.filter((item) => item.hostId === profile.id && item.visibility === 'public' && item.status !== 'draft' && item.status !== 'canceled');
  const named = (row, idKey, nameKey) => {
    const id = String(row?.[idKey] || '');
    const person = (store.profiles || []).find((item) => item.id === id);
    return { id, name: person?.name || String(row?.[nameKey] || ''), username: person?.username || '' };
  };
  const youFollow = followers.some((row) => row.followerId === viewerId);
  const youPending = store.follows.some((row) => row.followerId === viewerId && row.status === 'pending' && rowForProfile(row, profile));
  const owner = viewerId === profile.id;
  const seePeople = owner || youFollow || profile.isPrivate !== true;
  const shelf = (store.shelves || {})[profile.id] || { share: true, saved: [], hearted: [], collections: [] };
  const seeShelf = Boolean(shelf.share !== false) && (owner || youFollow || profile.isPrivate !== true);
  return {
    name: profile.name,
    username: profile.username,
    bio: profile.bio,
    isPrivate: profile.isPrivate,
    followerCount: followers.length,
    followingCount: following.length,
    followers: seePeople ? followers.slice(0, 40).map((row) => named(row, 'followerId', 'followerName')).filter((item) => item.name) : [],
    following: seePeople ? following.slice(0, 40).map((row) => named(row, 'hostId', 'hostName')).filter((item) => item.name) : [],
    youFollow,
    youPending,
    ...(owner ? { phone: profile.phone || '', notifyLive: profile.notifyLive !== false, shareShelf: shelf.share !== false } : {}),
    saved: seeShelf ? (shelf.saved || []).slice(0, 24) : [],
    hearted: seeShelf ? (shelf.hearted || []).slice(0, 24) : [],
    collections: seeShelf ? (shelf.collections || []).slice(0, 12) : [],
    sessions: profile.isPrivate && !youFollow && viewerId !== profile.id ? [] : sessions.map(card),
  };
}

function shelfRecipe(item) {
  const id = String(item?.id || '').trim().slice(0, 120);
  const title = String(item?.title || '').trim().slice(0, 120);
  if (!id || !title) return null;
  return { id, title };
}

function shelfCollection(item) {
  const id = String(item?.id || '').trim().slice(0, 80);
  const name = String(item?.name || '').trim().slice(0, 80);
  const count = Math.max(0, Math.min(500, Number(item?.count) || 0));
  if (!id || !name) return null;
  return { id, name, count };
}

// Followers can see saved recipes, hearted dishes, and named collections when the cook shares their shelf.
export function setCookShelf(store, personId, input = {}) {
  const id = String(personId || '').trim();
  if (!id) throw problem(400, 'Sign in before sharing a shelf.');
  store.shelves = store.shelves || {};
  const previous = store.shelves[id] || { share: true, saved: [], hearted: [], collections: [] };
  const next = {
    share: input.share === undefined ? previous.share !== false : input.share !== false,
    saved: (Array.isArray(input.saved) ? input.saved : previous.saved).map(shelfRecipe).filter(Boolean).slice(0, 40),
    hearted: (Array.isArray(input.hearted) ? input.hearted : previous.hearted).map(shelfRecipe).filter(Boolean).slice(0, 40),
    collections: (Array.isArray(input.collections) ? input.collections : previous.collections).map(shelfCollection).filter(Boolean).slice(0, 20),
    updatedAt: new Date().toISOString(),
  };
  store.shelves[id] = next;
  return next;
}

export function removeFollower(store, hostId, followerId) {
  const profile = (store.profiles || []).find((item) => item.id === String(hostId));
  if (!profile) throw problem(404, 'Create your chef profile first.');
  const id = String(followerId || '');
  const before = (store.follows || []).length;
  store.follows = (store.follows || []).filter((row) => !(row && row.followerId === id && rowForProfile(row, profile)));
  if (store.follows.length === before) throw problem(404, 'That person is not following you.');
  return { removed: true };
}

export function reviewFollow(store, hostId, followerId, accept) {
  const profile = (store.profiles || []).find((item) => item.id === String(hostId));
  if (!profile) throw problem(404, 'Create your chef profile first.');
  const row = store.follows.find((item) => item.followerId === String(followerId) && item.status === 'pending' && rowForProfile(item, profile));
  if (!row) throw problem(404, 'That follow request is not waiting.');
  row.status = accept ? 'accepted' : 'declined';
  notify(store, row.followerId, accept ? `${profile.name} accepted your follow.` : `${profile.name} declined your follow.`, '');
  return row;
}

export function updateSession(store, code, input) {
  const session = must(store, code);
  const you = member(session, input.personId);
  if (!you || you.role !== 'host') throw problem(403, 'Only the host can edit this session.');
  if (session.status === 'ended' || session.status === 'canceled') throw problem(400, 'This session is already closed.');
  if (input.title) session.title = String(input.title).trim().slice(0, 80);
  if (input.description !== undefined) session.description = String(input.description || '').trim().slice(0, 280);
  if (['public', 'followers', 'invite'].includes(input.visibility) && session.status !== 'live') session.visibility = input.visibility;
  if (input.language) session.language = String(input.language).slice(0, 40);
  if (input.chat !== undefined) session.chat = input.chat !== false;
  if (input.stageOpen !== undefined) session.stageOpen = input.stageOpen !== false;
  const minutes = Number(input.duration);
  if (Number.isFinite(minutes) && minutes >= 15 && minutes <= 180) session.duration = minutes;
  if (input.startsAt && session.status !== 'live') {
    const when = Date.parse(input.startsAt);
    if (!Number.isFinite(when)) throw problem(400, 'Choose a valid date and time.');
    session.startsAt = new Date(when).toISOString();
    session.rsvps.forEach((row) => notify(store, row.personId, `${session.title} has a new time.`, session.code));
  }
  if (input.publish === true && session.status === 'draft') {
    if (!session.startsAt) throw problem(400, 'Choose a date and time before publishing.');
    session.status = 'scheduled';
  }
  session.recording = false;
  return session;
}

export function cancelSession(store, code, personId) {
  const session = must(store, code);
  const you = member(session, personId);
  if (!you || you.role !== 'host') throw problem(403, 'Only the host can cancel this session.');
  if (session.status === 'live') throw problem(400, 'End the live session instead of canceling it.');
  session.status = 'canceled';
  session.rsvps.forEach((row) => notify(store, row.personId, `${session.title} was canceled.`, session.code));
  return session;
}

export function leaveSession(store, code, personId) {
  const session = must(store, code);
  const you = member(session, personId);
  if (!you) return session;
  if (you.role === 'host') throw problem(400, 'End the session to close it.');
  you.onStage = false;
  rememberProgress(session, you);
  session.people = session.people.filter((item) => item.id !== you.id);
  return session;
}

export function reactToComment(store, code, personId, commentId, emoji) {
  const session = must(store, code);
  const you = member(session, personId);
  if (!you) throw problem(404, 'Join the session before reacting.');
  if (!['👍', '🔥', '👏'].includes(emoji)) throw problem(400, 'Use a cooking reaction.');
  const comment = session.comments.find((item) => item.id === commentId && !item.hidden);
  if (!comment) throw problem(404, 'That comment is not in this session.');
  comment.reactions = comment.reactions || [];
  const same = comment.reactions.find((item) => item.personId === you.id && item.emoji === emoji);
  comment.reactions = comment.reactions.filter((item) => item.personId !== you.id);
  if (!same) comment.reactions.push({ personId: you.id, emoji });
  return comment;
}

export function reportMessage(store, code, personId, messageId, reason) {
  const session = must(store, code);
  const you = member(session, personId);
  if (!you) throw problem(404, 'Join the session before reporting.');
  const clean = String(reason || '').trim().slice(0, 200);
  if (!clean) throw problem(400, 'Say what is wrong, and keep it about the cooking.');
  if (!aboutCooking(clean)) throw problem(400, 'Keep reports about the cooking. No links, phone numbers, or addresses.');
  const exists = [...session.comments, ...session.questions].some((item) => item.id === messageId);
  if (!exists) throw problem(404, 'That message is not in this session.');
  session.reports = session.reports || [];
  session.reports.push({ from: you.name, messageId, reason: clean, at: Date.now() });
  notify(store, session.hostId, `${you.name} reported a message in ${session.title}.`, session.code);
  return session;
}

export function rateSession(store, code, personId, stars, note) {
  const session = must(store, code);
  if (session.status !== 'ended') throw problem(400, 'Rate the session after it ends.');
  const you = member(session, personId) || session.joined.includes(String(personId));
  if (!you) throw problem(403, 'Join the session before rating it.');
  const score = Number(stars);
  if (![1, 2, 3, 4, 5].includes(score)) throw problem(400, 'Choose a rating from 1 to 5.');
  const clean = String(note || '').trim().slice(0, 200);
  if (clean && !aboutCooking(clean)) throw problem(400, 'Keep the note about the cooking.');
  session.ratings = session.ratings || [];
  session.ratings = session.ratings.filter((item) => item.personId !== String(personId));
  session.ratings.push({ personId: String(personId), stars: score, note: clean, at: Date.now() });
  return session;
}

export function mediaGrant(store, code, input) {
  const session = must(store, code);
  if (session.status !== 'live') throw problem(400, 'The host has not started this session.');
  if(blocked(session, input.personId || input.watchId, input.name))throw problem(403,'You cannot join media in this session.');
  const you = input.personId ? member(session, input.personId) : null;
  const publish = Boolean(you && you.onStage === true && ['host', 'cohost', 'stage'].includes(you.role));
  // A person already in the room keeps one identity. A new token must not turn the host into a second "Watcher", or the joiner only catches a few frames.
  if (you) return { publish, subscribe: true, identity: you.id, name: you.name };
  if (input.watch === true && session.visibility === 'public') {
    return { publish: false, subscribe: true, identity: `watch-${input.watchId || Date.now()}`, name: 'Watcher' };
  }
  const viewer = { personId: String(input.personId || ''), name: String(input.name || '') };
  if (you || canSee(store, session, viewer)) {
    return {
      publish: false,
      subscribe: true,
      identity: you?.id || `watch-${viewer.personId || input.watchId || Date.now()}`,
      name: you?.name || viewer.name || 'Watcher',
    };
  }
  throw problem(403, input.watch === true || session.visibility !== 'invite' ? 'This session is not public.' : 'Join the session before using video.');
}
