import React, { useEffect } from 'react';
import { Platform } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

export function BotanicalBackdrop() {
  const { scheme } = useTheme();
  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    const scrim = scheme === 'dark' ? 'linear-gradient(rgba(28,23,20,0.82), rgba(28,23,20,0.82)), ' : '';
    const nodes = [document.documentElement, document.body, document.getElementById('root')].filter(Boolean) as HTMLElement[];
    const previous = nodes.map((node) => node.getAttribute('style'));
    nodes.forEach((node) => {
      node.style.backgroundColor = '#E4EBE3';
      node.style.backgroundImage = `${scrim}url(/herb-kitchen.png)`;
      node.style.backgroundRepeat = 'no-repeat';
      node.style.backgroundPosition = 'center';
      node.style.backgroundSize = 'cover';
      node.style.backgroundAttachment = 'fixed';
    });
    return () => {
      nodes.forEach((node, index) => {
        const saved = previous[index];
        if (saved === null) node.removeAttribute('style');
        else node.setAttribute('style', saved);
      });
    };
  }, [scheme]);
  return null;
}
