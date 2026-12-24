import { getSessionToken, clearSessionToken } from '@/lib/session';
import { clearLocalAccount } from '@/lib/sync';
import { requestJson } from '@/lib/http';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApiUrl } from '@/utils/api';

const YOU = 'chefbuddy.studioYou';
const voiceAccountListeners = new Set<(accountId?: string) => void>();
export function onStudioVoiceAccountChange(listener: (accountId?: string) => void) {
  voiceAccountListeners.add(listener);
  return () => { voiceAccountListeners.delete(listener); };
}
export async function studioVoiceAccount(): Promise<string | undefined> {
  const token = await getSessionToken(`${getApiUrl()}/api/accounts/login`);
  if (!token) return undefined;
  const saved = await AsyncStorage.getItem(YOU);
  if (!saved) return undefined;
  const account = JSON.parse(saved) as StudioYou;
  return account?.username && account?.id ? account.id : undefined;
}

export type StudioYou = { id: string; name: string; username?: string };

export type StudioCard = {
  code: string;
  title: string;
  description: string;
  recipeId: string;
  cuisine: string;
  language: string;
  hostId: string;
  hostName: string;
  visibility: 'public' | 'followers' | 'invite';
  status: 'draft' | 'scheduled' | 'live' | 'ended' | 'canceled';
  duration: number;
  startsAt: string | null;
  endedAt: string | null;
  chat: boolean;
  stageOpen: boolean;
  recording: false;
  stageCap?: number;
  guestsCanInvite?: boolean;
  here: number;
  onStage: { name: string; role: string }[];
  cohosts: string[];
};

export type StudioPerson = {
  id: string;
  name: string;
  role: 'host' | 'cohost' | 'moderator' | 'stage' | 'viewer';
  pace: number;
  timerEndsAt: number;
  followHost?: boolean;
  checked?: string[];
  timers?: { id: string; label: string; endsAt: number }[];
  onStage: boolean;
};

export type StudioNote = { id: string; name: string; personId: string; text: string; hidden: boolean; pinned?: boolean; at: number; reactions?: { personId: string; emoji: string }[] };

export type StudioSession = StudioCard & {
  step: number;
  people: StudioPerson[];
  comments: StudioNote[];
  questions: StudioNote[];
  stageRequests: { personId: string; name: string; status: string }[];
  invites: { personId?: string; name: string; role: string; status: string }[];
  rsvpCount: number;
  youRsvp: boolean;
  attendance: number;
  ratingCount: number;
  ratingAverage: number;
  yourStars: number;
  mediaWarning?:string;
  reports: { from: string; messageId: string; reason: string }[];
  related: StudioCard[];
  guide?: { title: string; servings: number; ingredients: { name: string; amount: string; unit: string }[]; steps: string[] } | null;
};

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  return requestJson<T>(`${getApiUrl()}/api${path}`, init, 'The session could not be updated.');
}

