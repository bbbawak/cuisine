export type VoiceIngredient = { name: string; amount?: string | number; unit?: string; note?: string };
export type VoiceTimer = { id: string; label: string; seconds: number; running?: boolean };
export type VoiceMode = 'guided' | 'ask' | 'coach';
export type VoicePending =
  | { type: 'confirm'; command: VoiceCommand; at: number }
  | { type: 'duration'; label: string; at: number }
  | { type: 'which'; at: number }
  | { type: 'trouble'; id: string; at: number }
  | { type: 'check'; id: string; at: number }
  | { type: 'reading'; at: number }
  | { type: 'unit'; value: number; at: number };
export type VoiceState = { pending: VoicePending | null; paused: boolean; mode: VoiceMode; rate: number; detail?: 'short' | 'full'; last: { text: string; at: number } };
export type VoiceCommand = { intent: string; args: Record<string, any>; exact: boolean; addressed: boolean; heard: string; text: string };
export type VoiceEffect =
  | { type: 'goto'; step: number }
  | { type: 'timer.add'; seconds: number; label: string }
  | { type: 'timer.cancel'; id: string }
  | { type: 'timer.cancelAll' }
  | { type: 'coach'; question: string }
  | { type: 'finish' }
  | { type: 'mic.off' }
  | { type: 'rate'; value: number }
  | { type: 'detail'; value: 'short' | 'full' }
  | { type: 'guidance'; paused: boolean }
  | { type: 'observe'; entries: { id: string; option: string }[] }
  | { type: 'temperature'; c: number; value: number; unit: 'C' | 'F' }
  | { type: 'mode'; value: VoiceMode }
  | { type: 'advice'; id: string; steps: string[]; urgent: boolean }
  | { type: 'hazard'; id: string }
  | { type: 'show'; subject: string };
export type VoiceContext = {
  now?: number;
  steps: string[];
  step: number;
  ingredients: VoiceIngredient[];
  stepIngredients?: VoiceIngredient[];
  timers?: VoiceTimer[];
  cue?: { minutes: number; purpose?: string } | null;
  substitutions?: string[];
  detail?: 'short' | 'full';
  recipe?: { title?: string; ingredients?: VoiceIngredient[]; steps?: string[] };
  criteria?: import('./readiness').Criteria | null;
  evidence?: import('./readiness').Evidence;
  elapsedSeconds?: number;
  timerFinished?: boolean;
  pantry?: { on: boolean; label: string; lines?: { name: string; state: string; text?: string }[]; stale?: string[] } | null;
};
export type VoiceTurn = { state: VoiceState; say: string; effects: VoiceEffect[]; heard: string; status: string };
export const STATE_CHANGING: Set<string>;
export const HELP_LINE: string;
export const DONENESS_LINE: string;
export function normalize(text: string): string;
export function digitize(text: string): string;
export function parseDuration(text: string): number | { vague: true; out?: boolean } | null;
export function spokenDuration(seconds: number): string;
export function spokenAmount(item: VoiceIngredient): string;
export function speakable(text: string, limit?: number): string;
export function parseVoiceCommand(raw: string): VoiceCommand;
export function parseYesNo(raw: string): 'yes' | 'no' | '';
export function initialVoiceState(overrides?: Partial<VoiceState>): VoiceState;
export function handleUtterance(state: VoiceState, utterance: string | { text: string; confidence?: number }, ctx: VoiceContext): VoiceTurn;
