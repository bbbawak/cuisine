import React from 'react';
import { Text, View } from 'react-native';
import { Page } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

const TIPS = [
  { title: 'Salt the water', body: 'Pasta water should taste like the sea. The noodles season themselves.' },
  { title: 'Dry the greens', body: 'Wet leaves steam instead of frying. Pat them dry before they hit the pan.' },
  { title: 'Taste at the end', body: 'Acid, salt, and fat are the last three checks before you serve.' },
  { title: 'Rest the rice', body: 'Turn the heat off and leave the lid on for ten minutes. The steam finishes it.' },
];

export default function TipsScreen() {
  const { colors } = useTheme();
  return (
    <Page title="Cooking tips">
      {TIPS.map((tip) => (
        <View key={tip.title} style={{ backgroundColor: colors.clearLight, borderWidth: 1, borderColor: colors.glassLine, borderRadius: 18, padding: 16, gap: 6 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 20 }}>{tip.title}</Text>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 21 }}>{tip.body}</Text>
        </View>
      ))}
    </Page>
  );
}
