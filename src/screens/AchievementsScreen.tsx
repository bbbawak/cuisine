import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, SafeAreaView, FlatList, ActivityIndicator, ProgressBarAndroid, Platform, ProgressViewIOS } from 'react-native';
import { getAchievements } from '../utils/api';
import { COLORS, SIZES, SPACING } from '../utils/theme';

const AchievementsScreen = () => {
  const [achievements, setAchievements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    getAchievements()
      .then(data => setAchievements(data.achievements || []))
      .catch(() => setError('Failed to load achievements'))
      .finally(() => setLoading(false));
  }, []);

  const renderItem = ({ item }) => (
    <View style={[styles.achievementCard, !item.unlocked && styles.lockedCard]}>
      <Text style={styles.icon}>{item.icon}</Text>
      <View style={styles.info}>
        <Text style={styles.name}>{item.name}</Text>
        <Text style={styles.desc}>{item.description}</Text>
        {item.unlocked ? (
          <Text style={styles.unlocked}>Unlocked!</Text>
        ) : item.progress !== undefined && item.total !== undefined ? (
          <View style={styles.progressContainer}>
            {Platform.OS === 'ios' ? (
              <ProgressViewIOS
                progress={item.progress / item.total}
                style={styles.progressBar}
                progressTintColor={COLORS.primary}
              />
            ) : (
              <ProgressBarAndroid
                styleAttr="Horizontal"
                indeterminate={false}
                progress={item.progress / item.total}
                color={COLORS.primary}
                style={styles.progressBar}
              />
            )}
            <Text style={styles.progressText}>{item.progress} / {item.total}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );

  if (loading) return <ActivityIndicator style={{ marginTop: 40 }} />;
  if (error) return <Text style={{ color: 'red', marginTop: 40 }}>{error}</Text>;

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>Achievements</Text>
      <FlatList
        data={achievements}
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
  achievementCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.white, borderRadius: 12, marginBottom: SPACING.m, padding: SPACING.m, ...COLORS.SHADOWS?.small },
  lockedCard: { opacity: 0.5 },
  icon: { fontSize: 36, marginRight: 16 },
  info: { flex: 1 },
  name: { fontSize: SIZES.body1, fontWeight: 'bold', color: COLORS.text.primary },
  desc: { fontSize: SIZES.body3, color: COLORS.text.secondary, marginBottom: 4 },
  unlocked: { color: COLORS.primary, fontWeight: 'bold', marginTop: 4 },
  progressContainer: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  progressBar: { flex: 1, height: 8, marginRight: 8 },
  progressText: { fontSize: SIZES.body3, color: COLORS.text.secondary },
});

export default AchievementsScreen; 