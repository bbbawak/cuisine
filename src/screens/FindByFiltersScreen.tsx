import React, { useState } from 'react';
import { View, Text, StyleSheet, SafeAreaView, FlatList, TouchableOpacity, ScrollView, ActivityIndicator, Alert, useColorScheme, Modal } from 'react-native';
import { Ionicons, MaterialCommunityIcons, FontAwesome5 } from '@expo/vector-icons';
import { COLORS, SIZES, SPACING } from '../utils/theme';
import { useNavigation } from '@react-navigation/native';
import { Share } from 'react-native';
import { RecipeCardSkeleton } from '../components/Recipe/RecipeCard';

// Comprehensive filter lists
const DIETS = [
  { label: 'Any', icon: 'food' },
  { label: 'Vegan', icon: 'leaf' },
  { label: 'Vegetarian', icon: 'carrot' },
  { label: 'Pescatarian', icon: 'fish' },
  { label: 'Keto', icon: 'egg' },
  { label: 'Paleo', icon: 'drumstick-bite' },
  { label: 'Gluten-Free', icon: 'bread-slice' },
  { label: 'Dairy-Free', icon: 'cheese' },
  { label: 'Low-Carb', icon: 'chart-line' },
  { label: 'High-Protein', icon: 'weight-lifter' },
  { label: 'Low-Sugar', icon: 'cube-outline' },
  { label: 'Nut-Free', icon: 'peanut-off-outline' },
  { label: 'Halal', icon: 'mosque' },
  { label: 'Kosher', icon: 'star-of-david' },
];
const CUISINES = [
  { label: 'Any', icon: 'earth' },
  { label: 'Italian', icon: 'pizza-slice' },
  { label: 'French', icon: 'bread-slice' },
  { label: 'Spanish', icon: 'wine-bottle' },
  { label: 'Greek', icon: 'lemon' },
  { label: 'Turkish', icon: 'food-turkey' },
  { label: 'Moroccan', icon: 'tagine' },
  { label: 'Indian', icon: 'food-variant' },
  { label: 'Thai', icon: 'rice' },
  { label: 'Chinese', icon: 'noodles' },
  { label: 'Japanese', icon: 'fish' },
  { label: 'Korean', icon: 'food-croissant' },
  { label: 'Vietnamese', icon: 'leaf' },
  { label: 'Mexican', icon: 'pepper-hot' },
  { label: 'Brazilian', icon: 'food-steak' },
  { label: 'American', icon: 'hamburger' },
  { label: 'Caribbean', icon: 'pineapple' },
  { label: 'African', icon: 'food-apple' },
  { label: 'Cameroon', icon: 'food' },
  { label: 'Nigeria', icon: 'food' },
  { label: 'Ghana', icon: 'food' },
  { label: 'Congo', icon: 'food' },
  { label: 'Haiti', icon: 'food' },
  { label: 'Middle Eastern', icon: 'food' },
  { label: 'Nordic', icon: 'snowflake' },
  { label: 'Other', icon: 'dots-horizontal' },
];
const TIMES = [
  { label: 'Any', icon: 'clock-outline' },
  { label: '< 15 min', icon: 'timer-sand' },
  { label: '< 30 min', icon: 'timer-sand-full' },
  { label: '< 1 hour', icon: 'clock' },
  { label: '1+ hour', icon: 'clock-alert' },
];
const DIFFICULTIES = [
  { label: 'Any', icon: 'help-circle-outline' },
  { label: 'Easy', icon: 'emoticon-happy-outline' },
  { label: 'Medium', icon: 'emoticon-neutral-outline' },
  { label: 'Hard', icon: 'emoticon-angry-outline' },
];

const mockRecipes = [
  { id: '1', title: 'Vegan Buddha Bowl', cuisine: 'Asian', diet: 'Vegan', time: '< 30 min', difficulty: 'Easy' },
  { id: '2', title: 'Spaghetti Carbonara', cuisine: 'Italian', diet: 'Any', time: '< 30 min', difficulty: 'Medium' },
  { id: '3', title: 'Jollof Rice', cuisine: 'African', diet: 'Any', time: '< 1 hour', difficulty: 'Medium' },
  { id: '4', title: 'Tacos', cuisine: 'Mexican', diet: 'Any', time: '< 30 min', difficulty: 'Easy' },
];

// Add types for filter options
interface FilterOption {
  label: string;
  icon?: string;
}

