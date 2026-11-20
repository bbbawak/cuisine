// Cuisine — Atelier
// Discover: editorial light (Direction A). Cook Mode: solid craft (Direction B surfaces via wash).
// Photography carries richness. Type carries personality. Color stays restrained.
// Avoid purple AI gradients, cream+terracotta templates, and decorative glass everywhere.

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
  cta: '#C4513A',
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
  midnight: '#0F1C16',
  forest: '#17392C',
  ivory: '#F4F3EE',
  stone: '#A9A294',
  terracotta: '#C4513A',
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
  forest: '#CBE86B',
  ivory: '#102C20',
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
  card: 16,
  input: 14,
  button: 12,
  chip: 999,
  sheet: 24,
  tab: 14,
  glass: 20,
  hero: 0,
} as const;

export const motion = {
  micro: 160,
  tab: 220,
  sheet: 260,
  card: 240,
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
