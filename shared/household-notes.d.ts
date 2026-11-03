export type HouseholdNote = { level: 'warning' | 'note'; text: string };
export function ageInYears(value: unknown): number | null;
export function householdGroups(life: unknown): { baby: string[]; young: string[]; child: string[]; unknownChild: string[]; older: string[]; pregnant: boolean };
export function householdNotes(recipe: unknown, life: unknown): HouseholdNote[];
