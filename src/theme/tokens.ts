export const lightColors = {
  background: '#F7F5EF',
  surface: '#FFFFFF',
  surfaceSoft: '#EEF1EB',
  text: '#25352C',
  textMuted: '#606D63',
  line: '#E0E5DC',
  accent: '#2E5140',
  accentFill: '#2E5140',
  onAccent: '#FFFFFF',
  accentSoft: '#EAF0E7',
  success: '#2F6B4F',
  successSoft: '#E3EFE6',
  warning: '#A85A3A',
  warningSoft: '#F8E9E1',
  orange: '#C87552',
  gold: '#C6A46B',
  goldSoft: '#F5EEDF',
  error: '#A33A2E',
  errorSoft: '#F8E6E4',
  skeleton: '#EFEDE6',
  wash: '#2E5140',
  washInk: '#FFFFFF',
  washMuted: '#D9E5DC',
} as const;

export const darkColors = {
  background: '#141816',
  surface: '#1D2320',
  surfaceSoft: '#26302B',
  text: '#F2F1EC',
  textMuted: '#B4BCB6',
  line: '#2F3833',
  accent: '#9CC9AE',
  accentFill: '#2F6B4F',
  onAccent: '#FFFFFF',
  accentSoft: '#22332B',
  success: '#9CC9AE',
  successSoft: '#22332B',
  warning: '#E3A285',
  warningSoft: '#3A2A22',
  orange: '#E3A285',
  gold: '#D9BE8C',
  goldSoft: '#3A3324',
  error: '#F0A8A2',
  errorSoft: '#3A2422',
  skeleton: '#26302B',
  wash: '#22332B',
  washInk: '#F2F1EC',
  washMuted: '#B4BCB6',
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
