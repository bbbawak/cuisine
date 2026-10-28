import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Platform, useColorScheme } from 'react-native';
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
  const system = useColorScheme();
  const [choice, setChoiceState] = useState<ThemeChoice>('system');

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((saved) => {
      if (saved === 'light' || saved === 'dark' || saved === 'system') {
        setChoiceState(saved);
      }
    });
    if (Platform.OS === 'web' && !document.getElementById('chefbuddy-focus')) {
      const style = document.createElement('style');
      style.id = 'chefbuddy-focus';
      style.textContent = ':focus-visible{outline:3px solid currentColor;outline-offset:3px}';
      document.head.appendChild(style);
    }
  }, []);

  const setChoice = (next: ThemeChoice) => {
    setChoiceState(next);
    AsyncStorage.setItem(STORAGE_KEY, next).catch(() => undefined);
  };

  const scheme: 'light' | 'dark' =
    choice === 'system' ? (system === 'dark' ? 'dark' : 'light') : choice;

  const value = useMemo<ThemeValue>(
    () => ({
      choice,
      scheme,
      colors: scheme === 'dark' ? darkColors : lightColors,
      setChoice,
      toggle: () => setChoice(scheme === 'dark' ? 'light' : 'dark'),
    }),
    [choice, scheme]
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
