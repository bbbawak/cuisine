import React, { useState } from 'react';
import { View, Text, StyleSheet, SafeAreaView, TextInput, TouchableOpacity, ScrollView } from 'react-native';
import { COLORS, SIZES, SPACING } from '../utils/theme';
import { generateRecipe } from '../utils/api';

const CreateScreen = () => {
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [image, setImage] = useState('');
  const [ingredients, setIngredients] = useState('');
  const [steps, setSteps] = useState('');
  const [loading, setLoading] = useState(false);
  const [generatedRecipe, setGeneratedRecipe] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async () => {
    setLoading(true);
    setError(null);
    setGeneratedRecipe(null);
    try {
      const ingredientList = ingredients.split(',').map(i => i.trim()).filter(Boolean);
      const result = await generateRecipe(ingredientList, '', '');
      setGeneratedRecipe(result.recipe);
    } catch (err) {
      setError('Failed to generate recipe.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.title}>Create Recipe</Text>
        <TextInput style={styles.input} placeholder="Title" value={title} onChangeText={setTitle} />
        <TextInput style={styles.input} placeholder="Description" value={desc} onChangeText={setDesc} />
        <TextInput style={styles.input} placeholder="Image URL" value={image} onChangeText={setImage} />
        <TextInput style={styles.input} placeholder="Ingredients (comma separated)" value={ingredients} onChangeText={setIngredients} />
        <TextInput style={styles.input} placeholder="Steps (comma separated)" value={steps} onChangeText={setSteps} />
        <TouchableOpacity style={styles.button} onPress={handleSubmit} disabled={loading}>
          <Text style={styles.buttonText}>{loading ? 'Generating...' : 'Submit'}</Text>
        </TouchableOpacity>
        {generatedRecipe && (
          <View style={{ marginTop: 24, backgroundColor: COLORS.white, borderRadius: 8, padding: 16 }}>
            <Text style={{ fontWeight: 'bold', marginBottom: 8 }}>AI Generated Recipe:</Text>
            <Text>{generatedRecipe}</Text>
          </View>
        )}
        {error && (
          <Text style={{ color: 'red', marginTop: 16 }}>{error}</Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  scroll: { padding: SPACING.l },
  title: { fontSize: SIZES.h2, fontWeight: 'bold', color: COLORS.primary, marginBottom: 24 },
  input: { backgroundColor: COLORS.white, borderRadius: 8, padding: 12, marginBottom: 16, fontSize: SIZES.body2 },
  button: { backgroundColor: COLORS.primary, borderRadius: 12, padding: 16, alignItems: 'center', marginTop: 16 },
  buttonText: { color: COLORS.white, fontWeight: 'bold', fontSize: SIZES.body1 },
});
export default CreateScreen; 