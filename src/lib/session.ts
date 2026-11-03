import AsyncStorage from '@react-native-async-storage/async-storage';
const KEY = 'cuisine.api.session';
const address = (url: string) => url.match(/^(https?:\/\/[^/?#]+)(\/[^?#]*)?(?:[?#]|$)/i);
export async function getSessionToken(url: string): Promise<string> {
  const raw = await AsyncStorage.getItem(KEY);
  if (!raw) return '';
  try { const saved = JSON.parse(raw); const target = address(url); return target && saved.origin === target[1].toLowerCase() && /^\/api(?:\/|$)/.test(target[2] || '') ? saved.token || '' : ''; } catch { return ''; }
}
export async function saveSessionToken(token: string | undefined, url: string) {
  if (!token) return AsyncStorage.removeItem(KEY);
  await AsyncStorage.setItem(KEY, JSON.stringify({ origin: address(url)?.[1].toLowerCase(), token }));
}
export const clearSessionToken = () => AsyncStorage.removeItem(KEY);
