import React, { useState } from 'react';
import { View, Text, StyleSheet, SafeAreaView, FlatList, Image, TouchableOpacity, ActivityIndicator } from 'react-native';
import { COLORS, SIZES, SPACING } from '../utils/theme';
import { mockUsers, mockRecipes } from '../utils/mockData';
import { followUser } from '../utils/api';

const user = mockUsers[0];
const userRecipes = mockRecipes.filter(r => r.authorId === user.id);

const UserProfileScreen = ({ navigation }) => {
  // Assume not following by default; in real app, fetch this from backend
  const [isFollowing, setIsFollowing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleFollow = async () => {
    setLoading(true);
    setError(null);
    try {
      await followUser(user.id);
      setIsFollowing(!isFollowing);
    } catch (err) {
      setError('Failed to update follow status');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Image source={{ uri: user.avatar }} style={styles.avatar} />
        <Text style={styles.name}>{user.displayName}</Text>
        <Text style={styles.bio}>{user.bio}</Text>
        <View style={styles.statsRow}>
          <View style={styles.stat}><Text style={styles.statNumber}>{user.followers}</Text><Text style={styles.statLabel}>Followers</Text></View>
          <View style={styles.stat}><Text style={styles.statNumber}>{user.following}</Text><Text style={styles.statLabel}>Following</Text></View>
        </View>
        <TouchableOpacity
          style={[styles.followBtn, isFollowing ? styles.unfollowBtn : styles.followBtn]}
          onPress={handleFollow}
          disabled={loading}
        >
          <Text style={styles.followBtnText}>{loading ? '...' : isFollowing ? 'Unfollow' : 'Follow'}</Text>
        </TouchableOpacity>
        {error && <Text style={{ color: 'red', marginTop: 4 }}>{error}</Text>}
      </View>
      <Text style={styles.sectionTitle}>Recipes</Text>
      <FlatList
        data={userRecipes}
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
        ListEmptyComponent={<Text style={styles.empty}>No recipes yet!</Text>}
      />
    </SafeAreaView>
  );
};
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: { alignItems: 'center', marginTop: SPACING.l, marginBottom: SPACING.l },
  avatar: { width: 100, height: 100, borderRadius: 50, marginBottom: 12 },
  name: { fontSize: SIZES.h2, fontWeight: 'bold', color: COLORS.text.primary },
  bio: { fontSize: SIZES.body3, color: COLORS.text.secondary, textAlign: 'center', marginVertical: 8, paddingHorizontal: 24 },
  statsRow: { flexDirection: 'row', justifyContent: 'center', marginVertical: 12 },
  stat: { alignItems: 'center', marginHorizontal: 24 },
  statNumber: { fontSize: SIZES.body1, fontWeight: 'bold', color: COLORS.primary },
  statLabel: { fontSize: SIZES.body3, color: COLORS.text.secondary },
  followBtn: { backgroundColor: COLORS.primary, borderRadius: 20, paddingVertical: 8, paddingHorizontal: 32, marginTop: 8 },
  unfollowBtn: { backgroundColor: COLORS.gray },
  followBtnText: { color: COLORS.white, fontWeight: 'bold', fontSize: SIZES.body2 },
  sectionTitle: { fontSize: SIZES.body1, fontWeight: 'bold', color: COLORS.primary, marginLeft: SPACING.m, marginBottom: 8 },
  list: { padding: SPACING.m },
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.white, borderRadius: 12, marginBottom: SPACING.m, padding: SPACING.m, ...COLORS.SHADOWS?.small },
  image: { width: 60, height: 60, borderRadius: 8, marginRight: 16 },
  info: { flex: 1 },
  cardTitle: { fontSize: SIZES.body1, fontWeight: 'bold', color: COLORS.text.primary },
  empty: { textAlign: 'center', color: COLORS.text.secondary, marginTop: 40, fontSize: SIZES.body2 },
});
export default UserProfileScreen; 