import { getApiUrl } from '@/utils/api';
import { saveStudioAccount, StudioYou } from '@/lib/studio';

export type Account = { id: string; name: string; username: string };

async function call(path: string, body: Record<string, string>): Promise<Account> {
  const response = await fetch(`${getApiUrl()}/api${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || 'Could not update the account.');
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
