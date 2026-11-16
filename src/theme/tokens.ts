// Ivory paper, forest green actions, sage surfaces, and a small lime accent.
// Lime is for marks and highlights, never for paragraphs of text.
export const lightColors = {
  background: '#F4F3EE',
  surface: '#FFFFFF',
  surfaceSoft: '#E6EDD8',
  text: '#17392C',
  textMuted: '#5C6A62',
  line: '#E4E1D6',
  accent: '#17392C',
  accentFill: '#16382A',
  onAccent: '#FFFFFF',
  accentSoft: '#E5EDD8',
  lime: '#CBE86B',
  olive: '#3E5C3A',
  success: '#1F6B45',
  successSoft: '#E3EFE6',
  warning: '#8A4B12',
  warningSoft: '#F8E9E1',
  orange: '#8A4B12',
  gold: '#A6843D',
  goldSoft: '#F6EEDD',
  error: '#8E2F2A',
  errorSoft: '#F8E6E4',
  skeleton: '#E4E6DE',
  wash: '#143126',
  washInk: '#F4F3EE',
  washMuted: '#C9D0C4',
  focus: '#16382A',
  disabled: '#E4E6DE',
  // Terracotta for the one forward action in Cooking Mode. White text on it passes 4.5:1.
  cta: '#C4513A',
  onCta: '#FFFFFF',
} as const;

export const darkColors = {
  background: '#0E1C16',
  surface: '#173B2B',
  surfaceSoft: '#1E4634',
  text: '#F8F7F1',
  textMuted: '#C5D0C4',
  line: '#2A5340',
  accent: '#E5EBD6',
  accentFill: '#CBE86B',
  onAccent: '#102C20',
  accentSoft: '#1E4634',
  lime: '#CBE86B',
  olive: '#E5EBD6',
  success: '#9CC9AE',
  successSoft: '#22332B',
  warning: '#E3A285',
  warningSoft: '#3A2A22',
  orange: '#E3A285',
  gold: '#D9BE8C',
  goldSoft: '#3A3324',
  error: '#F0A8A2',
  errorSoft: '#3A2422',
  skeleton: '#1E4634',
  wash: '#102C20',
  washInk: '#F8F7F1',
  washMuted: '#C5D0C4',
  focus: '#CBE86B',
  disabled: '#2A5340',
  cta: '#E07A62',
  onCta: '#102C20',
} as const;

export type ThemeColors = {
  [K in keyof typeof lightColors]: string;
};

export const space = {
  4: 4,
  8: 8,
  12: 12,
  16: 16,
  20: 20,
  24: 24,
  32: 32,
  40: 40,
  48: 48,
  64: 64,
  screen: 20,
  section: 32,
} as const;

export const elevation = {
  color: '#102C20',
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
  micro: 140,
  tab: 200,
  sheet: 240,
  card: 200,
  step: 220,
} as const;

export const size = {
  button: 48,
  chip: 44,
  tab: 64,
  icon: 20,
  touch: 44,
} as const;
