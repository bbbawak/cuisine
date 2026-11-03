import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, SafeAreaView, FlatList, TouchableOpacity, Image, ActivityIndicator, Animated } from 'react-native';
import { useRoute, useNavigation } from '@react-navigation/native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { COLORS, SIZES, SPACING } from '../utils/theme';
import { RouteProp } from '@react-navigation/native';
import { streamRecipes } from '../utils/api';
import { RecipeCardSkeleton } from '../components/Recipe/RecipeCard';

type Recipe = {
  title: string;
  description: string;
  image: string;
  ingredients: any[];
  steps: string[];
  prep_time?: string;
  cook_time?: string;
  total_time?: string;
  servings?: string;
  tips?: string[];
};

type Params = { recipes: Recipe[] };

const RecipeResultScreen = () => {
  const route = useRoute<RouteProp<Record<string, any>, string>>();
  const navigation = useNavigation();
  const { query = '' } = (route.params || {}) as any;
  const [recipes, setRecipes] = useState<any[]>([]);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [done, setDone] = useState(false);
  const fadeAnim = React.useRef(new Animated.Value(0)).current;

  useEffect(() => {
    setRecipes([]);
    setLoading(true);
    setDone(false);
    
    // Store cleanup function to call on unmount
    const cancelSearch = streamRecipes(
      query,
      (recipe: any) => {
        setRecipes(prev => {
          // Avoid duplicates
          if (prev.some(r => r.title === recipe.title)) return prev;
          return [...prev, recipe];
        });
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 400,
          useNativeDriver: true,
        }).start();
      },
      () => {
        setLoading(false);
        setDone(true);
      },
      (error) => {
        console.error("Recipe search error:", error);
        setLoading(false);
        setDone(true);
      }
    );
    
    // Cleanup listeners on unmount
    return () => {
      cancelSearch(); // Call the cleanup function returned by streamRecipes
    };
  }, [query]);

  const PAGE_SIZE = 8;
  const totalPages = Math.ceil(recipes.length / PAGE_SIZE);
  const pagedRecipes = recipes.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  const renderCard = ({ item }: { item: any }) => (
    <Animated.View style={{ opacity: fadeAnim }}>
      <TouchableOpacity style={styles.card} onPress={() => (navigation as any).navigate('RecipeDetail', { recipe: item })}>
        <Image source={{ uri: item.image }} style={styles.cardImage} />
        <Text style={styles.cardTitle}>{item.title}</Text>
      </TouchableOpacity>
    </Animated.View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>Recipes for You</Text>
      {loading && (
        <View style={{ alignItems: 'center', marginTop: 32 }}>
          <Text style={{ fontSize: 36, marginBottom: 8 }}>👨‍🍳</Text>
          <Text style={{ color: COLORS.primary, marginBottom: 16 }}>Cooking up your recipes...</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' }}>
            {[...Array(4)].map((_, i) => (
              <RecipeCardSkeleton key={i} />
            ))}
          </View>
        </View>
      )}
      <FlatList
        data={pagedRecipes}
        renderItem={renderCard}
        keyExtractor={item => item.title}
        numColumns={2}
        contentContainerStyle={styles.cardList}
        ListEmptyComponent={!loading && done ? <Text style={{ textAlign: 'center', marginTop: 40 }}>No recipe found.</Text> : null}
      />
      <View style={styles.paginationRow}>
        <TouchableOpacity
          style={[styles.pageBtn, page === 0 && styles.pageBtnDisabled]}
          onPress={() => setPage(p => Math.max(0, p - 1))}
          disabled={page === 0}
        >
          <Ionicons name="chevron-back" size={24} color={page === 0 ? COLORS.gray : COLORS.primary} />
        </TouchableOpacity>
        <Text style={styles.pageText}>{page + 1} / {Math.max(totalPages, 1)}</Text>
        <TouchableOpacity
          style={[styles.pageBtn, page === totalPages - 1 && styles.pageBtnDisabled]}
          onPress={() => setPage(p => Math.min(totalPages - 1, p + 1))}
          disabled={page === totalPages - 1}
        >
          <Ionicons name="chevron-forward" size={24} color={page === totalPages - 1 ? COLORS.gray : COLORS.primary} />
        </TouchableOpacity>
      </View>
      {done && recipes.length > 0 && (
        <Text style={{ textAlign: 'center', marginTop: 16, color: COLORS.primary, fontWeight: 'bold' }}>
          All recipes ready!
        </Text>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  title: { fontSize: SIZES.h2, fontWeight: 'bold', color: COLORS.primary, margin: SPACING.l, textAlign: 'center' },
  cardList: { paddingHorizontal: SPACING.m, paddingBottom: 40 },
  card: {
    flex: 1,
    margin: SPACING.s,
    backgroundColor: COLORS.white,
    borderRadius: 16,
    alignItems: 'center',
    padding: SPACING.m,
    elevation: 3,
  },
  cardImage: { width: 140, height: 140, borderRadius: 12, marginBottom: 12, backgroundColor: COLORS.lightGray },
  cardTitle: { fontSize: SIZES.body1, fontWeight: 'bold', color: COLORS.primary, textAlign: 'center' },
  backBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 32 },
  backBtnText: { marginLeft: 8, color: COLORS.primary, fontWeight: 'bold', fontSize: SIZES.body1 },
  paginationRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  pageBtn: { padding: 10 },
  pageBtnDisabled: { opacity: 0.4 },
  pageText: { fontSize: SIZES.body1, color: COLORS.primary, marginHorizontal: 16, fontWeight: 'bold' },
});

export default RecipeResultScreen;