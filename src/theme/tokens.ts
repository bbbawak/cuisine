// Plum and warm cream, from the Cuisine mockup. Green stays for "ready" and success states, where it
// means something; every other accent is plum.
export const lightColors = {
  background: '#FBF7F4',
  surface: '#FFFFFF',
  surfaceSoft: '#F5EEF2',
  text: '#2A1E2C',
  textMuted: '#6B5E6E',
  line: '#EBE1E8',
  accent: '#6A2C6B',
  accentFill: '#5B2A5E',
  onAccent: '#FFFFFF',
  accentSoft: '#F4E9F2',
  success: '#2F6B4F',
  successSoft: '#E3EFE6',
  warning: '#A8543A',
  warningSoft: '#F8E9E1',
  orange: '#C87552',
  gold: '#C9A45C',
  goldSoft: '#F6EEDD',
  error: '#A33A2E',
  errorSoft: '#F8E6E4',
  skeleton: '#F1EAEE',
  wash: '#4A2350',
  washInk: '#FFFFFF',
  washMuted: '#E7D5E6',
} as const;

export const darkColors = {
  background: '#17121A',
  surface: '#211A24',
  surfaceSoft: '#2B222E',
  text: '#F4EEF3',
  textMuted: '#BEB1BE',
  line: '#372C3A',
  accent: '#D9A9D5',
  accentFill: '#7A3A7B',
  onAccent: '#FFFFFF',
  accentSoft: '#34253A',
  success: '#9CC9AE',
  successSoft: '#22332B',
  warning: '#E3A285',
  warningSoft: '#3A2A22',
  orange: '#E3A285',
  gold: '#D9BE8C',
  goldSoft: '#3A3324',
  error: '#F0A8A2',
  errorSoft: '#3A2422',
  skeleton: '#2B222E',
  wash: '#3A2342',
  washInk: '#F4EEF3',
  washMuted: '#CDB9CC',
} as const;

export type ThemeColors = {
  [K in keyof typeof lightColors]: string;
};

export const space = {
  screen: 22,
  section: 18,
} as const;

export const radius = {
  card: 20,
  input: 16,
  button: 16,
  chip: 999,
  sheet: 28,
  tab: 18,
} as const;

export const motion = {
  micro: 180,
  tab: 200,
  sheet: 280,
  card: 300,
  step: 240,
} as const;

export const size = {
  button: 54,
  chip: 38,
  tab: 68,
  icon: 20,
  touch: 44,
} as const;
