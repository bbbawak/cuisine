import { getApiUrl } from '@/utils/api';
import { getSessionToken } from '@/lib/session';

// Optional resume on another device. The copy on this device stays the source of truth and keeps working with no network and
// no account. Every call here is best effort: a failure never blocks cooking, and nothing but the cook session fields leaves the device.
export type RemoteCook = { recipeId: string; title: string; status: string; step: number; servings: number | null; prepared: string[]; version: number; updatedAt: number };
export type PushBody = { recipeId: string; title: string; step: number; servings?: number | null; prepared: string[]; timers: { id: string; label: string; endsAt: number | null; remaining: number | null; running: boolean }[]; preferences: { units: string; detail?: 'short' | 'full' } };

async function call(method: string, path: string, body?: unknown): Promise<{ status: number; body: Record<string, unknown> } | null> {
  const url = `${getApiUrl()}/api/cook-sessions${path}`;
  try {
    const token = await getSessionToken(url);
    if (!token) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(url, { method, signal: controller.signal, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, ...(body ? { body: JSON.stringify(body) } : {}) });
      return { status: response.status, body: (await response.json().catch(() => ({}))) as Record<string, unknown> };
    } finally { clearTimeout(timer); }
  } catch { return null; }
}

export const cookSync = {
  async fetchOne(recipeId: string): Promise<RemoteCook | null> {
    const out = await call('GET', `/${encodeURIComponent(recipeId)}`);
    return out?.status === 200 ? (out.body.session as RemoteCook) : null;
  },
  async push(session: PushBody, baseVersion: number): Promise<{ ok: true; version: number } | { ok: false; conflict: RemoteCook | null } | null> {
    const out = await call('PUT', `/${encodeURIComponent(session.recipeId)}`, { session, baseVersion });
    if (!out) return null;
    if (out.status === 200) return { ok: true, version: Number((out.body.session as RemoteCook).version) };
    if (out.status === 409) return { ok: false, conflict: (out.body.current as RemoteCook) || null };
    return null;
  },
  async drop(recipeId: string) { await call('DELETE', `/${encodeURIComponent(recipeId)}`); },
};
