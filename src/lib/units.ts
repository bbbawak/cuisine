import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';
import { defaultUnitSystem, UNIT_SYSTEMS, type UnitSystem } from '../../shared/units';

// One choice for the whole app, kept on this device. Until the cook chooses, a typed country may suggest a starting system.
// No location is read. U.S. kitchen units are the fallback when no country or preference has been provided.
const KEY = 'cuisine.units';
const listeners = new Set<(system: UnitSystem) => void>();
let current: UnitSystem | null = null;

async function read(): Promise<UnitSystem> {
  if (current) return current;
  try {
    const saved = await AsyncStorage.getItem(KEY);
    if (saved && (UNIT_SYSTEMS as string[]).includes(saved)) { current = saved as UnitSystem; return current; }
    const country = await AsyncStorage.getItem('cuisine.chefCountry');
    return country?.trim() ? defaultUnitSystem(country) : 'us';
  } catch { return 'us'; }
}

export function useUnitSystem(): [UnitSystem, (next: UnitSystem) => void] {
  const [system, setSystem] = useState<UnitSystem>(current || 'us');
  useEffect(() => {
    let live = true;
    read().then((value) => { if (live) setSystem(value); });
    listeners.add(setSystem);
    return () => { live = false; listeners.delete(setSystem); };
  }, []);
  const choose = useCallback((next: UnitSystem) => {
    current = next;
    AsyncStorage.setItem(KEY, next).catch(() => undefined);
    listeners.forEach((listener) => listener(next));
  }, []);
  return [system, choose];
}

export const UNIT_LABELS: Record<UnitSystem, string> = { written: 'As written', metric: 'Metric', us: 'US cups and oz' };
