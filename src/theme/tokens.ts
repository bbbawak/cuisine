// Warm cream and olive. White cards on cream for separation; deep olive only for the main action in an area;
// terracotta as a small accent. Green stays for "ready" and success. The wash is a deep olive, used sparingly.
export const lightColors = {
  background: '#FAF8F3',
  surface: '#FFFFFF',
  surfaceSoft: '#F2EFE7',
  text: '#252820',
  textMuted: '#62665B',
  line: '#DADDD2',
  accent: '#485638',
  accentFill: '#485638',
  onAccent: '#FFFFFF',
  accentSoft: '#E9EEDF',
  success: '#2F6B4F',
  successSoft: '#E3EFE6',
  warning: '#9C482F',
  warningSoft: '#F8E9E1',
  orange: '#B9583C',
  gold: '#C9A45C',
  goldSoft: '#F6EEDD',
  error: '#A33A2E',
  errorSoft: '#F8E6E4',
  skeleton: '#ECE9E1',
  wash: '#2C3326',
  washInk: '#F7F6F2',
  washMuted: '#D5D8CC',
} as const;

export const darkColors = {
  background: '#171816',
  surface: '#22241F',
  surfaceSoft: '#2A2D26',
  text: '#F7F6F2',
  textMuted: '#C9CBBF',
  line: '#34382F',
  accent: '#C5D0A8',
  accentFill: '#66734F',
  onAccent: '#FFFFFF',
  accentSoft: '#2E3428',
  success: '#9CC9AE',
  successSoft: '#22332B',
  warning: '#E3A285',
  warningSoft: '#3A2A22',
  orange: '#E3A285',
  gold: '#D9BE8C',
  goldSoft: '#3A3324',
  error: '#F0A8A2',
  errorSoft: '#3A2422',
  skeleton: '#2A2D26',
  wash: '#2C3326',
  washInk: '#F7F6F2',
  washMuted: '#C9CBBF',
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
