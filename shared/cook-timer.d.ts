export type CookTimer = {
  step: number;
  remaining: number;
  endsAt: number | null;
  id?: string;
  cue?: number;
  purpose?: string;
  recipeId?: string;
  recipeTitle?: string;
  duration?: number;
  alerted?: boolean;
  manual?: boolean;
};
export function timerSeconds(timer: CookTimer | null, now?: number): number | null;
export function pauseTimer(timer: CookTimer | null, now?: number): CookTimer | null;
export function resumeTimer(timer: CookTimer | null, now?: number): CookTimer | null;
export function extendTimer(timer: CookTimer | null, seconds: number, now?: number): CookTimer | null;
export function resetTimer(timer: CookTimer | null): CookTimer | null;
export function startCookTimer(timers: CookTimer[], next: CookTimer, now?: number): CookTimer[];
