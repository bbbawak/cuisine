import React from 'react';
import { View, Text, StyleSheet, SafeAreaView, FlatList, TouchableOpacity, Image } from 'react-native';
import { COLORS, SIZES, SPACING } from '../utils/theme';
import { mockRecipes } from '../utils/mockData';

const SavedRecipesScreen = ({ navigation }) => {
  const savedRecipes = mockRecipes.filter(r => r.saved);
  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>Saved Recipes</Text>
      <FlatList
        data={savedRecipes}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.card} onPress={() => navigation.navigate('RecipeDetail', { recipeId: item.id })}>
            <Image source={{ uri: item.coverImage }} style={styles.image} />
            <View style={styles.info}>
              <Text style={styles.cardTitle}>{item.title}</Text>
            </View>
          </TouchableOpacity>
        )}
        ListEmptyComponent={<Text style={styles.empty}>No saved recipes yet!</Text>}
      />
    </SafeAreaView>
  );
};
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  title: { fontSize: SIZES.h2, fontWeight: 'bold', color: COLORS.primary, margin: SPACING.m },
  list: { padding: SPACING.m },
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.white, borderRadius: 12, marginBottom: SPACING.m, padding: SPACING.m, ...COLORS.SHADOWS?.small },
  image: { width: 60, height: 60, borderRadius: 8, marginRight: 16 },
  info: { flex: 1 },
  cardTitle: { fontSize: SIZES.body1, fontWeight: 'bold', color: COLORS.text.primary },
  empty: { textAlign: 'center', color: COLORS.text.secondary, marginTop: 40, fontSize: SIZES.body2 },
});
export default SavedRecipesScreen; 