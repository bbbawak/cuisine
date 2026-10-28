export const COLORS = {
  background: '#F8F9FB',
  primary: '#FF7043',
  secondary: '#4FC3F7',
  tertiary: '#81C784',
  accent: '#FFD54F',
  error: '#E57373',
  success: '#4CAF50',
  white: '#fff',
  black: '#222',
  lightGray: '#F0F1F3',
  gray: '#B0B3B8',
  darkGray: '#666',
  text: {
    primary: '#222',
    secondary: '#666',
    tertiary: '#AAA',
    light: '#fff',
  },
  shadow: 'rgba(0,0,0,0.08)',
};

export const DARK_COLORS = {
  background: '#181A20',
  primary: '#FF7043',
  secondary: '#4FC3F7',
  tertiary: '#81C784',
  accent: '#FFD54F',
  error: '#E57373',
  white: '#222',
  black: '#fff',
  lightGray: '#23242A',
  gray: '#444',
  darkGray: '#AAA',
  text: {
    primary: '#fff',
    secondary: '#AAA',
    tertiary: '#666',
    light: '#222',
  },
  shadow: 'rgba(0,0,0,0.18)',
};

export const SIZES = {
  // Global sizes
  base: 8,
  small: 12,
  font: 14,
  medium: 16,
  large: 18,
  xl: 24,
  xxl: 32,
  xxxl: 42,

  // Font sizes
  h1: 32,
  h2: 26,
  h3: 22,
  h4: 16,
  h5: 14,
  body1: 18,
  body2: 16,
  body3: 14,
  body4: 10,
  caption: 12,
};

export const FONTS = {
  regular: 'System',
  medium: 'System',
  bold: 'System',
};

export const SHADOWS = {
  small: {
    shadowColor: COLORS.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 2,
  },
  medium: {
    shadowColor: COLORS.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 4,
  },
  large: {
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 8,
    },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 8,
  },
};

export const SPACING = {
  xs: 4,
  s: 8,
  m: 16,
  l: 24,
  xl: 32,
  xxl: 40,
};

const theme = { COLORS, SIZES, FONTS, SHADOWS, SPACING };

export default theme;
