import { useWindowDimensions as useDeviceWindow } from 'react-native';

export const PHONE_WIDTH = 430;
export const PHONE_BREAK = 520;
export const DESKTOP_BREAK = 1024;

// Retain the exported helper for consumers, but use the actual available viewport.
// Tablets and resizable desktop windows are not simulated phones.
export function phoneStageWidth(windowWidth: number) {
  return windowWidth;
}

export function useWindowDimensions() {
  return useDeviceWindow();
}
