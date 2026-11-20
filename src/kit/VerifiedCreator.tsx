import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { VERIFIED_CHECK, verifiedCreator, verifiedCreators } from '../../shared/verified-creators.js';
import { useTheme } from '@/theme/ThemeProvider';

export function VerifiedMark({ username }: { username?: string }) {
  const creator = verifiedCreator(username);
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  if (!creator) return null;
  return (
    <View style={{ gap: 6 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={open ? 'Hide why this creator is verified' : 'Verified creator. Why verified'} onPress={() => setOpen((value) => !value)} style={{ alignSelf: 'flex-start', minHeight: 28, borderRadius: 999, paddingHorizontal: 8, justifyContent: 'center', backgroundColor: colors.accentSoft }}>
        <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 12 }}>Verified creator</Text>
      </Pressable>
      {open ? <Text style={{ color: colors.text, fontFamily: 'Figtree_400Regular', fontSize: 14, lineHeight: 20 }}>{creator.why || VERIFIED_CHECK}</Text> : null}
    </View>
  );
}

export function VerificationNote() {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  // Nobody is verified yet — do not show a Verified creator badge that contradicts its explanation.
  if (!verifiedCreators.length) {
    return (
      <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 14, lineHeight: 21 }}>
        {VERIFIED_CHECK} No cook has this badge yet.
      </Text>
    );
  }
  return (
    <View style={{ gap: 8 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={open ? 'Hide why verified' : 'Why verified'} onPress={() => setOpen((value) => !value)} style={{ alignSelf: 'flex-start', minHeight: 36, borderRadius: 999, paddingHorizontal: 12, justifyContent: 'center', borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }}>
        <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 13 }}>About verification</Text>
      </Pressable>
      {open ? <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 22 }}>{VERIFIED_CHECK}</Text> : null}
    </View>
  );
}
