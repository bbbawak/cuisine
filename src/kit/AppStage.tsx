import React, { useEffect } from 'react';
import { Platform, useWindowDimensions as useDeviceWindow, View } from 'react-native';
import { DESKTOP_BREAK, PHONE_BREAK, PHONE_WIDTH } from '@/kit/appWindow';

/** Centers the phone preview on tablets. Phones and desktop workspaces use the available width. */
export function AppStage({ children, surround, canvas }: { children: React.ReactNode; surround: string; canvas: string }) {
  const device = useDeviceWindow();
  const framed = Platform.OS === 'web' && device.width > PHONE_BREAK && device.width < DESKTOP_BREAK;

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return undefined;
    const id = 'cuisine-phone-stage';
    if (!framed) {
      document.getElementById(id)?.remove();
      document.body.style.backgroundColor = '';
      return undefined;
    }
    let style = document.getElementById(id) as HTMLStyleElement | null;
    if (!style) {
      style = document.createElement('style');
      style.id = id;
      document.head.appendChild(style);
    }
    style.textContent = `body > div > [role="dialog"]{left:50%!important;right:auto!important;width:${PHONE_WIDTH}px!important;margin-left:-${PHONE_WIDTH / 2}px!important;}`;
    document.body.style.backgroundColor = surround;
    return () => {
      document.getElementById(id)?.remove();
      document.body.style.backgroundColor = '';
    };
  }, [framed, surround]);

  if (!framed) return <>{children}</>;
  return (
    <View style={{ flex: 1, backgroundColor: surround, alignItems: 'center' }}>
      <View style={{ width: PHONE_WIDTH, flex: 1, backgroundColor: canvas, overflow: 'hidden' }}>
        {children}
      </View>
    </View>
  );
}
