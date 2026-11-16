import type { Criteria, Evidence } from './readiness';
export type CookSnapshot = {
  now?: number;
  recipe?: { title?: string; ingredients?: { name: string; amount?: string | number; unit?: string; note?: string }[]; steps?: string[]; substitutions?: string[] };
  step: number;
  mode?: 'guided' | 'ask' | 'coach';
  paused?: boolean;
  timers?: { id: string; label: string; seconds: number; running?: boolean }[];
  stepIngredients?: { name: string; amount?: string | number; unit?: string }[];
  criteria?: Criteria | null;
  evidence?: Evidence & { warnings?: string[] };
  elapsedSeconds?: number;
  timerFinished?: boolean;
  photo?: { summary: string; verdict: string } | null;
};
export type CookToolResult = { ok: boolean; error?: string; effects?: Record<string, unknown>[]; [key: string]: unknown };
export function runCookTool(name: string, args: Record<string, unknown>, snapshot: CookSnapshot): CookToolResult;
