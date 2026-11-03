export function discoveryPicks<T extends { id: string; cuisine?: string }>(recipes: T[], options?: { limit?: number; seed?: string }): T[];

export function discoverySchedule(keys: string[], options?: {limit?: number; seed?: string}): {key: string; visits: number}[];
