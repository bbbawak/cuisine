import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Image } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { COLORS, SIZES, SPACING } from '../../utils/theme';

interface CookingChallenge {
  id: string;
  title: string;
  description: string;
  difficulty: 'easy' | 'medium' | 'hard';
  participants: number;
  deadline?: Date;
  reward: {
    badge: string;
    points: number;
  };
}

interface CookingGroup {
  id: string;
  name: string;
  members: number;
  description: string;
  upcomingEvents: number;
}

const CookingSocialHub = () => {
  const [activeTab, setActiveTab] = useState<'challenges' | 'groups' | 'events' | 'achievements'>('challenges');

  const renderChallenges = () => (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Active Challenges 🏆</Text>
        <TouchableOpacity style={styles.createButton}>
          <Ionicons name="add-circle-outline" size={24} color={COLORS.primary} />
          <Text style={styles.createButtonText}>Create Challenge</Text>
        </TouchableOpacity>
      </View>

      {/* Challenge Cards */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <TouchableOpacity style={styles.challengeCard}>
          <View style={styles.challengeBadge}>
            <Ionicons name="flame" size={32} color={COLORS.white} />
          </View>
          <Text style={styles.challengeTitle}>Weekend Pasta Master</Text>
          <Text style={styles.challengeDesc}>Make the perfect pasta from scratch!</Text>
          <View style={styles.challengeStats}>
            <Text style={styles.statText}>🏃‍♂️ 45 Participants</Text>
            <Text style={styles.statText}>⭐ 500 Points</Text>
          </View>
          <TouchableOpacity style={styles.joinButton}>
            <Text style={styles.joinButtonText}>Join Challenge</Text>
          </TouchableOpacity>
        </TouchableOpacity>

        <TouchableOpacity style={styles.challengeCard}>
          <View style={[styles.challengeBadge, { backgroundColor: COLORS.secondary }]}>
            <Ionicons name="restaurant" size={32} color={COLORS.white} />
          </View>
          <Text style={styles.challengeTitle}>Duet Challenge</Text>
          <Text style={styles.challengeDesc}>Cook together virtually with a friend!</Text>
          <View style={styles.challengeStats}>
            <Text style={styles.statText}>👥 12 Duets</Text>
            <Text style={styles.statText}>🎖 Special Badge</Text>
          </View>
          <TouchableOpacity style={styles.joinButton}>
            <Text style={styles.joinButtonText}>Find Partner</Text>
          </TouchableOpacity>
        </TouchableOpacity>
      </ScrollView>

      {/* Achievement Tracking */}
      <View style={styles.achievementsSection}>
        <Text style={styles.subsectionTitle}>Your Achievements</Text>
        <View style={styles.badgeGrid}>
          <View style={styles.badgeItem}>
            <Ionicons name="trophy" size={32} color={COLORS.primary} />
            <Text style={styles.badgeTitle}>Master Chef</Text>
            <Text style={styles.badgeProgress}>Level 3</Text>
          </View>
          <View style={styles.badgeItem}>
            <Ionicons name="flame" size={32} color={COLORS.secondary} />
            <Text style={styles.badgeTitle}>Hot Streak</Text>
            <Text style={styles.badgeProgress}>5 Days</Text>
          </View>
          <View style={styles.badgeItem}>
            <Ionicons name="people" size={32} color={COLORS.accent} />
            <Text style={styles.badgeTitle}>Social Cook</Text>
            <Text style={styles.badgeProgress}>Silver</Text>
          </View>
        </View>
      </View>
    </View>
  );

  const renderGroups = () => (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Cooking Groups 👥</Text>
        <TouchableOpacity style={styles.createButton}>
          <Ionicons name="add-circle-outline" size={24} color={COLORS.primary} />
          <Text style={styles.createButtonText}>Create Group</Text>
        </TouchableOpacity>
      </View>

      {/* Group Cards */}
      <ScrollView showsVerticalScrollIndicator={false}>
        <TouchableOpacity style={styles.groupCard}>
          <Image 
            source={{ uri: 'https://example.com/pasta-lovers.jpg' }} 
            style={styles.groupImage}
          />
          <View style={styles.groupInfo}>
            <Text style={styles.groupName}>Pasta Lovers</Text>
            <Text style={styles.groupDesc}>Share and discover authentic pasta recipes</Text>
            <View style={styles.groupStats}>
              <Text style={styles.statText}>👥 128 Members</Text>
              <Text style={styles.statText}>📅 2 Upcoming Events</Text>
            </View>
          </View>
        </TouchableOpacity>

        <TouchableOpacity style={styles.groupCard}>
          <Image 
            source={{ uri: 'https://example.com/local-ingredients.jpg' }} 
            style={styles.groupImage}
          />
          <View style={styles.groupInfo}>
            <Text style={styles.groupName}>Local Ingredients Hunters</Text>
            <Text style={styles.groupDesc}>Find and share local ingredient sources</Text>
            <View style={styles.groupStats}>
              <Text style={styles.statText}>👥 56 Members</Text>
              <Text style={styles.statText}>🗺 Your Area</Text>
            </View>
          </View>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );

  const renderEvents = () => (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Upcoming Events 📅</Text>
        <TouchableOpacity style={styles.createButton}>
          <Ionicons name="add-circle-outline" size={24} color={COLORS.primary} />
          <Text style={styles.createButtonText}>Host Event</Text>
        </TouchableOpacity>
      </View>

      {/* Event Cards */}
      <ScrollView showsVerticalScrollIndicator={false}>
        <TouchableOpacity style={styles.eventCard}>
          <View style={styles.eventDateTime}>
            <Text style={styles.eventDate}>SAT</Text>
            <Text style={styles.eventDate}>25</Text>
          </View>
          <View style={styles.eventInfo}>
            <Text style={styles.eventTitle}>Virtual Pizza Night</Text>
            <Text style={styles.eventDesc}>Learn to make authentic Neapolitan pizza</Text>
            <View style={styles.eventStats}>
              <Text style={styles.statText}>👥 24/30 Spots</Text>
              <Text style={styles.statText}>🕒 7:00 PM</Text>
            </View>
          </View>
        </TouchableOpacity>

        <TouchableOpacity style={styles.eventCard}>
          <View style={styles.eventDateTime}>
            <Text style={styles.eventDate}>SUN</Text>
            <Text style={styles.eventDate}>26</Text>
          </View>
          <View style={styles.eventInfo}>
            <Text style={styles.eventTitle}>Seasonal Ingredients Workshop</Text>
            <Text style={styles.eventDesc}>Explore spring vegetables and herbs</Text>
            <View style={styles.eventStats}>
              <Text style={styles.statText}>👥 12/15 Spots</Text>
              <Text style={styles.statText}>🕒 2:00 PM</Text>
            </View>
          </View>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );

  return (
    <View style={styles.container}>
      {/* Navigation Tabs */}
      <View style={styles.tabs}>
        <TouchableOpacity 
          style={[styles.tab, activeTab === 'challenges' && styles.activeTab]}
          onPress={() => setActiveTab('challenges')}
        >
          <Ionicons 
            name="trophy" 
            size={24} 
            color={activeTab === 'challenges' ? COLORS.primary : COLORS.text.secondary} 
          />
          <Text style={[styles.tabText, activeTab === 'challenges' && styles.activeTabText]}>
            Challenges
          </Text>
        </TouchableOpacity>

        <TouchableOpacity 
          style={[styles.tab, activeTab === 'groups' && styles.activeTab]}
          onPress={() => setActiveTab('groups')}
        >
          <Ionicons 
            name="people" 
            size={24} 
            color={activeTab === 'groups' ? COLORS.primary : COLORS.text.secondary} 
          />
          <Text style={[styles.tabText, activeTab === 'groups' && styles.activeTabText]}>
            Groups
          </Text>
        </TouchableOpacity>

        <TouchableOpacity 
          style={[styles.tab, activeTab === 'events' && styles.activeTab]}
          onPress={() => setActiveTab('events')}
        >
          <Ionicons 
            name="calendar" 
            size={24} 
            color={activeTab === 'events' ? COLORS.primary : COLORS.text.secondary} 
          />
          <Text style={[styles.tabText, activeTab === 'events' && styles.activeTabText]}>
            Events
          </Text>
        </TouchableOpacity>
      </View>

      {/* Content */}
      <ScrollView style={styles.content}>
        {activeTab === 'challenges' && renderChallenges()}
        {activeTab === 'groups' && renderGroups()}
        {activeTab === 'events' && renderEvents()}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: COLORS.white,
    paddingVertical: SPACING.s,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.lightGray,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    padding: SPACING.s,
  },
  activeTab: {
    borderBottomWidth: 2,
    borderBottomColor: COLORS.primary,
  },
  tabText: {
    fontSize: SIZES.body3,
    color: COLORS.text.secondary,
    marginTop: SPACING.xs,
  },
  activeTabText: {
    color: COLORS.primary,
    fontWeight: 'bold',
  },
  content: {
    flex: 1,
  },
  section: {
    padding: SPACING.m,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.m,
  },
  sectionTitle: {
    fontSize: SIZES.h2,
    fontWeight: 'bold',
    color: COLORS.text.primary,
  },
  createButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.lightGray,
    padding: SPACING.s,
    borderRadius: 20,
  },
  createButtonText: {
    marginLeft: SPACING.xs,
    color: COLORS.primary,
    fontSize: SIZES.body3,
  },
  challengeCard: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: SPACING.m,
    marginRight: SPACING.m,
    width: 250,
    ...COLORS.shadow?.medium,
  },
  challengeBadge: {
    backgroundColor: COLORS.primary,
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.s,
  },
  challengeTitle: {
    fontSize: SIZES.h3,
    fontWeight: 'bold',
    color: COLORS.text.primary,
    marginBottom: SPACING.xs,
  },
  challengeDesc: {
    fontSize: SIZES.body3,
    color: COLORS.text.secondary,
    marginBottom: SPACING.s,
  },
  challengeStats: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: SPACING.s,
  },
  statText: {
    fontSize: SIZES.body3,
    color: COLORS.text.secondary,
  },
  joinButton: {
    backgroundColor: COLORS.primary,
    padding: SPACING.s,
    borderRadius: 8,
    alignItems: 'center',
  },
  joinButtonText: {
    color: COLORS.white,
    fontSize: SIZES.body3,
    fontWeight: 'bold',
  },
  achievementsSection: {
    marginTop: SPACING.l,
  },
  subsectionTitle: {
    fontSize: SIZES.h3,
    fontWeight: 'bold',
    color: COLORS.text.primary,
    marginBottom: SPACING.m,
  },
  badgeGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  badgeItem: {
    alignItems: 'center',
    backgroundColor: COLORS.white,
    padding: SPACING.m,
    borderRadius: 12,
    flex: 1,
    marginHorizontal: SPACING.xs,
    ...COLORS.shadow?.small,
  },
  badgeTitle: {
    fontSize: SIZES.body3,
    fontWeight: 'bold',
    color: COLORS.text.primary,
    marginTop: SPACING.xs,
  },
  badgeProgress: {
    fontSize: SIZES.body3,
    color: COLORS.text.secondary,
    marginTop: SPACING.xs,
  },
  groupCard: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    marginBottom: SPACING.m,
    overflow: 'hidden',
    ...COLORS.shadow?.medium,
  },
  groupImage: {
    width: '100%',
    height: 120,
  },
  groupInfo: {
    padding: SPACING.m,
  },
  groupName: {
    fontSize: SIZES.h3,
    fontWeight: 'bold',
    color: COLORS.text.primary,
    marginBottom: SPACING.xs,
  },
  groupDesc: {
    fontSize: SIZES.body3,
    color: COLORS.text.secondary,
    marginBottom: SPACING.s,
  },
  groupStats: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  eventCard: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: SPACING.m,
    marginBottom: SPACING.m,
    flexDirection: 'row',
    ...COLORS.shadow?.medium,
  },
  eventDateTime: {
    backgroundColor: COLORS.primary,
    padding: SPACING.s,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.m,
  },
  eventDate: {
    color: COLORS.white,
    fontSize: SIZES.body2,
    fontWeight: 'bold',
  },
  eventInfo: {
    flex: 1,
  },
  eventTitle: {
    fontSize: SIZES.h3,
    fontWeight: 'bold',
    color: COLORS.text.primary,
    marginBottom: SPACING.xs,
  },
  eventDesc: {
    fontSize: SIZES.body3,
    color: COLORS.text.secondary,
    marginBottom: SPACING.s,
  },
  eventStats: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
});

export default CookingSocialHub; 