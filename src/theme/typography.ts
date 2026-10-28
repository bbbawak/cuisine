import { TextStyle } from 'react-native';

export const fontFamily = {
  display: 'Fraunces_600SemiBold',
  displayBold: 'Fraunces_700Bold',
  body: 'Figtree_400Regular',
  bodyMedium: 'Figtree_500Medium',
  bodySemi: 'Figtree_600SemiBold',
  bodyBold: 'Figtree_700Bold',
} as const;

export const type = {
  display: {
    fontFamily: fontFamily.display,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.6,
  } satisfies TextStyle,
  section: {
    fontFamily: fontFamily.display,
    fontSize: 19,
    lineHeight: 24,
    letterSpacing: -0.38,
  } satisfies TextStyle,
  body: {
    fontFamily: fontFamily.body,
    fontSize: 16,
    lineHeight: 22,
  } satisfies TextStyle,
  cooking: {
    fontFamily: fontFamily.bodyMedium,
    fontSize: 21,
    lineHeight: 28,
  } satisfies TextStyle,
  meta: {
    fontFamily: fontFamily.bodySemi,
    fontSize: 13,
    lineHeight: 18,
  } satisfies TextStyle,
} as const;
