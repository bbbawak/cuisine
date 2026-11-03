import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Image, TextInput } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { COLORS, SIZES, SPACING } from '../../utils/theme';

interface CookingGroup {
  id: string;
  name: string;
  description: string;
  members: number;
  location: string;
  image: string;
  tags: string[];
  upcomingEvents: number;
}

const mockGroups: CookingGroup[] = [
  {
    id: '1',
    name: 'Local Ingredient Hunters',
    description: 'Find and share local, seasonal ingredients in your area',
    members: 128,
    location: 'San Francisco Bay Area',
    image: 'https://example.com/local-ingredients.jpg',
    tags: ['local', 'seasonal', 'sustainable'],
    upcomingEvents: 2
  },
  {
    id: '2',
    name: 'Pasta Perfectionists',
    description: 'Master the art of handmade pasta from scratch',
    members: 85,
    location: 'Global',
    image: 'https://example.com/pasta.jpg',
    tags: ['italian', 'pasta', 'techniques'],
    upcomingEvents: 1
  }
];

const CookingGroups = () => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'discover' | 'myGroups'>('discover');

  const renderGroupCard = (group: CookingGroup) => (
    <TouchableOpacity key={group.id} style={styles.groupCard}>
      <Image 
        source={{ uri: group.image }}
        style={styles.groupImage}
      />
      <View style={styles.groupContent}>
        <View style={styles.groupHeader}>
          <Text style={styles.groupName}>{group.name}</Text>
          <TouchableOpacity style={styles.joinButton}>
            <Text style={styles.joinButtonText}>Join</Text>
          </TouchableOpacity>
        </View>
        
        <Text style={styles.groupDescription}>{group.description}</Text>
        
        <View style={styles.groupStats}>
          <View style={styles.statItem}>
            <Ionicons name="people" size={16} color={COLORS.text.secondary} />
            <Text style={styles.statText}>{group.members} members</Text>
          </View>
          <View style={styles.statItem}>
            <Ionicons name="location" size={16} color={COLORS.text.secondary} />
            <Text style={styles.statText}>{group.location}</Text>
          </View>
        </View>

        <ScrollView 
          horizontal 
          showsHorizontalScrollIndicator={false}
          style={styles.tagsContainer}
        >
          {group.tags.map((tag, index) => (
            <View key={index} style={styles.tag}>
              <Text style={styles.tagText}>#{tag}</Text>
            </View>
          ))}
        </ScrollView>

        {group.upcomingEvents > 0 && (
          <View style={styles.eventsContainer}>
            <Ionicons name="calendar" size={16} color={COLORS.primary} />
            <Text style={styles.eventsText}>
              {group.upcomingEvents} upcoming {group.upcomingEvents === 1 ? 'event' : 'events'}
            </Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Cooking Groups</Text>
        <TouchableOpacity style={styles.createButton}>
          <Ionicons name="add-circle-outline" size={24} color={COLORS.primary} />
          <Text style={styles.createButtonText}>Create Group</Text>
        </TouchableOpacity>
      </View>

      {/* Search Bar */}
      <View style={styles.searchContainer}>
        <Ionicons name="search" size={20} color={COLORS.text.secondary} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search groups..."
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
      </View>

      {/* Tabs */}
      <View style={styles.tabs}>
        <TouchableOpacity 
          style={[styles.tab, activeTab === 'discover' && styles.activeTab]}
          onPress={() => setActiveTab('discover')}
        >
          <Text style={[styles.tabText, activeTab === 'discover' && styles.activeTabText]}>
            Discover
          </Text>
        </TouchableOpacity>
        <TouchableOpacity 
          style={[styles.tab, activeTab === 'myGroups' && styles.activeTab]}
          onPress={() => setActiveTab('myGroups')}
        >
          <Text style={[styles.tabText, activeTab === 'myGroups' && styles.activeTabText]}>
            My Groups
          </Text>
        </TouchableOpacity>
      </View>

      {/* Groups List */}
      <ScrollView style={styles.content}>
        {mockGroups.map(renderGroupCard)}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: SPACING.m,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.lightGray,
  },
  title: {
    fontSize: SIZES.h1,
    fontWeight: 'bold',
    color: COLORS.text.primary,
  },
  createButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    padding: SPACING.s,
    borderRadius: 20,
  },
  createButtonText: {
    marginLeft: SPACING.xs,
    color: COLORS.primary,
    fontSize: SIZES.body3,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    margin: SPACING.m,
    padding: SPACING.m,
    borderRadius: 12,
    ...COLORS.shadow?.small,
  },
  searchInput: {
    flex: 1,
    marginLeft: SPACING.s,
    fontSize: SIZES.body3,
    color: COLORS.text.primary,
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: COLORS.white,
    marginHorizontal: SPACING.m,
    marginBottom: SPACING.m,
    borderRadius: 12,
    padding: SPACING.xs,
    ...COLORS.shadow?.small,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    padding: SPACING.s,
    borderRadius: 8,
  },
  activeTab: {
    backgroundColor: COLORS.primary,
  },
  tabText: {
    fontSize: SIZES.body3,
    color: COLORS.text.primary,
  },
  activeTabText: {
    color: COLORS.white,
    fontWeight: 'bold',
  },
  content: {
    flex: 1,
    paddingHorizontal: SPACING.m,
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
    height: 150,
  },
  groupContent: {
    padding: SPACING.m,
  },
  groupHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.s,
  },
  groupName: {
    fontSize: SIZES.h3,
    fontWeight: 'bold',
    color: COLORS.text.primary,
    flex: 1,
  },
  joinButton: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: SPACING.m,
    paddingVertical: SPACING.xs,
    borderRadius: 20,
  },
  joinButtonText: {
    color: COLORS.white,
    fontSize: SIZES.body3,
    fontWeight: 'bold',
  },
  groupDescription: {
    fontSize: SIZES.body3,
    color: COLORS.text.secondary,
    marginBottom: SPACING.m,
  },
  groupStats: {
    flexDirection: 'row',
    marginBottom: SPACING.m,
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: SPACING.m,
  },
  statText: {
    marginLeft: SPACING.xs,
    fontSize: SIZES.body3,
    color: COLORS.text.secondary,
  },
  tagsContainer: {
    flexDirection: 'row',
    marginBottom: SPACING.s,
  },
  tag: {
    backgroundColor: COLORS.lightGray,
    paddingHorizontal: SPACING.s,
    paddingVertical: SPACING.xs,
    borderRadius: 12,
    marginRight: SPACING.xs,
  },
  tagText: {
    fontSize: SIZES.body3,
    color: COLORS.text.secondary,
  },
  eventsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    padding: SPACING.s,
    borderRadius: 8,
  },
  eventsText: {
    marginLeft: SPACING.xs,
    fontSize: SIZES.body3,
    color: COLORS.primary,
    fontWeight: 'bold',
  },
});

export default CookingGroups; 