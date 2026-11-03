import React, { useState } from 'react';
import { View, Text, StyleSheet, SafeAreaView, TextInput, FlatList, TouchableOpacity, Image } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { COLORS, SIZES, SPACING } from '../utils/theme';
import { mockRecipes } from '../utils/mockData';

const ExploreScreen = ({ navigation }) => {
  const [search, setSearch] = useState('');
  const filtered = mockRecipes.filter(r => r.title.toLowerCase().includes(search.toLowerCase()));
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Explore</Text>
      </View>
      <View style={styles.searchBar}>
        <Ionicons name="search" size={20} color={COLORS.gray} />
        <TextInput
          style={styles.input}
          placeholder="Search recipes..."
          value={search}
          onChangeText={setSearch}
        />
      </View>
      <FlatList
        data={filtered}
        keyExtractor={item => item.id}
        numColumns={2}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.card} onPress={() => navigation.navigate('RecipeDetail', { recipeId: item.id })}>
            <Image source={{ uri: item.coverImage }} style={styles.image} />
            <Text style={styles.cardTitle}>{item.title}</Text>
          </TouchableOpacity>
        )}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: { padding: SPACING.m },
  title: { fontSize: SIZES.h2, fontWeight: 'bold', color: COLORS.primary },
  searchBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.white, borderRadius: 12, margin: SPACING.m, paddingHorizontal: SPACING.m, paddingVertical: 8 },
  input: { flex: 1, marginLeft: 8, fontSize: SIZES.body2, color: COLORS.text.primary },
  list: { paddingHorizontal: SPACING.s },
  card: { flex: 1, margin: SPACING.s, backgroundColor: COLORS.white, borderRadius: 12, overflow: 'hidden', alignItems: 'center', ...COLORS.SHADOWS?.small },
  image: { width: '100%', height: 100 },
  cardTitle: { fontSize: SIZES.body2, fontWeight: 'bold', color: COLORS.text.primary, margin: 8, textAlign: 'center' },
});

export default ExploreScreen; 