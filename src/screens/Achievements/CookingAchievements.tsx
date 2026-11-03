import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Image } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { COLORS, SIZES, SPACING } from '../../utils/theme';

interface Achievement {
  id: string;
  title: string;
  description: string;
  icon: string;
  progress: number;
  maxProgress: number;
  unlocked: boolean;
  category: 'technique' | 'social' | 'exploration' | 'mastery';
}

const achievements: Achievement[] = [
  {
    id: '1',
    title: 'Knife Master',
    description: 'Perfect your cutting techniques',
    icon: 'cut',
    progress: 7,
    maxProgress: 10,
    unlocked: false,
    category: 'technique'
  },
  {
    id: '2',
    title: 'Social Chef',
    description: 'Cook with 5 different friends',
    icon: 'people',
    progress: 3,
    maxProgress: 5,
    unlocked: false,
    category: 'social'
  },
  {
    id: '3',
    title: 'World Explorer',
    description: 'Cook dishes from 10 different cuisines',
    icon: 'globe',
    progress: 8,
    maxProgress: 10,
    unlocked: false,
    category: 'exploration'
  },
  // Add more achievements as needed
];

const CookingAchievements = () => {
  const renderAchievementCard = (achievement: Achievement) => (
    <TouchableOpacity key={achievement.id} style={styles.achievementCard}>
      <View style={[
        styles.iconContainer,
        achievement.unlocked && styles.unlockedIcon
      ]}>
        <Ionicons 
          name={achievement.icon as any} 
          size={32} 
          color={achievement.unlocked ? COLORS.white : COLORS.text.secondary} 
        />
      </View>
      <View style={styles.achievementInfo}>
        <Text style={styles.achievementTitle}>{achievement.title}</Text>
        <Text style={styles.achievementDesc}>{achievement.description}</Text>
        <View style={styles.progressContainer}>
          <View style={styles.progressBar}>
            <View 
              style={[
                styles.progressFill,
                { width: `${(achievement.progress / achievement.maxProgress) * 100}%` }
              ]} 
            />
          </View>
          <Text style={styles.progressText}>
            {achievement.progress}/{achievement.maxProgress}
          </Text>
        </View>
      </View>
      {achievement.unlocked && (
        <View style={styles.unlockedBadge}>
          <Ionicons name="checkmark-circle" size={24} color={COLORS.success} />
        </View>
      )}
    </TouchableOpacity>
  );

  const renderCategorySection = (category: Achievement['category']) => {
    const categoryAchievements = achievements.filter(a => a.category === category);
    
    return (
      <View style={styles.categorySection}>
        <Text style={styles.categoryTitle}>
          {category.charAt(0).toUpperCase() + category.slice(1)} Achievements
        </Text>
        <View style={styles.achievementsList}>
          {categoryAchievements.map(renderAchievementCard)}
        </View>
      </View>
    );
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Your Cooking Journey</Text>
        <View style={styles.statsContainer}>
          <View style={styles.statItem}>
            <Text style={styles.statValue}>12</Text>
            <Text style={styles.statLabel}>Achievements</Text>
          </View>
          <View style={styles.statItem}>
            <Text style={styles.statValue}>Level 5</Text>
            <Text style={styles.statLabel}>Chef Level</Text>
          </View>
          <View style={styles.statItem}>
            <Text style={styles.statValue}>1.2k</Text>
            <Text style={styles.statLabel}>Points</Text>
          </View>
        </View>
      </View>

      {renderCategorySection('technique')}
      {renderCategorySection('social')}
      {renderCategorySection('exploration')}
      {renderCategorySection('mastery')}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    padding: SPACING.l,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.lightGray,
  },
  title: {
    fontSize: SIZES.h1,
    fontWeight: 'bold',
    color: COLORS.text.primary,
    marginBottom: SPACING.m,
  },
  statsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: SPACING.m,
  },
  statItem: {
    alignItems: 'center',
  },
  statValue: {
    fontSize: SIZES.h2,
    fontWeight: 'bold',
    color: COLORS.primary,
  },
  statLabel: {
    fontSize: SIZES.body3,
    color: COLORS.text.secondary,
    marginTop: SPACING.xs,
  },
  categorySection: {
    padding: SPACING.m,
  },
  categoryTitle: {
    fontSize: SIZES.h2,
    fontWeight: 'bold',
    color: COLORS.text.primary,
    marginBottom: SPACING.m,
  },
  achievementsList: {
    gap: SPACING.m,
  },
  achievementCard: {
    flexDirection: 'row',
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: SPACING.m,
    alignItems: 'center',
    ...COLORS.shadow?.small,
  },
  iconContainer: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: COLORS.lightGray,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.m,
  },
  unlockedIcon: {
    backgroundColor: COLORS.primary,
  },
  achievementInfo: {
    flex: 1,
  },
  achievementTitle: {
    fontSize: SIZES.body2,
    fontWeight: 'bold',
    color: COLORS.text.primary,
    marginBottom: SPACING.xs,
  },
  achievementDesc: {
    fontSize: SIZES.body3,
    color: COLORS.text.secondary,
    marginBottom: SPACING.s,
  },
  progressContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  progressBar: {
    flex: 1,
    height: 4,
    backgroundColor: COLORS.lightGray,
    borderRadius: 2,
    marginRight: SPACING.s,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: COLORS.primary,
  },
  progressText: {
    fontSize: SIZES.body3,
    color: COLORS.text.secondary,
  },
  unlockedBadge: {
    position: 'absolute',
    top: SPACING.m,
    right: SPACING.m,
  },
});

export default CookingAchievements; 