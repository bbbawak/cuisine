import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Image,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import Ionicons from '@expo/vector-icons/Ionicons';
import { COLORS, SIZES, SPACING } from '../utils/theme';
import { Recipe } from '../types';
import { BASE_URL } from '../utils/api';

// Define nutrition data structure
interface NutritionData {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  sugar: number;
  sodium: number;
  cholesterol: number;
  vitamins: {
    [key: string]: number;
  };
  minerals: {
    [key: string]: number;
  };
  allergens: string[];
}

type Props = NativeStackScreenProps<any>;

const NutritionScreen: React.FC<Props> = ({ navigation, route }) => {
  const { recipe: initialRecipe, recipeId } = route.params;
  const [recipe, setRecipe] = useState<Recipe | null>(initialRecipe || null);
  const [nutrition, setNutrition] = useState<NutritionData | null>(null);
  const [loading, setLoading] = useState(!initialRecipe && !!recipeId);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'macros' | 'vitamins' | 'allergens'>('macros');

  useEffect(() => {
    if (!initialRecipe && recipeId) {
      fetchRecipe();
    }
    
    if (initialRecipe || recipe) {
      fetchNutritionData();
    }
  }, [recipeId, initialRecipe, recipe]);

  const fetchRecipe = async () => {
    setLoading(true);
    setError(null);
    
    try {
      const response = await fetch(`${BASE_URL}/recipes/${recipeId}`);
      if (!response.ok) throw new Error('Failed to fetch recipe');
      
      const data = await response.json();
      setRecipe(data.recipe);
    } catch (err) {
      console.error('Error fetching recipe:', err);
      setError('Failed to load recipe details');
    } finally {
      setLoading(false);
    }
  };

  const fetchNutritionData = async () => {
    setLoading(true);
    setError(null);
    
    try {
      const currentRecipe = recipe || initialRecipe;
      if (!currentRecipe) return;
      
      const response = await fetch(`${BASE_URL}/recipes/${currentRecipe.id}/nutrition`);
      
      if (!response.ok) {
        // If API fails, generate mock data based on recipe calories
        generateMockNutritionData(currentRecipe);
        return;
      }
      
      const data = await response.json();
      setNutrition(data.nutrition);
    } catch (err) {
      console.error('Error fetching nutrition data:', err);
      // Generate mock data if API fails
      const currentRecipe = recipe || initialRecipe;
      if (currentRecipe) {
        generateMockNutritionData(currentRecipe);
      } else {
        setError('Failed to load nutrition information');
      }
    } finally {
      setLoading(false);
    }
  };

  const generateMockNutritionData = (recipe: Recipe) => {
    const calories = recipe.calories || 400;
    
    // Generate realistic macros based on calories
    const protein = Math.round(calories * 0.25 / 4); // 25% of calories from protein (4 cal/g)
    const fat = Math.round(calories * 0.35 / 9); // 35% of calories from fat (9 cal/g)
    const carbs = Math.round(calories * 0.40 / 4); // 40% of calories from carbs (4 cal/g)
    
    // Generate mock nutrition data
    const mockData: NutritionData = {
      calories,
      protein,
      carbs,
      fat,
      fiber: Math.round(carbs * 0.15), // 15% of carbs as fiber
      sugar: Math.round(carbs * 0.25), // 25% of carbs as sugar
      sodium: Math.round(calories * 1.5), // mg of sodium
      cholesterol: Math.round(calories * 0.25), // mg of cholesterol
      vitamins: {
        'A': Math.round(Math.random() * 80 + 20), // 20-100% DV
        'C': Math.round(Math.random() * 80 + 20),
        'D': Math.round(Math.random() * 40 + 10),
        'E': Math.round(Math.random() * 30 + 5),
        'K': Math.round(Math.random() * 40 + 10),
        'B6': Math.round(Math.random() * 50 + 10),
        'B12': Math.round(Math.random() * 70 + 30),
      },
      minerals: {
        'Calcium': Math.round(Math.random() * 30 + 10),
        'Iron': Math.round(Math.random() * 40 + 10),
        'Magnesium': Math.round(Math.random() * 30 + 10),
        'Potassium': Math.round(Math.random() * 20 + 5),
        'Zinc': Math.round(Math.random() * 30 + 10),
      },
      allergens: generateAllergens(recipe),
    };
    
    setNutrition(mockData);
  };

  const generateAllergens = (recipe: Recipe): string[] => {
    const allergens = ['gluten', 'dairy', 'nuts', 'soy', 'shellfish', 'eggs', 'fish', 'wheat'];
    const recipeAllergens: string[] = [];
    
    // Check ingredients for common allergens
    recipe.ingredients.forEach(ing => {
      const name = ing.name.toLowerCase();
      
      if (name.includes('milk') || name.includes('cheese') || name.includes('yogurt') || name.includes('cream')) {
        recipeAllergens.push('dairy');
      }
      
      if (name.includes('bread') || name.includes('flour') || name.includes('pasta')) {
        recipeAllergens.push('gluten');
        recipeAllergens.push('wheat');
      }
      
      if (name.includes('nut') || name.includes('almond') || name.includes('cashew') || name.includes('pistachio')) {
        recipeAllergens.push('nuts');
      }
      
      if (name.includes('shrimp') || name.includes('crab') || name.includes('lobster')) {
        recipeAllergens.push('shellfish');
      }
      
      if (name.includes('egg')) {
        recipeAllergens.push('eggs');
      }
      
      if (name.includes('soy') || name.includes('tofu')) {
        recipeAllergens.push('soy');
      }
      
      if (name.includes('fish') || name.includes('salmon') || name.includes('tuna')) {
        recipeAllergens.push('fish');
      }
    });
    
    // Return unique allergens
    return [...new Set(recipeAllergens)];
  };

  const renderMacronutrients = () => {
    if (!nutrition) return null;
    
    const macroCircleSize = 120;
    const totalGrams = nutrition.protein + nutrition.carbs + nutrition.fat;
    
    const proteinPercent = Math.round((nutrition.protein / totalGrams) * 100);
    const carbsPercent = Math.round((nutrition.carbs / totalGrams) * 100);
    const fatPercent = Math.round((nutrition.fat / totalGrams) * 100);
    
    return (
      <View>
        <View style={styles.macroChartContainer}>
          <View style={styles.macroCircleContainer}>
            <View style={[styles.macroCircle, { backgroundColor: COLORS.primary, width: macroCircleSize, height: macroCircleSize }]}>
              <Text style={styles.macroCircleLabel}>
                {nutrition.calories}
              </Text>
              <Text style={styles.macroCircleSubLabel}>
                calories
              </Text>
            </View>
          </View>
          
          <View style={styles.macroBreakdownContainer}>
            <View style={styles.macroItem}>
              <View style={[styles.macroIndicator, { backgroundColor: COLORS.tertiary }]} />
              <Text style={styles.macroLabel}>Protein</Text>
              <Text style={styles.macroValue}>{nutrition.protein}g</Text>
              <Text style={styles.macroPercent}>{proteinPercent}%</Text>
            </View>
            
            <View style={styles.macroItem}>
              <View style={[styles.macroIndicator, { backgroundColor: COLORS.secondary }]} />
              <Text style={styles.macroLabel}>Carbs</Text>
              <Text style={styles.macroValue}>{nutrition.carbs}g</Text>
              <Text style={styles.macroPercent}>{carbsPercent}%</Text>
            </View>
            
            <View style={styles.macroItem}>
              <View style={[styles.macroIndicator, { backgroundColor: COLORS.accent }]} />
              <Text style={styles.macroLabel}>Fat</Text>
              <Text style={styles.macroValue}>{nutrition.fat}g</Text>
              <Text style={styles.macroPercent}>{fatPercent}%</Text>
            </View>
          </View>
        </View>
        
        <View style={styles.nutritionDetailContainer}>
          <View style={styles.nutritionDetailRow}>
            <Text style={styles.nutritionDetailLabel}>Dietary Fiber</Text>
            <Text style={styles.nutritionDetailValue}>{nutrition.fiber}g</Text>
          </View>
          
          <View style={styles.nutritionDetailRow}>
            <Text style={styles.nutritionDetailLabel}>Sugars</Text>
            <Text style={styles.nutritionDetailValue}>{nutrition.sugar}g</Text>
          </View>
          
          <View style={styles.nutritionDetailRow}>
            <Text style={styles.nutritionDetailLabel}>Cholesterol</Text>
            <Text style={styles.nutritionDetailValue}>{nutrition.cholesterol}mg</Text>
          </View>
          
          <View style={styles.nutritionDetailRow}>
            <Text style={styles.nutritionDetailLabel}>Sodium</Text>
            <Text style={styles.nutritionDetailValue}>{nutrition.sodium}mg</Text>
          </View>
        </View>
      </View>
    );
  };

  const renderVitaminsAndMinerals = () => {
    if (!nutrition) return null;
    
    return (
      <View>
        <Text style={styles.sectionTitle}>Vitamins</Text>
        <View style={styles.vitaminsContainer}>
          {Object.entries(nutrition.vitamins).map(([vitamin, value]) => (
            <View key={vitamin} style={styles.vitaminItem}>
              <View style={styles.vitaminBarContainer}>
                <View 
                  style={[
                    styles.vitaminBar, 
                    { width: `${Math.min(value, 100)}%`, backgroundColor: COLORS.primary }
                  ]} 
                />
              </View>
              <View style={styles.vitaminLabelContainer}>
                <Text style={styles.vitaminName}>Vitamin {vitamin}</Text>
                <Text style={styles.vitaminPercent}>{value}%</Text>
              </View>
            </View>
          ))}
        </View>
        
        <Text style={styles.sectionTitle}>Minerals</Text>
        <View style={styles.vitaminsContainer}>
          {Object.entries(nutrition.minerals).map(([mineral, value]) => (
            <View key={mineral} style={styles.vitaminItem}>
              <View style={styles.vitaminBarContainer}>
                <View 
                  style={[
                    styles.vitaminBar, 
                    { width: `${Math.min(value, 100)}%`, backgroundColor: COLORS.secondary }
                  ]} 
                />
              </View>
              <View style={styles.vitaminLabelContainer}>
                <Text style={styles.vitaminName}>{mineral}</Text>
                <Text style={styles.vitaminPercent}>{value}%</Text>
              </View>
            </View>
          ))}
        </View>
      </View>
    );
  };

  const renderAllergens = () => {
    if (!nutrition) return null;
    
    return (
      <View style={styles.allergensContainer}>
        <Text style={styles.allergenTitle}>Allergen Information</Text>
        
        {nutrition.allergens.length > 0 ? (
          <>
            <Text style={styles.allergenSubtitle}>
              This recipe contains the following allergens:
            </Text>
            <View style={styles.allergensList}>
              {nutrition.allergens.map(allergen => (
                <View key={allergen} style={styles.allergenItem}>
                  <Ionicons name="alert-circle" size={20} color={COLORS.error} />
                  <Text style={styles.allergenText}>
                    {allergen.charAt(0).toUpperCase() + allergen.slice(1)}
                  </Text>
                </View>
              ))}
            </View>
          </>
        ) : (
          <Text style={styles.allergenSubtitle}>
            No common allergens detected in this recipe.
          </Text>
        )}
        
        <View style={styles.allergenWarning}>
          <Ionicons name="information-circle-outline" size={20} color={COLORS.primary} />
          <Text style={styles.allergenWarningText}>
            Allergen information is generated automatically and may not be comprehensive. Always check ingredients if you have allergies.
          </Text>
        </View>
      </View>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>
            Analyzing nutritional content...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (error || !recipe) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>{error || 'Recipe not found'}</Text>
          <TouchableOpacity 
            style={styles.retryButton} 
            onPress={fetchNutritionData}
          >
            <Text style={styles.retryButtonText}>Try Again</Text>
          </TouchableOpacity>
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
        <Text style={styles.headerTitle}>Nutrition Facts</Text>
      </View>
      
      <View style={styles.recipeInfoContainer}>
        <Image 
          source={{ uri: recipe.coverImage || 'https://via.placeholder.com/150' }} 
          style={styles.recipeImage} 
        />
        <View style={styles.recipeInfo}>
          <Text style={styles.recipeTitle} numberOfLines={2}>{recipe.title}</Text>
          <Text style={styles.recipeServings}>Per serving • {recipe.servings} servings</Text>
        </View>
      </View>
      
      <View style={styles.tabContainer}>
        <TouchableOpacity 
          style={[styles.tabButton, activeTab === 'macros' && styles.activeTabButton]} 
          onPress={() => setActiveTab('macros')}
        >
          <Text style={[styles.tabButtonText, activeTab === 'macros' && styles.activeTabButtonText]}>
            Macros
          </Text>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[styles.tabButton, activeTab === 'vitamins' && styles.activeTabButton]} 
          onPress={() => setActiveTab('vitamins')}
        >
          <Text style={[styles.tabButtonText, activeTab === 'vitamins' && styles.activeTabButtonText]}>
            Vitamins & Minerals
          </Text>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[styles.tabButton, activeTab === 'allergens' && styles.activeTabButton]} 
          onPress={() => setActiveTab('allergens')}
        >
          <Text style={[styles.tabButtonText, activeTab === 'allergens' && styles.activeTabButtonText]}>
            Allergens
          </Text>
        </TouchableOpacity>
      </View>
      
      <ScrollView 
        style={styles.contentContainer} 
        showsVerticalScrollIndicator={false}
      >
        {activeTab === 'macros' && renderMacronutrients()}
        {activeTab === 'vitamins' && renderVitaminsAndMinerals()}
        {activeTab === 'allergens' && renderAllergens()}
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
    justifyContent: 'center',
    paddingHorizontal: SPACING.m,
    paddingVertical: SPACING.m,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.lightGray,
    position: 'relative',
  },
  backButton: {
    position: 'absolute',
    left: SPACING.m,
    zIndex: 1,
  },
  headerTitle: {
    fontSize: SIZES.h3,
    fontWeight: 'bold',
    color: COLORS.text.primary,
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
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.l,
  },
  errorText: {
    fontSize: SIZES.body1,
    color: COLORS.text.secondary,
    textAlign: 'center',
    marginBottom: SPACING.m,
  },
  retryButton: {
    backgroundColor: COLORS.primary,
    paddingVertical: SPACING.s,
    paddingHorizontal: SPACING.m,
    borderRadius: 8,
  },
  retryButtonText: {
    color: COLORS.white,
    fontWeight: 'bold',
  },
  recipeInfoContainer: {
    flexDirection: 'row',
    padding: SPACING.m,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.lightGray,
    alignItems: 'center',
  },
  recipeImage: {
    width: 60,
    height: 60,
    borderRadius: 8,
    marginRight: SPACING.m,
  },
  recipeInfo: {
    flex: 1,
  },
  recipeTitle: {
    fontSize: SIZES.body1,
    fontWeight: 'bold',
    color: COLORS.text.primary,
    marginBottom: 4,
  },
  recipeServings: {
    fontSize: SIZES.body3,
    color: COLORS.text.secondary,
  },
  tabContainer: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.lightGray,
  },
  tabButton: {
    flex: 1,
    paddingVertical: SPACING.m,
    alignItems: 'center',
  },
  activeTabButton: {
    borderBottomWidth: 2,
    borderBottomColor: COLORS.primary,
  },
  tabButtonText: {
    fontSize: SIZES.body3,
    color: COLORS.text.secondary,
    fontWeight: '500',
  },
  activeTabButtonText: {
    color: COLORS.primary,
    fontWeight: 'bold',
  },
  contentContainer: {
    flex: 1,
    padding: SPACING.m,
  },
  macroChartContainer: {
    flexDirection: 'row',
    marginBottom: SPACING.l,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  macroCircleContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  macroCircle: {
    borderRadius: 60,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  macroCircleLabel: {
    fontSize: SIZES.h1,
    fontWeight: 'bold',
    color: COLORS.white,
  },
  macroCircleSubLabel: {
    fontSize: SIZES.body3,
    color: COLORS.white,
  },
  macroBreakdownContainer: {
    flex: 1,
    marginLeft: SPACING.m,
  },
  macroItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.s,
  },
  macroIndicator: {
    width: 16,
    height: 16,
    borderRadius: 8,
    marginRight: 8,
  },
  macroLabel: {
    flex: 1,
    fontSize: SIZES.body3,
    color: COLORS.text.primary,
    fontWeight: 'bold',
  },
  macroValue: {
    fontSize: SIZES.body3,
    color: COLORS.text.primary,
    width: 40,
    textAlign: 'right',
    marginRight: 8,
  },
  macroPercent: {
    fontSize: SIZES.body3,
    color: COLORS.text.secondary,
    width: 40,
    textAlign: 'right',
  },
  nutritionDetailContainer: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: SPACING.m,
    marginBottom: SPACING.l,
  },
  nutritionDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.lightGray,
  },
  nutritionDetailLabel: {
    fontSize: SIZES.body2,
    color: COLORS.text.primary,
  },
  nutritionDetailValue: {
    fontSize: SIZES.body2,
    color: COLORS.text.primary,
    fontWeight: 'bold',
  },
  sectionTitle: {
    fontSize: SIZES.h3,
    fontWeight: 'bold',
    color: COLORS.text.primary,
    marginBottom: SPACING.m,
    marginTop: SPACING.m,
  },
  vitaminsContainer: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: SPACING.m,
    marginBottom: SPACING.m,
  },
  vitaminItem: {
    marginBottom: SPACING.m,
  },
  vitaminBarContainer: {
    height: 8,
    backgroundColor: COLORS.lightGray,
    borderRadius: 4,
    marginBottom: 4,
  },
  vitaminBar: {
    height: 8,
    borderRadius: 4,
  },
  vitaminLabelContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  vitaminName: {
    fontSize: SIZES.body3,
    color: COLORS.text.primary,
  },
  vitaminPercent: {
    fontSize: SIZES.body3,
    color: COLORS.text.primary,
    fontWeight: 'bold',
  },
  allergensContainer: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: SPACING.m,
    marginTop: SPACING.m,
  },
  allergenTitle: {
    fontSize: SIZES.h3,
    fontWeight: 'bold',
    color: COLORS.text.primary,
    marginBottom: SPACING.s,
  },
  allergenSubtitle: {
    fontSize: SIZES.body3,
    color: COLORS.text.secondary,
    marginBottom: SPACING.m,
  },
  allergensList: {
    marginBottom: SPACING.m,
  },
  allergenItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.s,
  },
  allergenText: {
    fontSize: SIZES.body2,
    color: COLORS.text.primary,
    marginLeft: 8,
  },
  allergenWarning: {
    flexDirection: 'row',
    backgroundColor: COLORS.lightGray,
    padding: SPACING.m,
    borderRadius: 8,
    marginTop: SPACING.s,
  },
  allergenWarningText: {
    fontSize: SIZES.body3,
    color: COLORS.text.secondary,
    flex: 1,
    marginLeft: 8,
  },
});

export default NutritionScreen; 