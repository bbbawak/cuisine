export const lightColors = {
  background: '#FFF7ED',
  surface: '#FFFFFF',
  surfaceSoft: '#DCFCE7',
  text: '#1F2937',
  textMuted: '#4B5563',
  line: '#E7E5E4',
  accent: '#147A4A',
  accentFill: '#147A4A',
  onAccent: '#FFFFFF',
  accentSoft: '#DCFCE7',
  success: '#147A4A',
  successSoft: '#DCFCE7',
  warning: '#C2410C',
  warningSoft: '#FFEDD5',
  orange: '#C2410C',
  error: '#9E2F2A',
  errorSoft: '#F8E6E4',
  skeleton: '#F3EDE4',
  wash: '#DCFCE7',
  washInk: '#1F2937',
  washMuted: '#4B5563',
} as const;

export const darkColors = {
  background: '#1C1714',
  surface: '#2C2622',
  surfaceSoft: '#3A322C',
  text: '#F6F1EA',
  textMuted: '#D5C6B8',
  line: '#463D36',
  accent: '#8FE0B0',
  accentFill: '#147A4A',
  onAccent: '#FFFFFF',
  accentSoft: '#1A5C3B',
  success: '#8FE0B0',
  successSoft: '#1B5C40',
  warning: '#F6B27A',
  warningSoft: '#4A2E1C',
  orange: '#F97316',
  error: '#F0A8A2',
  errorSoft: '#3A2422',
  skeleton: '#3A332E',
  wash: '#147A4A',
  washInk: '#FFFFFF',
  washMuted: '#E7F8EF',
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
