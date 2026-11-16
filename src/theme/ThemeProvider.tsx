import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import { darkColors, lightColors, ThemeColors } from './tokens';

export type ThemeChoice = 'system' | 'light' | 'dark';

const STORAGE_KEY = 'chefbuddy.theme';

type ThemeValue = {
  choice: ThemeChoice;
  scheme: 'light' | 'dark';
  colors: ThemeColors;
  setChoice: (choice: ThemeChoice) => void;
  toggle: () => void;
};

const ThemeContext = createContext<ThemeValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [choice, setChoiceState] = useState<ThemeChoice>('light');

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((saved) => {
      if (saved === 'light' || saved === 'dark' || saved === 'system') {
        setChoiceState(saved);
      }
    });
  }, []);

  const setChoice = (next: ThemeChoice) => {
    setChoiceState(next);
    AsyncStorage.setItem(STORAGE_KEY, next).catch(() => undefined);
  };

  // The attached look is the ivory paper. A dark operating system does not replace it.
  // Dark stays available when someone chooses it in settings.
  const scheme: 'light' | 'dark' = choice === 'dark' ? 'dark' : 'light';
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
  }, [colors.background, colors.text, colors.focus]);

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
