import React, { useState } from 'react';
import { Image, Platform, StyleSheet, type ImageProps } from 'react-native';
import { photoCandidates } from '../../shared/card-photo';
import { getApiUrl } from '@/utils/api';

// The address to load for a slot that shows a picture at `cssWidth`. On the web a shipped picture loads its small
// copy. If that copy is missing (a dev server, an older build) the original loads instead, so a card never goes blank.
export function usePhotoUri(uri: string, cssWidth: number) {
  const web = Platform.OS === 'web';
  const options = photoCandidates(uri, cssWidth, { web, origin: web ? '' : getApiUrl() });
  const key = JSON.stringify(options);
  const [attempt, setAttempt] = useState({ key: '', step: 0 });
  const step = attempt.key === key ? attempt.step : 0;
  return {
    uri: options[step] || '',
    retried: () => {
      if (step + 1 >= options.length) return false;
      // A timeout and onError may both fire for one request. Advance at most once.
      setAttempt(previous => previous.key === key && previous.step > step ? previous : { key, step: step + 1 });
      return true;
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
