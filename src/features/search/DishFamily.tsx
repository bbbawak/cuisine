import { useRouter } from 'expo-router';
import { useWindowDimensions } from '@/kit/appWindow';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { useReduceMotion } from '@/kit/useReduceMotion';

type Member = {
  id: string;
  name: string;
  native?: string;
  summary: string;
  also?: string;
  query: string;
  country?: string;
  recipeId?: string;
  recipeCount: number;
  proposed?: boolean;
  place?: string;
};

export type DishFamilyView = {
  id: string;
  name: string;
  cuisine?: string;
  summary: string;
  members: Member[];
};

function countLabel(member: Member) {
  if (member.recipeCount > 0) return `${member.recipeCount} ${member.recipeCount === 1 ? 'recipe' : 'recipes'}`;
  if (member.recipeId) return 'Recipe in Cuisine';
  if (member.proposed) return 'AI-assisted draft';
  return 'Cuisine can write an AI-assisted recipe';
}

export function DishFamily({ family, onDraft }: { family: DishFamilyView; onDraft?: (member: Member) => void }) {
  const { colors } = useTheme();
  const router = useRouter();
  const reduce = useReduceMotion();
  const wide = useWindowDimensions().width >= 720;
  const open = (member: Member) => {
    if (member.recipeId && member.recipeCount < 2) router.push(`/home/recipe/${encodeURIComponent(member.recipeId)}` as never);
    else if (member.proposed && onDraft) onDraft(member);
    else router.push(`/explore?q=${encodeURIComponent(member.query)}&mode=all` as never);
  };
  return <View style={{ gap: 12 }}>
    {family.cuisine ? <Text style={{ color: colors.textMuted, fontFamily: 'Inter_600SemiBold', fontSize: 13 }}>{family.cuisine}</Text> : null}
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
      {family.members.map((member) => <StyleCard key={`${member.id}:${member.name}`} member={member} wide={wide} reduce={reduce} onPress={() => open(member)} />)}
    </View>
  </View>;
}

function StyleCard({ member, wide, reduce, onPress }: { member: Member; wide: boolean; reduce: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const [hot, setHot] = useState(false);
  const action = member.proposed && member.recipeCount < 1 ? 'Write recipe' : 'View recipes';
  const label = `${member.name}. ${countLabel(member)}. ${action}`;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} onHoverIn={() => setHot(true)} onHoverOut={() => setHot(false)} style={({ pressed }) => [{ width: wide ? '31%' : '100%', minWidth: wide ? 210 : 0, flexGrow: 1, gap: 8, padding: 18, borderRadius: 22, borderWidth: 0, backgroundColor: pressed || hot ? colors.surfaceSoft : colors.accentSoft, transform: [{ scale: pressed && !reduce ? 0.99 : 1 }] }, reduce ? null : ({ transitionProperty: 'transform, background-color', transitionDuration: '160ms' } as object)]}>
    <Text style={{ color: colors.text, fontFamily: 'Inter_700Bold', fontSize: 18 }}>{member.name}{member.native ? <Text style={{ color: colors.textMuted, fontFamily: 'Inter_400Regular', fontSize: 14 }}>{`  ${member.native}`}</Text> : null}</Text>
    <Text style={{ color: colors.textMuted, fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 20 }}>{member.summary}</Text>
    {member.also ? <Text style={{ color: colors.text, fontFamily: 'Inter_600SemiBold', fontSize: 13 }}>{member.also}</Text> : null}
    <Text style={{ color: colors.textMuted, fontFamily: 'Inter_600SemiBold', fontSize: 13 }}>{countLabel(member)}</Text>
    <Text style={{ color: colors.accent, fontFamily: 'Inter_700Bold', fontSize: 15 }}>{action}</Text>
  </Pressable>;
}
