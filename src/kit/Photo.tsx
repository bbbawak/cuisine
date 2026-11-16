import React, { useEffect, useState } from 'react';
import { Image, Platform, StyleSheet, type ImageProps } from 'react-native';
import { cardPhoto, localVariant } from '../../shared/card-photo';

// The address to load for a slot that shows a picture at `cssWidth`. On the web a shipped picture loads its small
// copy. If that copy is missing (a dev server, an older build) the original loads instead, so a card never goes blank.
export function usePhotoUri(uri: string, cssWidth: number) {
  const [fallback, setFallback] = useState(false);
  useEffect(() => { setFallback(false); }, [uri]);
  const remote = cardPhoto(uri, cssWidth);
  const small = Platform.OS === 'web' && !fallback ? localVariant(uri, cssWidth) : '';
  // Returns true when the failure was the small copy, which the caller should not report as a broken picture.
  return { uri: small || remote, retried: () => { if (small) { setFallback(true); return true; } return false; } };
}

type PhotoProps = Omit<ImageProps, 'source'> & { uri: string; width?: number };

// An image that asks for the size its slot needs. Use it for recipe and dish pictures.
export function Photo({ uri, width, onError, style, ...props }: PhotoProps) {
  const flat = StyleSheet.flatten(style) as { width?: unknown } | undefined;
  const slot = width || (typeof flat?.width === 'number' ? flat.width : 640);
  const photo = usePhotoUri(uri, slot);
  return <Image {...props} style={style} source={{ uri: photo.uri }} onError={(event) => { if (!photo.retried()) onError?.(event); }} />;
}
