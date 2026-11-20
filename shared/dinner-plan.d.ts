export type DinnerDish = { name: string; minutes: number; state: 'waiting' | 'running' | 'done'; startAt: number; finishAt: number };
export type DinnerTimer = { label: string; endsAt: number; alerted: boolean };
export type DinnerPlan = { targetAt: number; dishes: DinnerDish[]; timers: DinnerTimer[] };
export type DinnerResult = { ok: false; error: string } | {
  ok: true; targetAt: number; serveAt: number; target: string; estimatedServingTime: string; lateByMinutes: number;
  dishes: (DinnerDish & { start_label: string; finish_label: string; minutes_left?: number })[];
  timers: (DinnerTimer & { secondsLeft: number })[];
};
export function dinnerSnapshot(plan: DinnerPlan | null, now?: number): DinnerResult;
export function applyDinnerAction(plan: DinnerPlan | null, action: string, args: Record<string, unknown>, now?: number): { plan: DinnerPlan | null; result: DinnerResult };
