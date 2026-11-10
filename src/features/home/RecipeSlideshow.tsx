import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { DishPhoto } from '@/features/menu/ui';
import { useReduceMotion } from '@/kit/useReduceMotion';
import { useTheme } from '@/theme/ThemeProvider';
import { cardTime } from '@/lib/time';
import type { Recipe } from '@/lib/chefApi';
import { featuredCategories, nextSlide, slideMatches } from '../../../shared/home-slideshow';

export function RecipeSlideshow({ recipes, wide, preferred = [] }: { recipes: Recipe[]; wide: boolean; preferred?: string[] }) {
  const router = useRouter();
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const touchX = useRef(0);
  const dragged = useRef(false);
  const chosenCategory = useRef(false);
  const [locked, setLocked] = useState(false);
  const categories = featuredCategories(recipes);
  const start = categories.find((item) => item !== 'All dishes' && recipes.some(recipe => slideMatches(recipe, item)) && preferred.some((taste) => slideMatches({ cuisine: taste, ingredients: [] }, item))) || 'All dishes';
  const [category, setCategory] = useState(start);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(!reduce);
  useEffect(() => { if (!chosenCategory.current) { setCategory(start); setIndex(0); } }, [start]);
  const slides = recipes.filter((recipe) => slideMatches(recipe, category));
  const available = slides.length ? slides : recipes;
  const recipe = available[index % Math.max(1, available.length)];
  useEffect(() => {
    if (!playing || reduce || slides.length < 2) return undefined;
    const timer = setInterval(() => setIndex((value) => nextSlide(value, slides.length)), 7000);
    return () => clearInterval(timer);
  }, [playing, reduce, slides.length, category]);
  if (!recipe) return null;
  const open = () => router.push(`/home/recipe/${recipe.id}`);
  const move = (direction: number) => { setLocked(true); setPlaying(false); setIndex((value) => nextSlide(value, slides.length, direction)); };
  const pause = () => setPlaying(false);
  const release = () => { if (!locked && !reduce) setPlaying(true); };
  return (
    <View style={{ flex: wide ? 1 : undefined, width: wide ? undefined : '100%', minWidth: 0, gap: 12 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${recipe.title}`}
        onHoverIn={pause}
        onHoverOut={release}
        onFocus={pause}
        onBlur={release}
        onTouchStart={(event) => { touchX.current = event.nativeEvent.pageX; dragged.current = false; }}
        onTouchEnd={(event) => { const delta = event.nativeEvent.pageX - touchX.current; if (Math.abs(delta) > 48) { dragged.current = true; move(delta > 0 ? -1 : 1); } }}
        onPress={() => { if (!dragged.current) open(); }}
        style={{ height: wide ? 460 : 300, borderTopLeftRadius: 160, borderTopRightRadius: 160, borderBottomLeftRadius: 22, borderBottomRightRadius: 22, overflow: 'hidden', backgroundColor: '#1C3328' }}
      >
        <DishPhoto recipe={recipe} style={{ width: '100%', height: '100%' }} />
        <LinearGradient colors={['transparent', 'rgba(5,16,10,0.82)']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 150, zIndex: 2 }} pointerEvents="none" />
        <View style={{ position: 'absolute', left: 18, right: 18, bottom: 16, gap: 6, zIndex: 3 }}>
          <Text style={{ color: '#D3E594', fontFamily: 'Figtree_700Bold', fontSize: 11, letterSpacing: 1.1 }}>{[recipe.cuisine, cardTime(recipe)].filter(Boolean).join(' · ').toUpperCase()}</Text>
          <Text numberOfLines={2} style={{ color: '#FFFFFF', fontFamily: 'Figtree_700Bold', fontSize: 24, lineHeight: 28 }}>{recipe.title}</Text>
          <View pointerEvents="none" style={{ alignSelf: 'flex-start', minHeight: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: '#B8D64A', justifyContent: 'center' }}>
            <Text style={{ color: '#17211A', fontFamily: 'Figtree_700Bold', fontSize: 14 }}>View recipe</Text>
          </View>
        </View>
      </Pressable>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <Text style={{ color: '#F4F6EF', fontFamily: 'Figtree_500Medium', fontSize: 12 }}>{(index % available.length) + 1} / {available.length} · {recipe.imageSource === 'generated' ? 'AI illustration' : 'Dish photograph'}</Text>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {[
            { label: 'Previous recipe', text: '←', run: () => move(-1) },
            ...(!reduce ? [{ label: playing ? 'Pause slideshow' : 'Play slideshow', text: playing ? 'Ⅱ' : '▶', run: () => { setLocked(playing); setPlaying((value) => !value); } }] : []),
            { label: 'Next recipe', text: '→', run: () => move(1) },
          ].map((control) => (
            <Pressable key={control.label} accessibilityRole="button" accessibilityLabel={control.label} onPress={control.run} style={{ minHeight: 44, minWidth: 44, borderRadius: 22, borderWidth: 1, borderColor: '#C9D0C4', backgroundColor: 'rgba(16,37,27,0.45)', alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: '#F7F6F2', fontSize: 18 }}>{control.text}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      <ScrollView horizontal style={{ flexGrow: 0 }} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {categories.map((item) => (
          <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: category === item }} onFocus={pause} onBlur={release} onPress={() => { chosenCategory.current = true; setCategory(item); setIndex(0); }} style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: 22, borderWidth: 1, borderColor: category === item ? '#17211A' : '#C9D0C4', backgroundColor: category === item ? colors.lime : 'rgba(16,37,27,0.45)', justifyContent: 'center' }}>
            <Text style={{ color: category === item ? '#17211A' : '#F7F6F2', fontFamily: 'Figtree_600SemiBold', fontSize: 13 }}>{item}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}
