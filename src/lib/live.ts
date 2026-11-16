import { getApiUrl } from '@/utils/api';
import { getSessionToken } from '@/lib/session';

export type LiveRole = 'host' | 'friend' | 'viewer';

export type LivePerson = {
  id: string;
  name: string;
  role: LiveRole;
  note: string;
  pace?: number;
  timerEndsAt?: number;
};

export type LiveMessage = { id: string; name: string; text: string };
export type LiveInvite = { name: string; from: string; status: 'invited' | 'joined' };
export type LiveComment = { id: string; name: string; text: string };

export type LiveSession = {
  code: string;
  recipeId: string;
  kind?: 'private' | 'global';
  kitchenId?: string;
  step: number;
  people: LivePerson[];
  messages: LiveMessage[];
  comments: LiveComment[];
  invites: LiveInvite[];
};

export type ScheduledKitchen = {
  id: string;
  kind: 'global' | 'studio';
  title: string;
  cuisine: string;
  recipeId: string;
  level: string;
  host: string;
  when: string;
  detail: string;
  language: string;
  code: string;
  people: number;
};

let held: { session: LiveSession; you: LivePerson } | null = null;

export function holdLive(value: { session: LiveSession; you: LivePerson }) {
  held = value;
}

export function takeLive() {
  const value = held;
  held = null;
  return value;
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${getApiUrl()}/api${path}`;
  const token = await getSessionToken(url);
  const response = await fetch(url, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(init?.headers || {}) },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || 'request failed');
  return body as T;
}

export const liveApi = {
  list: () => call<{ sessions: LiveSession[] }>('/live/sessions'),
  open: (recipeId: string, name: string, personId: string) =>
    call<{ session: LiveSession; you: LivePerson }>('/live/sessions', {
      method: 'POST',
      body: JSON.stringify({ recipeId, name, personId }),
    }),
  get: (code: string) => call<{ session: LiveSession }>(`/live/sessions/${code}`),
  join: (code: string, name: string, personId: string, role: 'friend' | 'viewer', trust?: { adult: boolean; conduct: boolean }) =>
    call<{ session: LiveSession; you: LivePerson }>(`/live/sessions/${code}/join`, {
      method: 'POST',
      body: JSON.stringify({ name, personId, role, adult: trust?.adult === true, conduct: trust?.conduct === true }),
    }),
  kitchens: () => call<{ kitchens: ScheduledKitchen[] }>('/kitchens'),
  joinKitchen: (id: string, name: string, personId: string) =>
    call<{ session: LiveSession; you: LivePerson }>(`/kitchens/${id}/join`, {
      method: 'POST',
      body: JSON.stringify({ name, personId, adult: true, conduct: true }),
    }),
  pace: (code: string, personId: string, step: number) =>
    call<{ session: LiveSession }>(`/live/sessions/${code}/pace`, {
      method: 'POST',
      body: JSON.stringify({ personId, step }),
    }),
  timer: (code: string, personId: string, minutes: number) =>
    call<{ session: LiveSession }>(`/live/sessions/${code}/timer`, {
      method: 'POST',
      body: JSON.stringify({ personId, minutes }),
    }),
  leave: (code: string, personId: string) =>
    call<{ ok: boolean }>(`/live/sessions/${code}/leave`, {
      method: 'POST',
      body: JSON.stringify({ personId }),
    }),
  report: (code: string, personId: string, about: string, reason: string) =>
    call<{ ok: boolean }>(`/live/sessions/${code}/report`, {
      method: 'POST',
      body: JSON.stringify({ personId, about, reason }),
    }),
  step: (code: string, personId: string, step: number) =>
    call<{ session: LiveSession }>(`/live/sessions/${code}/step`, {
      method: 'POST',
      body: JSON.stringify({ personId, step }),
    }),
  note: (code: string, personId: string, note: string) =>
    call<{ session: LiveSession }>(`/live/sessions/${code}/note`, {
      method: 'POST',
      body: JSON.stringify({ personId, note }),
    }),
  invite: (code: string, personId: string, name: string) =>
    call<{ session: LiveSession }>(`/live/sessions/${code}/invite`, {
      method: 'POST',
      body: JSON.stringify({ personId, name }),
    }),
  comment: (code: string, personId: string, text: string) =>
    call<{ session: LiveSession }>(`/live/sessions/${code}/comments`, {
      method: 'POST',
      body: JSON.stringify({ personId, text }),
    }),
  invitesFor: (name: string) => call<{ invites: { code: string; from: string; recipeId: string }[] }>(`/live/invites?name=${encodeURIComponent(name)}`),
  circle: (name: string) =>
    call<{ followers: string[]; following: string[]; followerCount: number; followingCount: number }>(
      `/social/circle?name=${encodeURIComponent(name)}`,
    ),
};
