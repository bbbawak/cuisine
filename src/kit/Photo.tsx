import React, { useState } from 'react';
import { Image, Platform, StyleSheet, type ImageProps } from 'react-native';
import { cardPhoto, localVariant } from '../../shared/card-photo';
import { getApiUrl } from '@/utils/api';

// The address to load for a slot that shows a picture at `cssWidth`. On the web a shipped picture loads its small
// copy. If that copy is missing (a dev server, an older build) the original loads instead, so a card never goes blank.
export function usePhotoUri(uri: string, cssWidth: number) {
  const key = `${uri}|${cssWidth}`;
  const [attempt, setAttempt] = useState({ key, step: 0 });
  const step = attempt.key === key ? attempt.step : 0;
  const original = String(uri || '').trim();
  // A root-relative asset loads in a browser, but native Image needs a full URL.
  // Keep web's same-origin URLs and use the configured host for native media.
  const absolute = (source: string) => Platform.OS !== 'web' && /^\/(?:photos|media)\//i.test(source)
    ? getApiUrl().replace(/\/$/, '') + source : source;
  const sized = Platform.OS === 'web' ? localVariant(original, cssWidth) : '';
  const remote = cardPhoto(original, cssWidth);
  const tiny = Platform.OS === 'web' ? localVariant(original, 160) : '';
  const options = [sized, remote, original, tiny].filter(Boolean).map(absolute)
    .filter((item, index, list) => list.indexOf(item) === index);
  const current = options[Math.min(step, Math.max(0, options.length - 1))] || '';
  return {
    uri: current,
    retried: () => {
      if (step + 1 >= options.length) return false;
      // A timeout and onError can arrive for the same URL; advance only once.
      setAttempt(previous => {
        if (previous.key === key && previous.step > step) return previous;
        return { key, step: step + 1 };
      });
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
