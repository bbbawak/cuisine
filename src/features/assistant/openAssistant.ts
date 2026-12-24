import type { CookingControls } from '@/features/voice/liveToolBridge';

// Chloe lives once in the app shell. Mic entries ask here so screens never import the panel.
export type AssistantRequest = {
  text?: string;
  listen?: boolean;
  resume?: boolean;
  recipeId?: string;
  recipeRevision?: string;
  servings?: number;
  history?: { role: 'user' | 'assistant'; text: string }[];
  getStep?: () => number;
  markCookStep?: () => void;
  finishCook?: (status: 'finished' | 'ended') => Promise<boolean>;
  getCookView?: () => {
    title: string;
    step: number;
    total: number;
    instruction: string;
    timers: { id: string; label: string; seconds: number; running: boolean }[];
  };
  cooking?: CookingControls;
  /** Full-screen Chloe Mode (storyboard immersive voice). Default true for listen. */
  immersive?: boolean;
  returnTo?: { pathname?: string; scrollY?: number; q?: string };
};
type Listener = (request: AssistantRequest) => void;
type RequestFilter = (request: AssistantRequest) => boolean;
const listeners = new Map<Listener, RequestFilter>();
type OpenWatcher = (open: boolean) => void;
const openWatchers = new Set<OpenWatcher>();
let chloeModeOpen = false;

/** Tab chrome hides while immersive Chloe covers the screen. */
export function setChloeModeOpen(open: boolean) {
  if (chloeModeOpen === open) return;
  chloeModeOpen = open;
  openWatchers.forEach((watch) => watch(open));
}

export function onChloeModeOpenChange(watch: OpenWatcher) {
  openWatchers.add(watch);
  watch(chloeModeOpen);
  return () => { openWatchers.delete(watch); };
}

export function onAssistantRequest(listener: Listener, accepts: RequestFilter = () => true) {
  listeners.set(listener, accepts);
  return () => { listeners.delete(listener); };
}

// Returns false when no panel is mounted, so the caller can fall back to a screen.
export function openAssistant(request: AssistantRequest = {}) {
  const target = { immersive: true, ...request };
  const recipients = [...listeners.entries()].filter(([, accepts]) => accepts(target));
  if (!recipients.length) return false;
  recipients.forEach(([listener]) => listener(target));
  return true;
}

/** Open immersive Chloe Mode (mic-first). Falls back to dock/assistant if nothing is mounted. */
export function openChloeMode(request: Omit<AssistantRequest, 'immersive'> = {}) {
  return openAssistant({ listen: true, immersive: true, ...request });
}
