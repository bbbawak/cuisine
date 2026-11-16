export type UnitSystem = 'written' | 'metric' | 'us';
export const UNIT_SYSTEMS: UnitSystem[];
export function convertForDisplay(amount: string | number, unit: string, system: UnitSystem | string | undefined): { amount: string; unit: string; converted: boolean };
export function addOtherTemperature(text: string, system: UnitSystem | string | undefined): string;
export function defaultUnitSystem(country: string): UnitSystem;
export function addOtherAmounts(text: string, system: UnitSystem): string;
