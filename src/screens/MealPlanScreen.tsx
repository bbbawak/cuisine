import React, { useState } from 'react';
import { View, Text, StyleSheet, SafeAreaView, TextInput, TouchableOpacity, ScrollView, ActivityIndicator } from 'react-native';
import { COLORS, SIZES, SPACING } from '../utils/theme';
import { generateMealPlan } from '../utils/api';

const MealPlanScreen = () => {
  const [goals, setGoals] = useState('');
  const [days, setDays] = useState('7');
  const [preferences, setPreferences] = useState('');
  const [loading, setLoading] = useState(false);
  const [mealPlan, setMealPlan] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async () => {
    setLoading(true);
    setError(null);
    setMealPlan(null);
    try {
      const result = await generateMealPlan(goals, parseInt(days, 10), preferences);
      setMealPlan(result.mealPlan);
    } catch (err) {
      setError('Failed to generate meal plan.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.title}>AI Meal Planner</Text>
        <TextInput style={styles.input} placeholder="Goals (e.g. high protein, low carb)" value={goals} onChangeText={setGoals} />
        <TextInput style={styles.input} placeholder="Number of days" value={days} onChangeText={setDays} keyboardType="numeric" />
        <TextInput style={styles.input} placeholder="Preferences (e.g. vegan, gluten-free)" value={preferences} onChangeText={setPreferences} />
        <TouchableOpacity style={styles.button} onPress={handleGenerate} disabled={loading}>
          <Text style={styles.buttonText}>{loading ? 'Generating...' : 'Generate Meal Plan'}</Text>
        </TouchableOpacity>
        {mealPlan && (
          <View style={styles.resultBox}>
            <Text style={styles.resultTitle}>Your AI Meal Plan:</Text>
            <Text style={styles.resultText}>{mealPlan}</Text>
          </View>
        )}
        {error && (
          <Text style={{ color: 'red', marginTop: 16 }}>{error}</Text>
        )}
        {loading && <ActivityIndicator style={{ marginTop: 16 }} />}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  scroll: { padding: SPACING.l },
  title: { fontSize: SIZES.h2, fontWeight: 'bold', color: COLORS.primary, marginBottom: 24 },
  input: { backgroundColor: COLORS.white, borderRadius: 8, padding: 12, marginBottom: 16, fontSize: SIZES.body2 },
  button: { backgroundColor: COLORS.primary, borderRadius: 12, padding: 16, alignItems: 'center', marginTop: 8 },
  buttonText: { color: COLORS.white, fontWeight: 'bold', fontSize: SIZES.body1 },
  resultBox: { marginTop: 24, backgroundColor: COLORS.white, borderRadius: 8, padding: 16 },
  resultTitle: { fontWeight: 'bold', marginBottom: 8 },
  resultText: { color: COLORS.text.primary },
});

export default MealPlanScreen; 