import { Platform, useWindowDimensions as useDeviceWindow } from 'react-native';

/** The installed app is a phone. The tablet browser preview uses that same width. */
export const PHONE_WIDTH = 430;
export const PHONE_BREAK = 520;
export const DESKTOP_BREAK = 1024;

export function phoneStageWidth(windowWidth: number) {
  if (Platform.OS !== 'web' || windowWidth <= PHONE_BREAK || windowWidth >= DESKTOP_BREAK) return windowWidth;
  return PHONE_WIDTH;
}

export function useWindowDimensions() {
  const window = useDeviceWindow();
  const width = phoneStageWidth(window.width);
  if (width === window.width) return window;
  return { ...window, width };
}
