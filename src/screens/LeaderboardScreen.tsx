import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, SafeAreaView, FlatList, Image, ActivityIndicator } from 'react-native';
import { getLeaderboard } from '../utils/api';
import { COLORS, SIZES, SPACING, SHADOWS } from '../utils/theme';

const LeaderboardScreen = () => {
  const [leaderboard, setLeaderboard] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    getLeaderboard()
      .then(data => setLeaderboard(data.leaderboard || []))
      .catch(() => setError('Failed to load leaderboard'))
      .finally(() => setLoading(false));
  }, []);

  const renderItem = ({ item, index }) => (
    <View style={[styles.row, index === 0 && styles.firstRow]}>
      <Text style={styles.rank}>{index + 1}</Text>
      <Image source={{ uri: item.avatar }} style={styles.avatar} />
      <View style={styles.info}>
        <Text style={styles.name}>{item.displayName || item.username}</Text>
        <Text style={styles.scoreLabel}>Score: <Text style={styles.score}>{item.score}</Text></Text>
      </View>
    </View>
  );

  if (loading) return <ActivityIndicator style={{ marginTop: 40 }} />;
  if (error) return <Text style={{ color: 'red', marginTop: 40 }}>{error}</Text>;

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>Leaderboard</Text>
      <FlatList
        data={leaderboard}
        keyExtractor={item => item.id}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  title: { fontSize: SIZES.h2, fontWeight: 'bold', color: COLORS.primary, margin: SPACING.m },
  list: { padding: SPACING.m },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.white, borderRadius: 12, marginBottom: SPACING.s, padding: SPACING.m, ...SHADOWS.small },
  firstRow: { backgroundColor: COLORS.secondary, borderWidth: 2, borderColor: COLORS.primary },
  rank: { fontSize: SIZES.h2, fontWeight: 'bold', color: COLORS.primary, width: 36, textAlign: 'center' },
  avatar: { width: 48, height: 48, borderRadius: 24, marginRight: 16 },
  info: { flex: 1 },
  name: { fontSize: SIZES.body1, fontWeight: 'bold', color: COLORS.text.primary },
  scoreLabel: { fontSize: SIZES.body3, color: COLORS.text.secondary },
  score: { color: COLORS.primary, fontWeight: 'bold' },
});

export default LeaderboardScreen; 