import { TextStyle } from 'react-native';

// One family across headings, controls, and cooking instructions.
export const fontFamily = {
  display: 'Inter_700Bold',
  displayBold: 'Inter_700Bold',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemi: 'Inter_600SemiBold',
  bodyBold: 'Inter_700Bold',
} as const;

export const type = {
  brand: {
    fontFamily: fontFamily.display,
    fontSize: 28,
    lineHeight: 32,
    letterSpacing: -0.6,
  } satisfies TextStyle,
  hero: {
    fontFamily: fontFamily.display,
    fontSize: 56,
    lineHeight: 60,
    letterSpacing: -2.2,
  } satisfies TextStyle,
  display: {
    fontFamily: fontFamily.display,
    fontSize: 40,
    lineHeight: 44,
    letterSpacing: -1.4,
  } satisfies TextStyle,
  section: {
    fontFamily: fontFamily.display,
    fontSize: 24,
    lineHeight: 29,
    letterSpacing: -0.7,
  } satisfies TextStyle,
  body: {
    fontFamily: fontFamily.body,
    fontSize: 17,
    lineHeight: 25,
    letterSpacing: -0.2,
  } satisfies TextStyle,
  cooking: {
    fontFamily: fontFamily.bodySemi,
    fontSize: 26,
    lineHeight: 34,
    letterSpacing: -0.2,
  } satisfies TextStyle,
  editorial: {
    fontFamily: fontFamily.display,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.5,
  } satisfies TextStyle,
  meta: {
    fontFamily: fontFamily.bodySemi,
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: -0.1,
  } satisfies TextStyle,
  label: {
    fontFamily: fontFamily.bodySemi,
    fontSize: 14,
    lineHeight: 19,
    letterSpacing: -0.1,
  } satisfies TextStyle,
} as const;