export async function studioYou(): Promise<StudioYou> {
  const saved = await AsyncStorage.getItem(YOU);
  if (saved) {
    const parsed = JSON.parse(saved) as StudioYou;
    if (parsed?.id) return { id: parsed.id, name: parsed.name || '', username: parsed.username || '' };
  }
  const created = { id: `p-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, name: '', username: '' };
  await AsyncStorage.setItem(YOU, JSON.stringify(created));
  return created;
}

export async function saveStudioYou(name: string): Promise<StudioYou> {
  const current = await studioYou();
  const next = { id: current.id, name: name.trim().slice(0, 40), username: current.username || '' };
  await AsyncStorage.setItem(YOU, JSON.stringify(next));
  return next;
}

export async function saveStudioAccount(account: { id: string; name: string; username: string }): Promise<StudioYou> {
  const next = { id: account.id, name: account.name.trim().slice(0, 40), username: account.username };
  await AsyncStorage.setItem(YOU, JSON.stringify(next));
  voiceAccountListeners.forEach(listener => listener(next.id));
  return next;
}

export async function signOutStudio(): Promise<void> {
  const url = `${getApiUrl()}/api/accounts/logout`;
  const token = await getSessionToken(url);
  if (token) await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: '{}' }).catch(() => undefined);
  await clearSessionToken();
  voiceAccountListeners.forEach(listener => listener(undefined));
  await clearLocalAccount();
}

function who(you: StudioYou) {
  return `personId=${encodeURIComponent(you.id)}&name=${encodeURIComponent(you.name)}`;
}

function asYou(you: StudioYou, extra: Record<string, unknown> = {}) {
  return { personId: you.id, name: you.name, ...extra };
}

export const studioApi = {
  sessions: (you: StudioYou) => call<{ sessions: StudioCard[]; following: string[]; friends: { name: string; username: string }[] }>(`/studio/sessions?${who(you)}`),
  open: (you: StudioYou, code: string) => call<{ session: StudioSession }>(`/studio/sessions/${code}?${who(you)}`),
  create: (body: Record<string, unknown>) =>
    call<{ session: StudioSession; you: StudioPerson }>('/studio/sessions', { method: 'POST', body: JSON.stringify(body) }),
  join: (code: string, body: Record<string, unknown>) =>
    call<{ session: StudioSession; you: StudioPerson }>(`/studio/sessions/${code}/join`, { method: 'POST', body: JSON.stringify(body) }),
  start: (code: string, you: StudioYou) =>
    call<{ session: StudioSession }>(`/studio/sessions/${code}/start`, { method: 'POST', body: JSON.stringify(asYou(you)) }),
  end: (code: string, you: StudioYou) =>
    call<{ session: StudioSession }>(`/studio/sessions/${code}/end`, { method: 'POST', body: JSON.stringify(asYou(you)) }),
  comment: (code: string, you: StudioYou, text: string) =>
    call<{ session: StudioSession }>(`/studio/sessions/${code}/comments`, { method: 'POST', body: JSON.stringify(asYou(you, { text })) }),
  question: (code: string, you: StudioYou, text: string) =>
    call<{ session: StudioSession }>(`/studio/sessions/${code}/questions`, { method: 'POST', body: JSON.stringify(asYou(you, { text })) }),
  pin: (code: string, you: StudioYou, questionId: string) =>
    call<{ session: StudioSession }>(`/studio/sessions/${code}/pin`, { method: 'POST', body: JSON.stringify(asYou(you, { questionId })) }),
  hide: (code: string, you: StudioYou, messageId: string) =>
    call<{ session: StudioSession }>(`/studio/sessions/${code}/hide`, { method: 'POST', body: JSON.stringify(asYou(you, { messageId })) }),
  block: (code: string, you: StudioYou, name: string, targetId?: string) =>
    call<{ session: StudioSession }>(`/studio/sessions/${code}/block`, { method: 'POST', body: JSON.stringify(asYou(you, { name, targetId })) }),
  requestStage: (code: string, you: StudioYou) =>
    call<{ session: StudioSession }>(`/studio/sessions/${code}/stage/request`, { method: 'POST', body: JSON.stringify(asYou(you)) }),
  reviewStage: (code: string, you: StudioYou, targetId: string, decision: 'approve' | 'decline' | 'remove') =>
    call<{ session: StudioSession }>(`/studio/sessions/${code}/stage/review`, { method: 'POST', body: JSON.stringify(asYou(you, { targetId, decision })) }),
  joinStage: (code: string, you: StudioYou) =>
    call<{ session: StudioSession }>(`/studio/sessions/${code}/stage/join`, { method: 'POST', body: JSON.stringify(asYou(you)) }),
  leaveStage: (code: string, you: StudioYou) =>
    call<{ session: StudioSession }>(`/studio/sessions/${code}/stage/leave`, { method: 'POST', body: JSON.stringify(asYou(you)) }),
  invite: (code: string, you: StudioYou, name: string, role: 'cohost' | 'moderator' | 'viewer') =>
    call<{ session: StudioSession }>(`/studio/sessions/${code}/invite`, { method: 'POST', body: JSON.stringify(asYou(you, { name, role })) }),
  accept: (code: string, body: Record<string, unknown>) =>
    call<{ session: StudioSession; you: StudioPerson }>(`/studio/sessions/${code}/invite/accept`, { method: 'POST', body: JSON.stringify(body) }),
  decline: (code: string, body: Record<string, unknown>) =>
    call<{ session: StudioSession }>(`/studio/sessions/${code}/invite/decline`, { method: 'POST', body: JSON.stringify(body) }),
  step: (code: string, you: StudioYou, step: number) =>
    call<{ session: StudioSession }>(`/studio/sessions/${code}/step`, { method: 'POST', body: JSON.stringify(asYou(you, { step })) }),
  pace: (code: string, you: StudioYou, step: number) =>
    call<{ session: StudioSession }>(`/studio/sessions/${code}/pace`, { method: 'POST', body: JSON.stringify(asYou(you, { step })) }),
  timer: (code: string, you: StudioYou, minutes: number, label = '') =>
    call<{ session: StudioSession }>(`/studio/sessions/${code}/timer`, { method: 'POST', body: JSON.stringify(asYou(you, { minutes, label })) }),
  followHost: (code: string, you: StudioYou, on: boolean) =>
    call<{ session: StudioSession }>(`/studio/sessions/${code}/follow-host`, { method: 'POST', body: JSON.stringify(asYou(you, { on })) }),
  checkIngredient: (code: string, you: StudioYou, name: string) =>
    call<{ session: StudioSession }>(`/studio/sessions/${code}/ingredients`, { method: 'POST', body: JSON.stringify(asYou(you, { name })) }),
  rsvp: (code: string, you: StudioYou, on: boolean, adult: boolean, conduct: boolean) =>
    call<{ session: StudioSession }>(`/studio/sessions/${code}/rsvp`, {
      method: 'POST',
      body: JSON.stringify({ personId: you.id, name: you.name, on, adult, conduct }),
    }),
  follow: (you: StudioYou, hostName: string, on: boolean, hostUsername = '') =>
    call<{ status: string; hostName: string; username: string; following: { hostName: string; status: string }[] }>('/studio/follow', {
      method: 'POST',
      body: JSON.stringify({ followerId: you.id, followerName: you.name, hostName, hostUsername, on }),
    }),
  people: (q: string, personId = '') => call<{ people: { name: string; username: string; bio: string; isPrivate: boolean; youFollow: boolean; youPending: boolean }[] }>(`/studio/people?q=${encodeURIComponent(q)}&personId=${encodeURIComponent(personId)}`),
  suggestedCooks: (personId = '') => call<{ cooks: { name: string; username: string; bio: string; isPrivate: boolean; youFollow: boolean; youPending: boolean; reason: string }[] }>(`/studio/suggested-cooks?personId=${encodeURIComponent(personId)}`),
  board: () => call<{ cooks: { name: string; username: string; cooks: number }[] }>('/studio/board'),
  contacts: (you: StudioYou, phones: string[], names: string[]) =>
    call<{ people: { name: string; username: string; bio: string; isPrivate: boolean; youFollow: boolean; youPending: boolean; matchedBy: 'phone' | 'name' }[] }>('/studio/contacts', {
      method: 'POST',
      body: JSON.stringify({ personId: you.id, phones, names }),
    }),
  inbox: (you: StudioYou) => call<{ invites: { code: string; title: string; from: string; role: string }[]; rsvps: StudioCard[]; notices: { id: string; text: string; code: string; at: number; kind?: string; startsAt?: string; postId?:string }[]; requests: { followerId: string; followerName: string }[] }>(`/studio/inbox?${who(you)}`),
  saveProfile: (body: Record<string, unknown>) => call<{ profile: { username: string; name: string } }>('/studio/profile', { method: 'POST', body: JSON.stringify(body) }),
  profile: (username: string, you: StudioYou) => call<{ profile: { name: string; username: string; bio: string; isPrivate: boolean; followerCount: number; followingCount: number; followers: { id: string; name: string; username: string }[]; following: { id: string; name: string; username: string }[]; youFollow: boolean; youPending: boolean; phone?: string; notifyLive?: boolean; shareShelf?: boolean; saved?: { id: string; title: string }[]; hearted?: { id: string; title: string }[]; collections?: { id: string; name: string; count: number }[]; sessions: StudioCard[] } }>(`/studio/profile/${encodeURIComponent(username)}?personId=${encodeURIComponent(you.id)}`),
  publishShelf: (you: StudioYou, body: { saved?: { id: string; title: string }[]; hearted?: { id: string; title: string }[]; collections?: { id: string; name: string; count: number }[]; share?: boolean }) =>
    call<{ shelf: { saved: { id: string; title: string }[]; hearted: { id: string; title: string }[]; collections: { id: string; name: string; count: number }[]; share: boolean } }>('/studio/shelf', {
      method: 'POST',
      body: JSON.stringify(asYou(you, body)),
    }),
  removeFollower: (you: StudioYou, followerId: string) => call<{ removed: boolean }>('/studio/followers/remove', { method: 'POST', body: JSON.stringify(asYou(you, { followerId })) }),
  reviewFollow: (you: StudioYou, followerId: string, accept: boolean) => call<{ follow: { status: string } }>('/studio/follow/review', { method: 'POST', body: JSON.stringify(asYou(you, { followerId, accept })) }),
  update: (code: string, body: Record<string, unknown>) => call<{ session: StudioSession }>(`/studio/sessions/${code}/update`, { method: 'POST', body: JSON.stringify(body) }),
  cancel: (code: string, you: StudioYou) => call<{ ok: boolean }>(`/studio/sessions/${code}/cancel`, { method: 'POST', body: JSON.stringify(asYou(you)) }),
  leave: (code: string, you: StudioYou) => call<{ session: StudioSession }>(`/studio/sessions/${code}/leave`, { method: 'POST', body: JSON.stringify(asYou(you)) }),
  react: (code: string, you: StudioYou, commentId: string, emoji: string) => call<{ session: StudioSession }>(`/studio/sessions/${code}/react`, { method: 'POST', body: JSON.stringify(asYou(you, { commentId, emoji })) }),
  report: (code: string, you: StudioYou, messageId: string, reason: string) => call<{ session: StudioSession }>(`/studio/sessions/${code}/report`, { method: 'POST', body: JSON.stringify(asYou(you, { messageId, reason })) }),
  rate: (code: string, you: StudioYou, stars: number, note: string) => call<{ session: StudioSession }>(`/studio/sessions/${code}/rate`, { method: 'POST', body: JSON.stringify(asYou(you, { stars, note })) }),
  media: (code: string, body: Record<string, unknown>) =>
    call<{ token: string; url: string; publish: boolean }>(`/studio/${code}/media`, { method: 'POST', body: JSON.stringify(body) }),
};
