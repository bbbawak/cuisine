export function productBarcode(value: unknown): string;
export function takeProductBarcode(ticket: { consumed: boolean }, value: unknown): string;
export function barcodeCameraState(permission: { granted: boolean; canAskAgain: boolean } | null,
  asking: boolean, failed: boolean): 'camera' | 'checking' | 'ask' | 'blocked';
