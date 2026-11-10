// Warm cream and olive. White cards on cream for separation; deep olive only for the main action in an area;
// terracotta as a small accent. Green stays for "ready" and success. The wash is a deep olive, used sparingly.
export const lightColors = {
  background: '#FDFCF9',
  surface: '#FFFFFF',
  surfaceSoft: '#F3F1E9',
  text: '#17211A',
  textMuted: '#6D756F',
  line: '#E4E4DC',
  accent: '#183E2D',
  accentFill: '#183E2D',
  onAccent: '#FFFFFF',
  accentSoft: '#E9EFD7',
  lime: '#B8D64A',
  olive: '#596B2D',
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
  wash: '#10251B',
  washInk: '#F7F6F2',
  washMuted: '#C9D0C4',
} as const;

export const darkColors = {
  background: '#171816',
  surface: '#22241F',
  surfaceSoft: '#2A2D26',
  text: '#F7F6F2',
  textMuted: '#C9CBBF',
  line: '#34382F',
  accent: '#C5D0A8',
  accentFill: '#3E4F32',
  onAccent: '#F7F6F2',
  accentSoft: '#2E3428',
  lime: '#C6DE6A',
  olive: '#C5D0A8',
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

export const elevation = {
  color: '#1A1D16',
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