const FindByFiltersScreen = () => {
  const [diet, setDiet] = useState('Any');
  const [cuisine, setCuisine] = useState('Any');
  const [time, setTime] = useState('Any');
  const [difficulty, setDifficulty] = useState('Any');
  const [loading, setLoading] = useState(false);
  const navigation = useNavigation();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const [saveModalVisible, setSaveModalVisible] = useState(false);
  const [folders, setFolders] = useState<{ id: string, name: string }[]>([]);
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);
  const [isSaved, setIsSaved] = useState(false);

  const handleGenerate = async () => {
    // Compose a query string from filters for AI search
    const queryParts = [];
    if (diet && diet !== 'Any') queryParts.push(diet);
    if (cuisine && cuisine !== 'Any') queryParts.push(cuisine);
    if (time && time !== 'Any') queryParts.push(time);
    if (difficulty && difficulty !== 'Any') queryParts.push(difficulty);
    const query = queryParts.length > 0 ? queryParts.join(' ') : 'Any recipe';
    (navigation as any).navigate('RecipeResult', { query });
  };

  // Update renderChips to use types
  const renderChips = (
    options: FilterOption[],
    selected: string,
    setSelected: (val: string) => void
  ) => (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
      {options.map((opt: FilterOption) => (
        <TouchableOpacity
          key={opt.label}
          style={[styles.chip, selected === opt.label && styles.chipSelected]}
          onPress={() => setSelected(opt.label)}
        >
          {opt.icon && (
            <MaterialCommunityIcons name={opt.icon as any} size={18} color={selected === opt.label ? COLORS.white : COLORS.primary} style={{ marginRight: 6 }} />
          )}
          <Text style={selected === opt.label ? styles.chipTextSelected : styles.chipText}>{opt.label}</Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );

  const handleShare = (recipe: any) => {
    Share.share({
      message: `${recipe.title}\n\n${recipe.description}\n\nIngredients: ${recipe.ingredients.map((i: any) => i.name).join(', ')}\n\nSteps: ${recipe.steps.join('\n')}`,
    });
  };

  // Fetch folders when modal opens
  const fetchFolders = async () => {
    const res = await fetch('http://localhost:5555/api/cookbook/folders');
    const data = await res.json();
    setFolders(data.folders);
  };

  // Save recipe to selected folder
  const handleSave = async () => {
    if (!selectedFolder) return;
    setIsSaved(true);
    setSaveModalVisible(false);
  };

  return (
    <SafeAreaView style={[styles.container, isDark && styles.containerDark]}>
      <Text style={[styles.title, isDark && styles.titleDark]}>Find Recipes by Filters</Text>
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', padding: 16 }}>
        <TouchableOpacity onPress={() => { setSaveModalVisible(true); fetchFolders(); }}>
          <Ionicons
            name={isSaved ? 'bookmark' : 'bookmark-outline'}
            size={28}
            color={isSaved ? COLORS.primary : COLORS.text.primary}
            style={{ marginRight: 8 }}
          />
        </TouchableOpacity>
      </View>
      {renderChips(DIETS, diet, setDiet)}
      {renderChips(CUISINES, cuisine, setCuisine)}
      {renderChips(TIMES, time, setTime)}
      {renderChips(DIFFICULTIES, difficulty, setDifficulty)}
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
      <View style={{ alignItems: 'center', marginTop: 24 }}>
        <TouchableOpacity style={[styles.generateBtn, isDark && styles.generateBtnDark]} onPress={handleGenerate} disabled={loading}>
          {loading ? <ActivityIndicator color={isDark ? COLORS.primary : COLORS.white} /> : <Text style={[styles.generateBtnText, isDark && styles.generateBtnTextDark]}>Generate Recipe</Text>}
        </TouchableOpacity>
      </View>
      <Modal visible={saveModalVisible} animationType="slide" transparent>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' }}>
          <View style={{ backgroundColor: '#fff', borderRadius: 16, padding: 24, width: 320 }}>
            <Text style={{ fontWeight: 'bold', fontSize: 18, marginBottom: 12 }}>Save to Folder</Text>
            <FlatList
              data={folders}
              keyExtractor={item => item.id}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={{
                    padding: 12,
                    backgroundColor: selectedFolder === item.id ? COLORS.primary : COLORS.lightGray,
                    borderRadius: 8,
                    marginBottom: 8,
                  }}
                  onPress={() => setSelectedFolder(item.id)}
                >
                  <Text style={{ color: selectedFolder === item.id ? COLORS.white : COLORS.text.primary }}>{item.name}</Text>
                </TouchableOpacity>
              )}
            />
            <TouchableOpacity
              style={{ marginTop: 16, backgroundColor: COLORS.primary, borderRadius: 8, padding: 12, alignItems: 'center' }}
              onPress={handleSave}
              disabled={!selectedFolder}
            >
              <Text style={{ color: COLORS.white, fontWeight: 'bold' }}>Save</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setSaveModalVisible(false)} style={{ marginTop: 12, alignItems: 'center' }}>
              <Text style={{ color: COLORS.primary }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  containerDark: { backgroundColor: '#111' },
  title: { fontSize: SIZES.h2, fontWeight: 'bold', color: COLORS.primary, margin: SPACING.m },
  titleDark: { color: COLORS.white },
  chipRow: { flexDirection: 'row', marginHorizontal: SPACING.m, marginBottom: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.lightGray, borderRadius: 20, paddingVertical: 10, paddingHorizontal: 18, marginRight: 10, marginBottom: 6, elevation: 2 },
  chipSelected: { backgroundColor: COLORS.primary, elevation: 4 },
  chipText: { color: COLORS.primary, fontWeight: '500' },
  chipTextSelected: { color: COLORS.white, fontWeight: 'bold' },
  generateBtn: { backgroundColor: COLORS.primary, borderRadius: 16, paddingVertical: 14, paddingHorizontal: 32, alignItems: 'center' },
  generateBtnDark: { backgroundColor: COLORS.white },
  generateBtnText: { color: COLORS.white, fontWeight: 'bold', fontSize: SIZES.body1 },
  generateBtnTextDark: { color: COLORS.primary },
});

export default FindByFiltersScreen; 