// The AI Chef panel lives once, in the app shell. Anything that wants it open, such as the microphone in the search box,
// asks for it here, so no screen has to import the panel itself.
export type AssistantRequest = { text?: string; listen?: boolean };
type Listener = (request: AssistantRequest) => void;
const listeners = new Set<Listener>();

export function onAssistantRequest(listener: Listener) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

// Returns false when no panel is mounted, so the caller can fall back to a screen.
export function openAssistant(request: AssistantRequest = {}) {
  if (!listeners.size) return false;
  listeners.forEach((listener) => listener(request));
  return true;
}
