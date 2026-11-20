// Three complete visual directions for Cuisine. Preview at /dev/directions.
// Selected production identity: Atelier (A for Discover + B craft for Cook).

export type DirectionId = 'A' | 'B' | 'C';

export type DirectionPalette = {
  id: DirectionId;
  name: string;
  promise: string;
  background: string;
  surface: string;
  surfaceSoft: string;
  text: string;
  textMuted: string;
  line: string;
  accent: string;
  accentFill: string;
  onAccent: string;
  accentSoft: string;
  signal: string;
  wash: string;
  washInk: string;
  radiusCard: number;
  radiusButton: number;
  radiusChip: number;
  heroMode: 'photo' | 'product' | 'atlas';
  display: 'serif' | 'sans';
};

export const DIRECTIONS: Record<DirectionId, DirectionPalette> = {
  A: {
    id: 'A',
    name: 'Editorial Culinary Luxury',
    promise: 'A quiet magazine for food. One photograph. One search. One clear next step.',
    background: '#FAFAF7',
    surface: '#FFFFFF',
    surfaceSoft: '#F0F2EC',
    text: '#121814',
    textMuted: '#5A635C',
    line: '#E4E6DF',
    accent: '#0F3D32',
    accentFill: '#0F3D32',
    onAccent: '#FFFFFF',
    accentSoft: '#E2EBE6',
    signal: '#0F3D32',
    wash: '#0F1C16',
    washInk: '#FAFAF7',
    radiusCard: 16,
    radiusButton: 12,
    radiusChip: 999,
    heroMode: 'photo',
    display: 'serif',
  },
  B: {
    id: 'B',
    name: 'Contemporary Product Minimalism',
    promise: 'An instrument for cooking. Precise type, charcoal canvas, one sharp signal.',
    background: '#0E1210',
    surface: '#171C19',
    surfaceSoft: '#222925',
    text: '#F3F5F1',
    textMuted: '#A7B0A9',
    line: '#2C3530',
    accent: '#D7E8A0',
    accentFill: '#CBE06A',
    onAccent: '#10160F',
    accentSoft: '#222925',
    signal: '#CBE06A',
    wash: '#0A0D0B',
    washInk: '#F3F5F1',
    radiusCard: 12,
    radiusButton: 10,
    radiusChip: 8,
    heroMode: 'product',
    display: 'sans',
  },
  C: {
    id: 'C',
    name: 'Immersive Global Food Atlas',
    promise: 'The world as a table. Place first, then the dish, then the cook.',
    background: '#F3EFE6',
    surface: '#FFFCF6',
    surfaceSoft: '#E8E2D4',
    text: '#1A1712',
    textMuted: '#6B6458',
    line: '#DDD5C6',
    accent: '#1F3A5F',
    accentFill: '#1F3A5F',
    onAccent: '#FFFFFF',
    accentSoft: '#E4EAF2',
    signal: '#C28A2E',
    wash: '#1A1712',
    washInk: '#F3EFE6',
    radiusCard: 20,
    radiusButton: 14,
    radiusChip: 999,
    heroMode: 'atlas',
    display: 'serif',
  },
};

// Locked production direction: Discover uses A's editorial light; Cook Mode uses B's solid craft.
export const SELECTED_DIRECTION: DirectionId = 'A';
export const COOK_DIRECTION: DirectionId = 'B';

export const SELECTION_REASON = [
  'A wins for originality and culinary emotion: photography and type do the work.',
  'B is stronger for Cook Mode and Creator Studio: precise, calm, kitchen-safe contrast.',
  'C is strong for atlas storytelling but risks visual chaos as country density grows.',
  'Hybrid: A tokens for Discover/Home/Recipe reading surfaces; B surfaces for Cook Mode chrome.',
  'Avoided the cream + terracotta + multi-pill cluster that already makes Cuisine feel generic.',
].join(' ');
