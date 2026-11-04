import { getSessionToken } from '@/lib/session';
import { getApiUrl } from '@/utils/api';

export function recordEvent(type: string, entityType: string, entityId: string) {
  const endpoint = `${getApiUrl()}/api/events`;
  void getSessionToken(endpoint).then((token) => fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ type, entityType, entityId }),
  })).catch(() => undefined);
}
