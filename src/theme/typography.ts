import { TextStyle } from 'react-native';

// Atelier type system: Fraunces for brand/hero only; Figtree for UI and cook-step reading.
export const fontFamily = {
  display: 'Figtree_700Bold',
  displayBold: 'Figtree_700Bold',
  body: 'Figtree_400Regular',
  bodyMedium: 'Figtree_500Medium',
  bodySemi: 'Figtree_600SemiBold',
  bodyBold: 'Figtree_700Bold',
  serif: 'Fraunces_600SemiBold',
} as const;

export const type = {
  brand: {
    fontFamily: fontFamily.serif,
    fontSize: 28,
    lineHeight: 32,
    letterSpacing: -0.6,
  } satisfies TextStyle,
  hero: {
    fontFamily: fontFamily.serif,
    fontSize: 44,
    lineHeight: 50,
    letterSpacing: -1.2,
  } satisfies TextStyle,
  display: {
    fontFamily: fontFamily.serif,
    fontSize: 34,
    lineHeight: 40,
    letterSpacing: -0.8,
  } satisfies TextStyle,
  section: {
    fontFamily: fontFamily.display,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.4,
  } satisfies TextStyle,
  body: {
    fontFamily: fontFamily.body,
    fontSize: 16,
    lineHeight: 24,
  } satisfies TextStyle,
  cooking: {
    fontFamily: fontFamily.bodySemi,
    fontSize: 26,
    lineHeight: 34,
    letterSpacing: -0.2,
  } satisfies TextStyle,
  editorial: {
    fontFamily: fontFamily.serif,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.5,
  } satisfies TextStyle,
  meta: {
    fontFamily: fontFamily.bodySemi,
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0.2,
  } satisfies TextStyle,
  label: {
    fontFamily: fontFamily.bodySemi,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  } satisfies TextStyle,
} as const;
