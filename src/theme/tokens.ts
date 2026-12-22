// Cuisine — Atelier
// Discover: editorial light (Direction A). Cook Mode: solid craft (Direction B surfaces via wash).
// Photography carries richness. Type carries personality. Color stays restrained.
// Avoid purple AI gradients, cream+terracotta templates, and decorative glass everywhere.

export const lightColors = {
  background: '#F7F5F0',
  surface: '#FFFFFF',
  surfaceSoft: '#F0EEE7',
  text: '#192827',
  textMuted: '#5C6A62',
  line: '#DDDCD2',
  accent: '#214A37',
  accentFill: '#204735',
  onAccent: '#FFFFFF',
  accentSoft: '#E7EEE4',
  lime: '#D8F5BA',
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
  wash: '#132D24',
  washInk: '#F8F9F6',
  washMuted: '#C9D0C4',
  focus: '#192827',
  disabled: '#E4E6DE',
  cta: '#923D2D',
  onCta: '#FFFFFF',
  glass: 'rgba(250, 250, 247, 0.55)',
  glassStrong: 'rgba(255, 255, 255, 0.78)',
  glassDark: 'rgba(15, 28, 22, 0.42)',
  glassDarkStrong: 'rgba(15, 28, 22, 0.58)',
  clearLight: 'rgba(250, 250, 247, 0.22)',
  clearLightStrong: 'rgba(250, 250, 247, 0.38)',
  clearDark: 'rgba(15, 28, 22, 0.24)',
  clearDarkStrong: 'rgba(15, 28, 22, 0.40)',
  glassLine: 'rgba(255, 255, 255, 0.30)',
  glassLineDark: 'rgba(255, 255, 255, 0.22)',
  midnight: '#101415',
  forest: '#192827',
  ivory: '#F4F2EC',
  stone: '#A9A294',
  terracotta: '#923D2D',
} as const;

export const darkColors = {
  background: '#101415',
  surface: '#1B2224',
  surfaceSoft: '#252F31',
  text: '#F8F7F1',
  textMuted: '#B8C4CE',
  line: '#394649',
  accent: '#E2E9DF',
  accentFill: '#D8F5BA',
  onAccent: '#192224',
  accentSoft: '#252F31',
  lime: '#D8F5BA',
  olive: '#E2E9DF',
  success: '#9CC9AE',
  successSoft: '#22332B',
  warning: '#E3A285',
  warningSoft: '#3A2A22',
  orange: '#E3A285',
  gold: '#D9BE8C',
  goldSoft: '#3A3324',
  error: '#F0A8A2',
  errorSoft: '#3A2422',
  skeleton: '#252F31',
  wash: '#192224',
  washInk: '#F8F7F1',
  washMuted: '#B8C4CE',
  focus: '#D8F5BA',
  disabled: '#394649',
  cta: '#E07A62',
  onCta: '#192224',
  glass: 'rgba(23, 28, 25, 0.55)',
  glassStrong: 'rgba(23, 28, 25, 0.78)',
  glassDark: 'rgba(10, 13, 11, 0.42)',
  glassDarkStrong: 'rgba(10, 13, 11, 0.58)',
  clearLight: 'rgba(243, 245, 241, 0.18)',
  clearLightStrong: 'rgba(243, 245, 241, 0.32)',
  clearDark: 'rgba(10, 13, 11, 0.28)',
  clearDarkStrong: 'rgba(10, 13, 11, 0.44)',
  glassLine: 'rgba(255, 255, 255, 0.28)',
  glassLineDark: 'rgba(255, 255, 255, 0.18)',
  midnight: '#0A0D0B',
  forest: '#D8F5BA',
  ivory: '#192224',
  stone: '#A9A294',
  terracotta: '#E07A62',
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
  section: 48,
} as const;

export const elevation = {
  color: '#121814',
} as const;

export const radius = {
  card: 22,
  input: 14,
  button: 14,
  chip: 999,
  sheet: 28,
  tab: 14,
  glass: 24,
  hero: 0,
} as const;

export const motion = {
  micro: 160,
  tab: 220,
  sheet: 260,
  card: 180,
  step: 220,
  hero: 1100,
} as const;

export const size = {
  button: 48,
  chip: 44,
  tab: 64,
  icon: 20,
  touch: 44,
} as const;

export const glassPolicy = {
  overPhoto: 'clear',
  homeHero: 'clear',
  recipeHeroOverlay: 'clear',
  photoCaption: 'clear',
  pageChrome: 'solid',
  filtersOnIvory: 'solid',
  ingredients: 'solid',
  steps: 'solid',
  cookMode: 'solid',
  safety: 'solid',
  aiChefGuidance: 'solid',
} as const;
