import React, { useState, useCallback, useEffect } from 'react';
import { 
  View, 
  StyleSheet, 
  SafeAreaView, 
  TouchableOpacity, 
  Text,
  ActivityIndicator,
  Alert,
  ScrollView,
  Platform,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import Ionicons from '@expo/vector-icons/Ionicons';
import { COLORS, SPACING, SIZES } from '../utils/theme';
import MysteryBox from '../components/Features/MysteryBox';
import { Recipe } from '../types';
import { generateRecipe, BASE_URL } from '../utils/api';
import { useFocusEffect } from '@react-navigation/native';

type Props = NativeStackScreenProps<any>;

// Cache for recently generated recipes
const recipeCache = new Map<string, Recipe[]>();

const MysteryBoxScreen: React.FC<Props> = ({ navigation }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pantryItems, setPantryItems] = useState<string[]>([]);
  const [recentRecipes, setRecentRecipes] = useState<Recipe[]>([]);
  const [loadingPantry, setLoadingPantry] = useState(true);

  // Fetch user's pantry items
  const fetchPantryItems = useCallback(async () => {
    setLoadingPantry(true);
    try {
      // Try to fetch from API first
      const response = await fetch(`${BASE_URL}/pantry/items`);
      
      if (response.ok) {
        const data = await response.json();
        setPantryItems(data.items || []);
      } else {
        // Fallback to mock data if API fails
        console.log('Using mock pantry data');
        const mockItems = [
          'Chicken', 'Rice', 'Tomatoes', 'Onions', 'Garlic',
          'Olive Oil', 'Salt', 'Pepper', 'Pasta', 'Cheese',
          'Eggs', 'Milk', 'Butter', 'Potatoes', 'Carrots',
          'Beans', 'Flour', 'Sugar', 'Bread'
        ];
        setPantryItems(mockItems);
      }
    } catch (err) {
      console.error('Failed to fetch pantry items:', err);
      // Fallback to basic ingredients
      setPantryItems(['Chicken', 'Rice', 'Tomatoes', 'Onions', 'Garlic']);
    } finally {
      setLoadingPantry(false);
    }
  }, []);

  // Fetch recent recipe creations
  const fetchRecentRecipes = useCallback(async () => {
    try {
      const response = await fetch(`${BASE_URL}/recipes/recent`);
      if (response.ok) {
        const data = await response.json();
        if (Array.isArray(data.recipes) && data.recipes.length > 0) {
          setRecentRecipes(data.recipes);
        }
      }
    } catch (err) {
      console.error('Failed to fetch recent recipes:', err);
      // Not showing error to user since this is non-critical
    }
  }, []);

  // Load data when screen is focused
  useFocusEffect(
    useCallback(() => {
      fetchPantryItems();
      fetchRecentRecipes();
    }, [fetchPantryItems, fetchRecentRecipes])
  );

  // Generate recipe from selected ingredients
  const handleGenerateRecipe = async (ingredients: string[], dietaryPreference?: string): Promise<Recipe[]> => {
    if (ingredients.length === 0) {
      Alert.alert('No Ingredients', 'Please select at least one ingredient.');
      return [];
    }
    
    setLoading(true);
    setError(null);
    
    // Create a cache key based on ingredients and preferences
    const cacheKey = `${ingredients.sort().join(',')}:${dietaryPreference || 'none'}`;
    
    // Check cache first
    if (recipeCache.has(cacheKey)) {
      console.log('Using cached recipe');
      const cachedRecipes = recipeCache.get(cacheKey)!;
      setLoading(false);
      return cachedRecipes;
    }
    
    try {
      // Call backend API with retry logic
      let retryCount = 0;
      let result;
      
      while (retryCount < 3) {
        try {
          result = await generateRecipe(ingredients, dietaryPreference || '', 'standard');
          break; // Success, exit retry loop
        } catch (err) {
          retryCount++;
          if (retryCount >= 3) throw err; // Rethrow after 3 failures
          await new Promise(resolve => setTimeout(resolve, 1000)); // Wait 1s before retry
        }
      }
      
      if (!result || !result.recipe) {
        throw new Error('Empty response from server');
      }
      
      // Format recipe data
      const generatedRecipes: Recipe[] = [
        {
          id: `generated-${Date.now()}`,
          title: result.recipe.split('\n')[0] || 'Mystery Box Recipe',
          description: result.recipe,
          coverImage: result.image || '',
          ingredients: ingredients.map(name => ({ 
            name, 
            quantity: '1', 
            unit: 'portion' 
          })),
          steps: result.steps || [],
          duration: result.cookTime || 30,
          servings: result.servings || 2,
          difficulty: 'medium',
          category: [],
          calories: 0,
          authorId: 'ai',
          authorName: 'AI Chef',
          authorAvatar: 'https://img.icons8.com/color/96/000000/chef-hat.png',
          likes: 0,
          saved: false,
          createdAt: new Date().toISOString(),
          tags: [],
          image: result.image,
          cook_time: result.cookTime || '30 min',
          prep_time: result.prepTime || '15 min',
          total_time: result.totalTime || '45 min',
        },
      ];
      
      // Cache the result
      recipeCache.set(cacheKey, generatedRecipes);
      
      return generatedRecipes;
    } catch (error) {
      console.error('Failed to generate recipe:', error);
      setError('Failed to generate recipe. Please try again.');
      return [];
    } finally {
      setLoading(false);
    }
  };

  // Handle viewing a recipe
  const handleViewRecipe = (recipe: Recipe) => {
    navigation.navigate('RecipeDetail', { recipe });
  };

  if (loadingPantry) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Loading your ingredients...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity 
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Ionicons name="arrow-back" size={24} color={COLORS.text.primary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Mystery Box</Text>
        <TouchableOpacity 
          style={styles.refreshButton}
          onPress={fetchPantryItems}
          disabled={loading}
        >
          <Ionicons name="refresh" size={24} color={COLORS.primary} />
        </TouchableOpacity>
      </View>
      
      <ScrollView 
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.description}>
          Select ingredients from your pantry and let AI create a delicious recipe for you!
        </Text>
        
        {error && (
          <View style={styles.errorContainer}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}
      
      <MysteryBox 
          pantryItems={pantryItems}
        onGenerateRecipe={handleGenerateRecipe}
        onViewRecipe={handleViewRecipe}
        loading={loading}
      />
        
        {recentRecipes.length > 0 && (
          <View style={styles.recentContainer}>
            <Text style={styles.recentTitle}>Your Recent Creations</Text>
            {recentRecipes.map((recipe, index) => (
              <TouchableOpacity 
                key={recipe.id || index}
                style={styles.recentItem}
                onPress={() => handleViewRecipe(recipe)}
              >
                <Ionicons name="restaurant-outline" size={20} color={COLORS.primary} />
                <Text style={styles.recentItemText} numberOfLines={1}>
                  {recipe.title}
                </Text>
                <Ionicons name="chevron-forward" size={20} color={COLORS.gray} />
              </TouchableOpacity>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.m,
    paddingVertical: SPACING.m,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.lightGray,
  },
  backButton: {
    padding: 8,
  },
  refreshButton: {
    padding: 8,
  },
  headerTitle: {
    fontSize: SIZES.h3,
    fontWeight: 'bold',
    color: COLORS.text.primary,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: SPACING.m,
    paddingBottom: SPACING.xl,
  },
  description: {
    fontSize: SIZES.body2,
    color: COLORS.text.secondary,
    textAlign: 'center',
    marginBottom: SPACING.l,
    marginHorizontal: SPACING.l,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.l,
  },
  loadingText: {
    marginTop: SPACING.m,
    fontSize: SIZES.body2,
    color: COLORS.text.secondary,
  },
  errorContainer: {
    backgroundColor: 'rgba(255,0,0,0.1)',
    padding: SPACING.m,
    borderRadius: 8,
    marginBottom: SPACING.m,
  },
  errorText: {
    color: 'red',
    fontSize: SIZES.body3,
    textAlign: 'center',
  },
  recentContainer: {
    marginTop: SPACING.l,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: SPACING.m,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
      },
      android: {
        elevation: 3,
      },
    }),
  },
  recentTitle: {
    fontSize: SIZES.body1,
    fontWeight: 'bold',
    color: COLORS.text.primary,
    marginBottom: SPACING.m,
  },
  recentItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.s,
    paddingHorizontal: SPACING.s,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.lightGray,
  },
  recentItemText: {
    flex: 1,
    fontSize: SIZES.body3,
    color: COLORS.text.secondary,
    marginLeft: SPACING.s,
  },
});

export default MysteryBoxScreen; 