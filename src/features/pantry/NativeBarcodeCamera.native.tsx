import React, { useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import type { NativeBarcodeCameraProps } from './NativeBarcodeCamera';
import { barcodeCameraState, takeProductBarcode } from '../../../shared/pantry-barcode';

type Scanner = typeof import('expo-barcode-scanner').BarCodeScanner;

function loadBarcodeScanner(): Scanner | null {
  // Older app binaries do not have the native provider. Keep the rest of Pantry usable.
  try { return (require('expo-barcode-scanner') as typeof import('expo-barcode-scanner')).BarCodeScanner || null; }
  catch { return null; }
}

export function NativeBarcodeCamera(props: NativeBarcodeCameraProps) {
  const { colors } = useTheme();
  const [Scanner] = useState<Scanner | null>(loadBarcodeScanner);
  if (!Scanner) return <View style={{ gap: 8 }}>
    <Text accessibilityRole="alert" style={{ color: colors.error }}>This app build has no barcode camera. Type the barcode below or update the app.</Text>
    <Pressable accessibilityRole="button" onPress={props.onClose} style={{ minHeight: 44, justifyContent: 'center' }}>
      <Text style={{ color: colors.accent }}>Close barcode camera</Text>
    </Pressable>
  </View>;
  return <BarcodeCameraWithProvider {...props} Scanner={Scanner} />;
}

function BarcodeCameraWithProvider({ onCode, onClose, Scanner }: NativeBarcodeCameraProps & { Scanner: Scanner }) {
  const { colors } = useTheme();
  const [permission, requestPermission] = Scanner.usePermissions();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState(false);
  const ticket = useRef({ consumed: false });
  const state = barcodeCameraState(permission, asking, error);
  const knownTypes = Scanner.Constants.BarCodeType;
  const types = [knownTypes.ean8, knownTypes.ean13, knownTypes.upc_a, knownTypes.upc_e, knownTypes.itf14]
    .filter((type): type is string => typeof type === 'string');

  const allow = async () => {
    if (asking) return;
    setAsking(true);
    try { await requestPermission(); }
    catch { setError(true); }
    finally { setAsking(false); }
  };

  return <View style={{ gap: 8 }}>
    {state === 'camera' ? <>
      <Text style={{ color: colors.text }}>Center the printed product barcode in the frame.</Text>
      <Scanner type={Scanner.Constants.Type.back} barCodeTypes={types}
        style={{ width: '100%', height: 220, borderRadius: 16, overflow: 'hidden' }}
        accessibilityLabel="Product barcode camera"
        onBarCodeScanned={({ data }) => {
          const code = takeProductBarcode(ticket.current, data);
          if (code) onCode(code);
        }} />
    </> : null}
    {state === 'checking' ? <Text style={{ color: colors.text }}>Checking camera permission…</Text> : null}
    {state === 'ask' ? <Pressable accessibilityRole="button" onPress={() => void allow()} style={{ minHeight: 44, justifyContent: 'center' }}>
      <Text style={{ color: colors.accent }}>Allow barcode camera</Text>
    </Pressable> : null}
    {state === 'blocked' ? <Text accessibilityRole="alert" style={{ color: colors.error }}>Camera is unavailable. You can type the barcode below, or allow camera access in your device settings.</Text> : null}
    <Pressable accessibilityRole="button" onPress={onClose} style={{ minHeight: 44, justifyContent: 'center' }}>
      <Text style={{ color: colors.accent }}>Close barcode camera</Text>
    </Pressable>
  </View>;
}
