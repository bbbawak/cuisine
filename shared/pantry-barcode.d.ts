export function productBarcode(value: unknown): string;
export function takeProductBarcode(ticket: { consumed: boolean }, value: unknown): string;
export function barcodeCameraState(permission: { granted: boolean; canAskAgain: boolean } | null,
  asking: boolean, failed: boolean): 'camera' | 'checking' | 'ask' | 'blocked';
export type WebProductDetector = { dispose?: () => void; detect(source: HTMLVideoElement): Promise<{ rawValue?: string }[]> };
export type WebProductDetectorConstructor = {
  new (options: { formats: string[] }): WebProductDetector;
  getSupportedFormats?: () => Promise<string[]>;
};
export function makeWebProductDetector(Detector?: WebProductDetectorConstructor): Promise<WebProductDetector | null>;
