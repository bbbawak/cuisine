export type ExpiryItem = { id: string; name: string; date: string; days: number };
export function dateIndex(value: unknown): number | null;
export function pantryExpiries(items: { id: string; name: string; expires?: string }[], now?: Date, within?: number): ExpiryItem[];
export function expiryAlertKey(item: ExpiryItem): string;
