import { useCallback } from 'react';
import { useFocusEffect } from 'expo-router';
import { kitchen } from '@/lib/kitchen';
import { useLoad } from '@/features/menu/ui';
export function usePantryInventory(){const load=useCallback(async()=>({stock:await kitchen.pantry(),preferences:await kitchen.discoveryPrefs(),life:await kitchen.life()}),[]);const state=useLoad(load);useFocusEffect(useCallback(()=>{state.reload();},[state.reload]));return state;}
