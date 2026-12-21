import React from 'react';

export function AppStage({ children }: { children: React.ReactNode; surround: string; canvas: string }) {
  // Real responsive layouts and dialogs use the device viewport; no 430px tablet frame.
  return <>{children}</>;
}
