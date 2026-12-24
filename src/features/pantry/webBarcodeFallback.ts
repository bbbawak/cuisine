import type { WebProductDetector } from '../../../shared/pantry-barcode';

// The browser-specific implementation is selected only by the web resolver.
export async function createWebBarcodeFallback(_signal: AbortSignal): Promise<WebProductDetector | null> {
  return null;
}
