import React, { useState } from 'react';
import { View, StyleSheet, SafeAreaView, Text, TouchableOpacity, ScrollView } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import Ionicons from '@expo/vector-icons/Ionicons';
import { COLORS, SIZES, SPACING } from '../utils/theme';
import SpinWheel from '../components/Features/SpinWheel';
import { mockRecipes } from '../utils/mockData';
import RecipeCard from '../components/Recipe/RecipeCard';

type Props = NativeStackScreenProps<any>;

const SpinToCookScreen: React.FC<Props> = ({ navigation }) => {
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [matchingRecipes, setMatchingRecipes] = useState<typeof mockRecipes>([]);

  // Wheel segment categories
  const cuisineSegments = [
    'Italian',
    'Asian',
    'Mexican',
    'American',
    'Mediterranean',
    'Indian',
    'French',
    'Dessert',
  ];

  const mealTypeSegments = [
    'Breakfast',
    'Lunch',
    'Dinner',
    'Appetizer',
    'Salad',
    'Soup',
    'Main Course',
    'Side Dish',
  ];

  const dietSegments = [
    'Vegan',
    'Vegetarian',
    'Gluten-Free',
    'Keto',
    'Paleo',
    'Low-Carb',
    'High-Protein',
    'Dairy-Free',
  ];

  const currentSegments = 
    selectedCategory === 'cuisine' ? cuisineSegments :
    selectedCategory === 'meal-type' ? mealTypeSegments :
    selectedCategory === 'diet' ? dietSegments :
    [];

  const handleWheelResult = (result: string) => {
    // In a real app, this would filter recipes by the result
    // Here we're just showing random recipes for demo purposes
    const randomRecipes = [...mockRecipes].sort(() => 0.5 - Math.random()).slice(0, 2);
    setMatchingRecipes(randomRecipes);
  };

  const handleRecipePress = (recipeId: string) => {
    navigation.navigate('RecipeDetail', { recipeId });
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity 
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Ionicons name="arrow-back" size={24} color={COLORS.text.primary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Spin to Cook</Text>
        <View style={styles.placeholder} />
      </View>

      <ScrollView 
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.subtitle}>
          Spin the wheel to get a random cooking challenge!
        </Text>

        {selectedCategory ? (
          <>
            <SpinWheel 
              segments={currentSegments}
              onFinished={handleWheelResult}
            />
            
            <TouchableOpacity 
              style={styles.categoryButton}
              onPress={() => setSelectedCategory(null)}
            >
              <Text style={styles.categoryButtonText}>Change Category</Text>
            </TouchableOpacity>
          </>
        ) : (
          <View style={styles.categoriesContainer}>
            <Text style={styles.sectionTitle}>Choose a category to spin:</Text>
            
            <TouchableOpacity 
              style={[styles.categoryCard, { backgroundColor: COLORS.primary }]}
              onPress={() => setSelectedCategory('cuisine')}
            >
              <Ionicons name="globe-outline" size={32} color={COLORS.white} />
              <Text style={styles.categoryCardTitle}>Cuisine Type</Text>
              <Text style={styles.categoryCardSubtitle}>
                Italian, Asian, Mexican, and more
              </Text>
            </TouchableOpacity>
            
            <TouchableOpacity 
              style={[styles.categoryCard, { backgroundColor: COLORS.secondary }]}
              onPress={() => setSelectedCategory('meal-type')}
            >
              <Ionicons name="restaurant-outline" size={32} color={COLORS.white} />
              <Text style={styles.categoryCardTitle}>Meal Type</Text>
              <Text style={styles.categoryCardSubtitle}>
                Breakfast, lunch, dinner, etc.
              </Text>
            </TouchableOpacity>
            
            <TouchableOpacity 
              style={[styles.categoryCard, { backgroundColor: COLORS.tertiary }]}
              onPress={() => setSelectedCategory('diet')}
            >
              <Ionicons name="nutrition-outline" size={32} color={COLORS.white} />
              <Text style={styles.categoryCardTitle}>Diet Type</Text>
              <Text style={styles.categoryCardSubtitle}>
                Vegan, keto, paleo, and more
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {matchingRecipes.length > 0 && (
          <View style={styles.recipesSection}>
            <Text style={styles.sectionTitle}>Recipes for You</Text>
            <Text style={styles.sectionSubtitle}>
              Based on your spin result: <Text style={styles.resultText}>{selectedCategory}</Text>
            </Text>
            
            {matchingRecipes.map((recipe) => (
              <View key={recipe.id} style={styles.recipeCardContainer}>
                <RecipeCard
                  recipe={recipe}
                  variant="horizontal"
                  onPress={() => handleRecipePress(recipe.id)}
                />
              </View>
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
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: COLORS.text.primary,
  },
  placeholder: {
    width: 40,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  subtitle: {
    fontSize: SIZES.body2,
    color: COLORS.text.secondary,
    textAlign: 'center',
    marginVertical: SPACING.m,
    paddingHorizontal: SPACING.l,
  },
  categoriesContainer: {
    padding: SPACING.m,
  },
  sectionTitle: {
    fontSize: SIZES.h3,
    fontWeight: 'bold',
    color: COLORS.text.primary,
    marginBottom: SPACING.m,
  },
  categoryCard: {
    borderRadius: 16,
    padding: SPACING.m,
    marginBottom: SPACING.m,
  },
  categoryCardTitle: {
    fontSize: SIZES.h3,
    fontWeight: 'bold',
    color: COLORS.white,
    marginTop: SPACING.m,
    marginBottom: SPACING.xs,
  },
  categoryCardSubtitle: {
    fontSize: SIZES.body3,
    color: COLORS.white,
    opacity: 0.9,
  },
  categoryButton: {
    backgroundColor: COLORS.white,
    paddingVertical: SPACING.m,
    paddingHorizontal: SPACING.xl,
    borderRadius: 12,
    alignSelf: 'center',
    marginTop: SPACING.m,
  },
  categoryButtonText: {
    color: COLORS.primary,
    fontWeight: 'bold',
    fontSize: SIZES.body2,
  },
  recipesSection: {
    padding: SPACING.m,
    marginTop: SPACING.m,
  },
  sectionSubtitle: {
    fontSize: SIZES.body3,
    color: COLORS.text.secondary,
    marginBottom: SPACING.m,
  },
  resultText: {
    fontWeight: 'bold',
    color: COLORS.primary,
  },
  recipeCardContainer: {
    marginBottom: SPACING.m,
  },
});

export default SpinToCookScreen; 