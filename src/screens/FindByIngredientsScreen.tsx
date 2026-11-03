import React, { useState } from 'react';
import { View, Text, StyleSheet, SafeAreaView, FlatList, TouchableOpacity, TextInput, ScrollView, ActivityIndicator, Alert } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { COLORS, SIZES, SPACING } from '../utils/theme';
import { useNavigation } from '@react-navigation/native';
import { RecipeCardSkeleton } from '../components/Recipe/RecipeCard';

const mockRecipes = [
  { id: '1', title: 'Avocado Toast', ingredients: ['avocado', 'bread', 'egg'] },
  { id: '2', title: 'Veggie Stir Fry', ingredients: ['broccoli', 'carrot', 'soy sauce'] },
  { id: '3', title: 'Pasta Primavera', ingredients: ['pasta', 'tomato', 'zucchini'] },
  { id: '4', title: 'Egg Fried Rice', ingredients: ['egg', 'rice', 'peas'] },
];

const FindByIngredientsScreen = () => {
  const [input, setInput] = useState('');
  const [ingredients, setIngredients] = useState([]);
  const [loading, setLoading] = useState(false);
  const navigation = useNavigation();

  const addIngredient = () => {
    if (input.trim() && !ingredients.includes(input.trim().toLowerCase())) {
      setIngredients([...ingredients, input.trim().toLowerCase()]);
      setInput('');
    }
  };
  const removeIngredient = (ing) => setIngredients(ingredients.filter(i => i !== ing));

  const filtered = mockRecipes.filter(r => ingredients.every(ing => r.ingredients.includes(ing)));

  const handleGenerate = async () => {
    if (ingredients.length === 0) {
      Alert.alert('Please add at least one ingredient.');
      return;
    }
    const query = ingredients.join(', ') + ' recipes';
    navigation.navigate('RecipeResult', { query });
  };

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>Find Recipes by Ingredients</Text>
      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          placeholder="Add ingredient..."
          value={input}
          onChangeText={setInput}
          onSubmitEditing={addIngredient}
        />
        <TouchableOpacity style={styles.addBtn} onPress={addIngredient}><Ionicons name="add-circle" size={28} color={COLORS.primary} /></TouchableOpacity>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
        {ingredients.map(ing => (
          <View key={ing} style={styles.chip}>
            <Text style={styles.chipText}>{ing}</Text>
            <TouchableOpacity onPress={() => removeIngredient(ing)}><Ionicons name="close-circle" size={18} color={COLORS.error} /></TouchableOpacity>
          </View>
        ))}
      </ScrollView>
      <View style={{ alignItems: 'center', marginTop: 24 }}>
        <TouchableOpacity style={[styles.addBtn, { backgroundColor: COLORS.primary, borderRadius: 12, paddingHorizontal: 32, paddingVertical: 12 }]} onPress={handleGenerate} disabled={loading}>
          {loading ? (
            <View style={{ alignItems: 'center' }}>
              <Text style={{ fontSize: 36, marginBottom: 8 }}>👨‍🍳</Text>
              <Text style={{ color: COLORS.primary, marginBottom: 16 }}>Cooking up your recipes...</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' }}>
                {[...Array(4)].map((_, i) => (
                  <RecipeCardSkeleton key={i} />
                ))}
              </View>
            </View>
          ) : <Text style={{ color: COLORS.white, fontWeight: 'bold', fontSize: SIZES.body1 }}>Generate Recipe</Text>}
        </TouchableOpacity>
      </View>
      <FlatList
        data={filtered}
        keyExtractor={item => item.id}
        renderItem={({ item }) => (
          <View style={styles.recipeCard}>
            <Text style={styles.recipeTitle}>{item.title}</Text>
            <Text style={styles.recipeMeta}>Ingredients: {item.ingredients.join(', ')}</Text>
          </View>
        )}
        contentContainerStyle={{ padding: SPACING.m }}
        ListEmptyComponent={<Text style={{ textAlign: 'center', marginTop: 40 }}>No recipes found.</Text>}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  title: { fontSize: SIZES.h2, fontWeight: 'bold', color: COLORS.primary, margin: SPACING.m },
  inputRow: { flexDirection: 'row', alignItems: 'center', marginHorizontal: SPACING.m, marginBottom: 8 },
  input: { flex: 1, backgroundColor: COLORS.white, borderRadius: 8, padding: 12, fontSize: SIZES.body2, borderWidth: 1, borderColor: COLORS.lightGray },
  addBtn: { marginLeft: 8 },
  chipRow: { flexDirection: 'row', marginHorizontal: SPACING.m, marginBottom: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.lightGray, borderRadius: 16, paddingVertical: 8, paddingHorizontal: 16, marginRight: 8 },
  chipText: { color: COLORS.text.primary, marginRight: 4 },
  recipeCard: { backgroundColor: COLORS.white, borderRadius: 12, padding: 16, marginBottom: 12, ...COLORS.SHADOWS?.small },
  recipeTitle: { fontSize: SIZES.body1, fontWeight: 'bold', color: COLORS.primary },
  recipeMeta: { fontSize: SIZES.body3, color: COLORS.text.secondary, marginTop: 4 },
});

export default FindByIngredientsScreen; 