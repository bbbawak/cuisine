export function readNumber(text: unknown): number;
export function stepMentions(text: string, ingredients?: { name: string; amount: string; unit?: string }[]): { index: number; value: number; unit: string; start: number; end: number }[];
export function scaleStepText(text: string, ingredients?: { name: string; amount: string; unit?: string }[], factor?: number): string;
