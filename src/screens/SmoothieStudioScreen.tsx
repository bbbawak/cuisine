import React, { useState } from 'react';
import { View, Text, StyleSheet, SafeAreaView, TextInput, TouchableOpacity, FlatList } from 'react-native';
import { COLORS, SIZES, SPACING } from '../utils/theme';

const funColors = ['#FF6B6B', '#4ECDC4', '#FFE66D', '#A0E7E5', '#FFAEBC', '#B4F8C8', '#FBE7C6'];

const SmoothieStudioScreen = () => {
  const [ingredient, setIngredient] = useState('');
  const [ingredients, setIngredients] = useState<string[]>([]);

  const addIngredient = () => {
    if (ingredient.trim() && !ingredients.includes(ingredient.trim().toLowerCase())) {
      setIngredients([...ingredients, ingredient.trim().toLowerCase()]);
      setIngredient('');
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>Smoothie Studio</Text>
      <Text style={styles.subtitle}>Create your own custom smoothie!</Text>
      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          placeholder="Add ingredient..."
          value={ingredient}
          onChangeText={setIngredient}
          onSubmitEditing={addIngredient}
        />
        <TouchableOpacity style={styles.addBtn} onPress={addIngredient}>
          <Text style={styles.addBtnText}>Add</Text>
        </TouchableOpacity>
      </View>
      <FlatList
        data={ingredients}
        keyExtractor={item => item}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsRow}
        renderItem={({ item, index }) => (
          <View style={[styles.chip, { backgroundColor: funColors[index % funColors.length] }]}> 
            <Text style={styles.chipText}>{item}</Text>
          </View>
        )}
      />
      <View style={styles.previewBox}>
        <Text style={styles.previewTitle}>Smoothie Preview</Text>
        <Text style={styles.previewText}>{ingredients.length ? ingredients.join(' + ') : 'Add ingredients to see your smoothie!'}</Text>
      </View>
      <TouchableOpacity style={styles.saveBtn}><Text style={styles.saveBtnText}>Save Smoothie</Text></TouchableOpacity>
    </SafeAreaView>
  );
};
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background, padding: SPACING.l },
  title: { fontSize: SIZES.h2, fontWeight: 'bold', color: COLORS.secondary, marginBottom: 8 },
  subtitle: { fontSize: SIZES.body2, color: COLORS.text.secondary, marginBottom: 16 },
  inputRow: { flexDirection: 'row', marginBottom: 16 },
  input: { flex: 1, backgroundColor: COLORS.white, borderRadius: 8, padding: 12, fontSize: SIZES.body2 },
  addBtn: { backgroundColor: COLORS.primary, borderRadius: 8, padding: 12, marginLeft: 8, justifyContent: 'center' },
  addBtnText: { color: COLORS.white, fontWeight: 'bold' },
  chipsRow: { flexDirection: 'row', marginBottom: 24 },
  chip: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, marginRight: 8 },
  chipText: { color: COLORS.white, fontWeight: 'bold' },
  previewBox: { backgroundColor: COLORS.white, borderRadius: 12, padding: 24, alignItems: 'center', marginBottom: 24 },
  previewTitle: { fontSize: SIZES.body1, fontWeight: 'bold', color: COLORS.primary, marginBottom: 8 },
  previewText: { fontSize: SIZES.body2, color: COLORS.text.primary, textAlign: 'center' },
  saveBtn: { backgroundColor: COLORS.secondary, borderRadius: 12, padding: 16, alignItems: 'center' },
  saveBtnText: { color: COLORS.white, fontWeight: 'bold', fontSize: SIZES.body1 },
});
export default SmoothieStudioScreen; 