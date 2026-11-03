import React, { useState } from 'react';
import { View, Text, StyleSheet, SafeAreaView, FlatList, TouchableOpacity, TextInput, ScrollView, ActivityIndicator, Alert } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { COLORS, SIZES, SPACING } from '../utils/theme';
import { useNavigation } from '@react-navigation/native';
import { RecipeCardSkeleton } from '../components/Recipe/RecipeCard';

const mockPantryRecipes = [
  { id: '1', title: 'Omelette', pantry: ['egg', 'milk', 'cheese'] },
  { id: '2', title: 'Tomato Soup', pantry: ['tomato', 'onion', 'garlic'] },
  { id: '3', title: 'Chicken Stir Fry', pantry: ['chicken', 'soy sauce', 'broccoli'] },
  { id: '4', title: 'Fruit Salad', pantry: ['apple', 'banana', 'orange'] },
];

const FindByPantryScreen = () => {
  const [input, setInput] = useState('');
  const [pantry, setPantry] = useState([]);
  const [loading, setLoading] = useState(false);
  const navigation = useNavigation();

  const addPantryItem = () => {
    if (input.trim() && !pantry.includes(input.trim().toLowerCase())) {
      setPantry([...pantry, input.trim().toLowerCase()]);
      setInput('');
    }
  };
  const removePantryItem = (item) => setPantry(pantry.filter(i => i !== item));

  const filtered = mockPantryRecipes.filter(r => pantry.every(item => r.pantry.includes(item)));

  const handleGenerate = async () => {
    if (pantry.length === 0) {
      Alert.alert('Please add at least one pantry item.');
      return;
    }
    const query = pantry.join(', ') + ' pantry recipes';
    navigation.navigate('RecipeResult', { query });
  };

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>Find Recipes by Pantry</Text>
      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          placeholder="Add pantry item..."
          value={input}
          onChangeText={setInput}
          onSubmitEditing={addPantryItem}
        />
        <TouchableOpacity style={styles.addBtn} onPress={addPantryItem}><Ionicons name="add-circle" size={28} color={COLORS.primary} /></TouchableOpacity>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
        {pantry.map(item => (
          <View key={item} style={styles.chip}>
            <Text style={styles.chipText}>{item}</Text>
            <TouchableOpacity onPress={() => removePantryItem(item)}><Ionicons name="close-circle" size={18} color={COLORS.error} /></TouchableOpacity>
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
            <Text style={styles.recipeMeta}>Pantry: {item.pantry.join(', ')}</Text>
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

export default FindByPantryScreen; 