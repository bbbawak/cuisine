export type Advice = { id: string; urgent: boolean; say: string; ask: string; steps: string[]; cannotFix: boolean; pending: { id: string } | null };
export function detectProblem(text: string): string;
export function splash(recipe?: object): { text: string; ml: number; grounded: boolean; why: string };
export function troubleshoot(text: string, ctx?: { id?: string; recipe?: object; stepText?: string; evidence?: import('./readiness').Evidence; answer?: string }): Advice | null;
