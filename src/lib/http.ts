import { getSessionToken } from '@/lib/session';
// Keep interactive requests bounded and propagate cancellation through body parsing.
export async function requestJson<T>(url: string, init: RequestInit = {}, fallback = 'The request could not be completed.', timeoutMs = 15000): Promise<T> {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (init.signal?.aborted) cancel();
  init.signal?.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(cancel, timeoutMs);
  try {
    const token = await getSessionToken(url);
    const response = await fetch(url, { ...init, signal: controller.signal, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers } });
    const body = await response.json().catch(() => {
      if (response.ok) throw new Error('The server returned an unreadable response. Please try again.');
      return {};
    });
    if (!response.ok) throw Object.assign(new Error(typeof body?.error === 'string' ? body.error : fallback), { status: response.status, body });
    return body as T;
  } catch (error) {
    if (controller.signal.aborted && !init.signal?.aborted) throw new Error('The request took too long. Please try again.');
    throw error;
  } finally {
    clearTimeout(timer);
    init.signal?.removeEventListener('abort', cancel);
  }
}
