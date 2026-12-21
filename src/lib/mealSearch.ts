import { getSessionToken } from '@/lib/session';

export async function readMealEvents(url: string, body: unknown, onEvent: (event: { type?: string; requestId?: string; speech?: string; retailer?: string; status?: string; card?: { speech?: string } }) => void, signal?: AbortSignal) {
  const token = await getSessionToken(url);
  const response = await fetch(url, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error('Could not check those stores.');
  const stream = response.body;
  if (!stream) {
    const text = await response.text();
    for (const line of text.split('\n')) if (line.trim()) onEvent(JSON.parse(line));
    return;
  }
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let pending = '';
  for (;;) {
    const step = await reader.read();
    if (step.done) break;
    pending += decoder.decode(step.value, { stream: true });
    const lines = pending.split('\n');
    pending = lines.pop() || '';
    for (const line of lines) if (line.trim()) onEvent(JSON.parse(line));
  }
  if (pending.trim()) onEvent(JSON.parse(pending));
}
