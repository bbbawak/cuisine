import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useEffect, useMemo, useState, useRef } from 'react';
import { Platform, useColorScheme } from 'react-native';
import { darkColors, lightColors, ThemeColors } from './tokens';

export type ThemeChoice = 'system' | 'light' | 'dark';

const STORAGE_KEY = 'chefbuddy.theme';
export const DEFAULT_APPEARANCE: ThemeChoice = 'light';
export function isThemeChoice(value: unknown): value is ThemeChoice { return value === 'light' || value === 'dark' || value === 'system'; }
function initialChoice(): ThemeChoice {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try { const stored = window.localStorage.getItem(STORAGE_KEY); if (isThemeChoice(stored)) return stored; } catch {}
  }
  return DEFAULT_APPEARANCE;
}

type ThemeValue = {
  choice: ThemeChoice;
  scheme: 'light' | 'dark';
  colors: ThemeColors;
  setChoice: (choice: ThemeChoice) => void;
  toggle: () => void;
};

const ThemeContext = createContext<ThemeValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [choice, setChoiceState] = useState<ThemeChoice>(initialChoice)
  const choiceRevision = useRef(0);
  const systemScheme = useColorScheme();

  useEffect(() => {
    let active = true;
    const revision = choiceRevision.current;
    AsyncStorage.getItem(STORAGE_KEY).then(saved => {
      if (active && revision === choiceRevision.current && isThemeChoice(saved)) setChoiceState(saved);
    }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  const setChoice = (next: ThemeChoice) => {
    choiceRevision.current += 1;
    setChoiceState(next);
    AsyncStorage.setItem(STORAGE_KEY, next).catch(() => undefined);
  };

  const scheme: 'light' | 'dark' = choice === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : choice;
  const colors = scheme === 'dark' ? darkColors : lightColors;

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const style = document.getElementById('chefbuddy-focus') ?? document.createElement('style');
    style.id = 'chefbuddy-focus';
    style.textContent = `html,body,#root{background:${colors.background};min-height:100%}body{color:${colors.text}}button:focus-visible,a:focus-visible,[role="button"]:focus-visible,[tabindex]:focus-visible{outline:3px solid ${colors.focus};outline-offset:3px}`;
    document.head.appendChild(style);
    document.documentElement.style.backgroundColor = colors.background;
    document.body.style.backgroundColor = colors.background;
    document.body.style.color = colors.text;
    document.documentElement.style.colorScheme = scheme;
    document.documentElement.dataset.cuisineAppearance = choice;
    document.documentElement.dataset.cuisineColorScheme = scheme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', colors.background);
  }, [colors.background, colors.text, colors.focus, scheme, choice]);

  const value = useMemo<ThemeValue>(
    () => ({
      choice,
      scheme,
      colors,
      setChoice,
      toggle: () => setChoice(scheme === 'dark' ? 'light' : 'dark'),
    }),
    [choice, scheme, colors]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  const value = useContext(ThemeContext);
  if (!value) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return value;
}
