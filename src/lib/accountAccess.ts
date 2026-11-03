import { requestJson } from '@/lib/http';
import { getSessionToken } from '@/lib/session';
import { getApiUrl } from '@/utils/api';

// Updated APIs require a real session. The isolated legacy test server explicitly
// advertises its older account model; never infer that model from a failed request.
export async function canUseAccount(you: { username?: string } | null) {
  if (!you?.username) return false;
  const base = getApiUrl();
  if (await getSessionToken(`${base}/api/feed`)) return true;
  const capabilities = await requestJson<{ authenticatedWrites: boolean }>(`${base}/api/system/health`).catch(() => null);
  return capabilities?.authenticatedWrites === false;
}
