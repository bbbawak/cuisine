import React, { useEffect, useState } from 'react';
import { Image, Platform, StyleSheet, type ImageProps } from 'react-native';
import { cardPhoto, localVariant } from '../../shared/card-photo';

// The address to load for a slot that shows a picture at `cssWidth`. On the web a shipped picture loads its small
// copy. If that copy is missing (a dev server, an older build) the original loads instead, so a card never goes blank.
export function usePhotoUri(uri: string, cssWidth: number) {
  const [step, setStep] = useState(0);
  useEffect(() => { setStep(0); }, [uri, cssWidth]);
  const remote = cardPhoto(uri, cssWidth);
  // Prefer the sized WebP for this slot, then the smallest WebP, then the remote card URL, then the original.
  // Always keep the original as a last resort so a missing sized copy never leaves a blank plate.
  const sized = Platform.OS === 'web' ? localVariant(uri, cssWidth) : '';
  const tiny = Platform.OS === 'web' ? localVariant(uri, 160) : '';
  const original = String(uri || '').trim();
  const options = [sized, tiny, remote, original].filter((item, index, list) => item && list.indexOf(item) === index);
  const current = options[Math.min(step, Math.max(0, options.length - 1))] || remote || original;
  // Returns true when another candidate remains, so the caller does not treat this as a broken picture yet.
  return {
    uri: current,
    retried: () => {
      if (step + 1 < options.length) { setStep(step + 1); return true; }
      return false;
    },
  };
}

type PhotoProps = Omit<ImageProps, 'source'> & { uri: string; width?: number };

// An image that asks for the size its slot needs. Use it for recipe and dish pictures.
export function Photo({ uri, width, onError, style, ...props }: PhotoProps) {
  const flat = StyleSheet.flatten(style) as { width?: unknown } | undefined;
  const slot = width || (typeof flat?.width === 'number' ? flat.width : 640);
  const photo = usePhotoUri(uri, slot);
  return <Image {...props} style={style} source={{ uri: photo.uri }} onError={(event) => { if (!photo.retried()) onError?.(event); }} />;
}
