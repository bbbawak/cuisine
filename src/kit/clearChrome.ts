import { Platform, type ViewStyle } from 'react-native';

// Shared clear-glass chrome: real alpha, no blur. Food / page show through.
export const noBlur = Platform.OS === 'web'
  ? ({ backdropFilter: 'none', WebkitBackdropFilter: 'none' } as ViewStyle)
  : null;

export function clearChip(selected: boolean, colors: {
  accentFill: string;
  clearLight: string;
  clearLightStrong: string;
  glassLine: string;
  forest: string;
}): ViewStyle {
  return {
    borderWidth: 1,
    borderColor: selected ? colors.forest : colors.glassLine,
    backgroundColor: selected ? colors.accentFill : colors.clearLight,
    ...((noBlur || {}) as object),
  };
}

export function clearRound(colors: { clearLightStrong: string; glassLine: string }): ViewStyle {
  return {
    backgroundColor: colors.clearLightStrong,
    borderWidth: 1,
    borderColor: colors.glassLine,
    ...((noBlur || {}) as object),
  };
}

export function clearPanel(colors: { clearLightStrong: string; glassLine: string }, strong = false): ViewStyle {
  return {
    backgroundColor: strong ? colors.clearLightStrong : colors.clearLightStrong,
    borderWidth: 1,
    borderColor: colors.glassLine,
    ...((noBlur || {}) as object),
  };
}

export function clearDarkPanel(colors: { clearDark: string; clearDarkStrong: string; glassLine: string }, strong = false): ViewStyle {
  return {
    backgroundColor: strong ? colors.clearDarkStrong : colors.clearDark,
    borderWidth: 1,
    borderColor: colors.glassLine,
    ...((noBlur || {}) as object),
  };
}
