export type NativeBarcodeCameraProps = {
  onCode: (code: string) => void;
  onClose: () => void;
};

// Browsers use the separate getUserMedia / BarcodeDetector flow in AddGroceries.
export function NativeBarcodeCamera(_props: NativeBarcodeCameraProps) {
  return null;
}
