import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  FlatList,
  Image,
  Dimensions,
  ActivityIndicator,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS, SHADOWS, SIZES, SPACING } from '../../utils/theme';
import { Recipe, PantryItem } from '../../types';
import { LinearGradient } from 'expo-linear-gradient';
import Button from '../UI/Button';

const { width } = Dimensions.get('window');

interface MysteryBoxProps {
  pantryItems?: PantryItem[];
  onGenerateRecipe: (ingredients: string[]) => Promise<Recipe[]>;
  onViewRecipe: (recipeId: string) => void;
  loading?: boolean;
}

const MysteryBox: React.FC<MysteryBoxProps> = ({
  pantryItems = [],
  onGenerateRecipe,
  onViewRecipe,
  loading = false,
}) => {
  const [selectedIngredients, setSelectedIngredients] = useState<string[]>([]);
  const [customIngredient, setCustomIngredient] = useState('');
  const [generatedRecipes, setGeneratedRecipes] = useState<Recipe[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [dietaryPreference, setDietaryPreference] = useState<string | null>(null);

  const dietaryOptions = [
    { id: 'any', label: 'Any', icon: 'restaurant-outline' },
    { id: 'vegetarian', label: 'Vegetarian', icon: 'leaf-outline' },
    { id: 'vegan', label: 'Vegan', icon: 'nutrition-outline' },
    { id: 'gluten-free', label: 'Gluten-Free', icon: 'medical-outline' },
    { id: 'low-carb', label: 'Low Carb', icon: 'barbell-outline' },
  ];

  const handleAddCustomIngredient = () => {
    if (customIngredient.trim() !== '' && !selectedIngredients.includes(customIngredient.trim().toLowerCase())) {
      setSelectedIngredients([...selectedIngredients, customIngredient.trim().toLowerCase()]);
      setCustomIngredient('');
    }
  };

  const toggleIngredient = (ingredient: string) => {
    if (selectedIngredients.includes(ingredient)) {
      setSelectedIngredients(selectedIngredients.filter(item => item !== ingredient));
    } else {
      setSelectedIngredients([...selectedIngredients, ingredient]);
    }
  };

  const handleRemoveIngredient = (ingredient: string) => {
    setSelectedIngredients(selectedIngredients.filter(item => item !== ingredient));
  };

  const handleGenerateRecipe = async () => {
    if (selectedIngredients.length > 0) {
      setIsGenerating(true);
      try {
        const result = await onGenerateRecipe(selectedIngredients);
        setGeneratedRecipes(result);
      } catch (error) {
        console.error('Failed to generate recipe:', error);
      } finally {
        setIsGenerating(false);
      }
    }
  };

  // Group pantry items by category
  const groupedPantryItems: { [key: string]: PantryItem[] } = pantryItems.reduce((groups, item) => {
    const category = item.category || 'Other';
    if (!groups[category]) {
      groups[category] = [];
    }
    groups[category].push(item);
    return groups;
  }, {} as { [key: string]: PantryItem[] });

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <MaterialCommunityIcons name="cube-outline" size={24} color={COLORS.primary} />
        <Text style={styles.title}>Mystery Box Creator</Text>
      </View>
      
      <Text style={styles.subtitle}>
        Get a recipe idea from ingredients you already have
      </Text>

      {/* Selected Ingredients */}
      <View style={styles.selectedContainer}>
        <Text style={styles.sectionTitle}>Your Selected Ingredients</Text>
        {selectedIngredients.length === 0 ? (
          <Text style={styles.emptyText}>Select ingredients from your pantry or add custom ones</Text>
        ) : (
          <ScrollView 
            horizontal 
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsContainer}
          >
            {selectedIngredients.map((ingredient, index) => (
              <TouchableOpacity
                key={index}
                style={styles.chip}
                onPress={() => handleRemoveIngredient(ingredient)}
              >
                <Text style={styles.chipText}>{ingredient}</Text>
                <Ionicons name="close-circle" size={18} color={COLORS.white} />
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}
      </View>

      {/* Custom Ingredient Input */}
      <View style={styles.inputContainer}>
        <TextInput
          style={styles.input}
          placeholder="Add custom ingredient..."
          value={customIngredient}
          onChangeText={setCustomIngredient}
          onSubmitEditing={handleAddCustomIngredient}
          returnKeyType="done"
        />
        <TouchableOpacity 
          style={styles.addButton}
          onPress={handleAddCustomIngredient}
          disabled={customIngredient.trim() === ''}
        >
          <Ionicons 
            name="add" 
            size={24} 
            color={customIngredient.trim() === '' ? COLORS.lightGray : COLORS.white} 
          />
        </TouchableOpacity>
      </View>

      {/* Dietary Preferences */}
      <View style={styles.dietarySection}>
        <Text style={styles.sectionTitle}>Dietary Preferences</Text>
        <ScrollView 
          horizontal 
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.dietaryOptions}
        >
          {dietaryOptions.map((option) => (
            <TouchableOpacity
              key={option.id}
              style={[
                styles.dietaryOption,
                dietaryPreference === option.id && styles.selectedDietaryOption
              ]}
              onPress={() => setDietaryPreference(option.id === dietaryPreference ? null : option.id)}
            >
              <Ionicons 
                name={option.icon as any} 
                size={16} 
                color={dietaryPreference === option.id ? COLORS.white : COLORS.primary} 
              />
              <Text 
                style={[
                  styles.dietaryText, 
                  dietaryPreference === option.id && styles.selectedDietaryText
                ]}
              >
                {option.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Pantry Items */}
      <View style={styles.pantrySection}>
        <Text style={styles.sectionTitle}>From Your Pantry</Text>
        <ScrollView style={styles.pantryList}>
          {Object.entries(groupedPantryItems).map(([category, items]) => (
            <View key={category} style={styles.categorySection}>
              <Text style={styles.categoryTitle}>{category}</Text>
              <View style={styles.pantryGrid}>
                {items.map((item) => (
                  <TouchableOpacity
                    key={item.id}
                    style={[
                      styles.pantryItem,
                      selectedIngredients.includes(item.name.toLowerCase()) && styles.selectedPantryItem
                    ]}
                    onPress={() => toggleIngredient(item.name.toLowerCase())}
                  >
                    <Text 
                      style={[
                        styles.pantryItemText,
                        selectedIngredients.includes(item.name.toLowerCase()) && styles.selectedPantryItemText
                      ]}
                    >
                      {item.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          ))}
        </ScrollView>
      </View>

      {/* Generate Button */}
      <Button
        title={isGenerating ? "Generating..." : "Generate Recipe Ideas"}
        onPress={handleGenerateRecipe}
        disabled={selectedIngredients.length === 0 || isGenerating}
        loading={isGenerating}
        fullWidth
        style={styles.generateButton}
      />

      {/* Generated Recipes */}
      {generatedRecipes.length > 0 && (
        <View style={styles.recipesSection}>
          <Text style={styles.sectionTitle}>Recipe Ideas For You</Text>
          <FlatList
            data={generatedRecipes}
            horizontal
            showsHorizontalScrollIndicator={false}
            keyExtractor={item => item.id}
            renderItem={({ item }) => (
              <TouchableOpacity 
                style={styles.recipeCard}
                onPress={() => onViewRecipe(item.id)}
              >
                <Image 
                  source={{ uri: item.coverImage }} 
                  style={styles.recipeImage}
                  resizeMode="cover"
                />
                <LinearGradient
                  colors={['transparent', 'rgba(0,0,0,0.7)']}
                  style={styles.recipeGradient}
                >
                  <Text style={styles.recipeTitle}>{item.title}</Text>
                  <View style={styles.recipeDetails}>
                    <View style={styles.recipeDetail}>
                      <Ionicons name="time-outline" size={14} color={COLORS.white} />
                      <Text style={styles.recipeDetailText}>{item.duration} min</Text>
                    </View>
                    <View style={styles.recipeDetail}>
                      <MaterialCommunityIcons name="chef-hat" size={14} color={COLORS.white} />
                      <Text style={styles.recipeDetailText}>{item.difficulty}</Text>
                    </View>
                  </View>
                </LinearGradient>
              </TouchableOpacity>
            )}
          />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: SPACING.m,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.s,
  },
  title: {
    fontSize: SIZES.h2,
    fontWeight: 'bold',
    color: COLORS.text.primary,
    marginLeft: SPACING.s,
  },
  subtitle: {
    fontSize: SIZES.body2,
    color: COLORS.text.secondary,
    marginBottom: SPACING.m,
  },
  selectedContainer: {
    marginBottom: SPACING.m,
  },
  sectionTitle: {
    fontSize: SIZES.body1,
    fontWeight: 'bold',
    color: COLORS.text.primary,
    marginBottom: SPACING.s,
  },
  emptyText: {
    fontSize: SIZES.body3,
    color: COLORS.text.tertiary,
    fontStyle: 'italic',
    marginTop: SPACING.s,
  },
  chipsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingVertical: SPACING.s,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    marginRight: 8,
    marginBottom: 8,
  },
  chipText: {
    color: COLORS.white,
    marginRight: 4,
    fontSize: SIZES.body3,
    textTransform: 'capitalize',
  },
  inputContainer: {
    flexDirection: 'row',
    marginBottom: SPACING.m,
  },
  input: {
    flex: 1,
    height: 48,
    backgroundColor: COLORS.white,
    borderRadius: 8,
    paddingHorizontal: 16,
    marginRight: 8,
    ...SHADOWS.small,
  },
  addButton: {
    width: 48,
    height: 48,
    borderRadius: 8,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    ...SHADOWS.small,
  },
  dietarySection: {
    marginBottom: SPACING.m,
  },
  dietaryOptions: {
    paddingVertical: SPACING.s,
  },
  dietaryOption: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.primary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    marginRight: 8,
  },
  selectedDietaryOption: {
    backgroundColor: COLORS.primary,
  },
  dietaryText: {
    color: COLORS.primary,
    marginLeft: 4,
    fontSize: SIZES.body3,
  },
  selectedDietaryText: {
    color: COLORS.white,
  },
  pantrySection: {
    flex: 1,
    marginBottom: SPACING.m,
  },
  pantryList: {
    flex: 1,
    marginBottom: SPACING.m,
  },
  categorySection: {
    marginBottom: SPACING.m,
  },
  categoryTitle: {
    fontSize: SIZES.body2,
    fontWeight: '600',
    color: COLORS.text.secondary,
    marginBottom: SPACING.s,
  },
  pantryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  pantryItem: {
    backgroundColor: COLORS.white,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
    marginRight: 8,
    marginBottom: 8,
    ...SHADOWS.small,
  },
  selectedPantryItem: {
    backgroundColor: COLORS.primary,
  },
  pantryItemText: {
    fontSize: SIZES.body3,
    color: COLORS.text.primary,
  },
  selectedPantryItemText: {
    color: COLORS.white,
  },
  generateButton: {
    marginBottom: SPACING.m,
  },
  recipesSection: {
    marginBottom: SPACING.m,
  },
  recipeCard: {
    width: width * 0.6,
    height: 180,
    borderRadius: 12,
    overflow: 'hidden',
    marginRight: 12,
    ...SHADOWS.medium,
  },
  recipeImage: {
    width: '100%',
    height: '100%',
  },
  recipeGradient: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: '50%',
    justifyContent: 'flex-end',
    padding: 12,
  },
  recipeTitle: {
    fontSize: SIZES.body1,
    fontWeight: 'bold',
    color: COLORS.white,
    marginBottom: 4,
  },
  recipeDetails: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  recipeDetail: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 12,
  },
  recipeDetailText: {
    fontSize: SIZES.body4,
    color: COLORS.white,
    marginLeft: 4,
  },
});

export default MysteryBox; 