import { saveSessionToken } from '@/lib/session';
import { requestJson } from '@/lib/http';
import { getApiUrl } from '@/utils/api';
import { saveStudioAccount, StudioYou } from '@/lib/studio';

export type Account = { id: string; name: string; username: string };

async function call(path: string, body: Record<string, string>): Promise<Account> {
  const url = `${getApiUrl()}/api${path}`;
  const payload = await requestJson<{account: Account; sessionToken?: string}>(url, { method: 'POST', body: JSON.stringify(body) });
  await saveSessionToken(payload.sessionToken, url);
  return payload.account as Account;
}

export async function registerAccount(input: { name: string; username: string; password: string }): Promise<StudioYou> {
  const account = await call('/accounts/register', input);
  return saveStudioAccount(account);
}

export async function loginAccount(input: { username: string; password: string }): Promise<StudioYou> {
  const account = await call('/accounts/login', input);
  return saveStudioAccount(account);
}
