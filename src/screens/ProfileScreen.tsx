import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, SafeAreaView, TouchableOpacity, Image } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { COLORS, SIZES, SPACING } from '../utils/theme';
import { getNotifications } from '../utils/api';

const ProfileScreen = ({ navigation }) => {
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    // In a real app, fetch unread count from backend
    getNotifications().then(data => {
      setUnreadCount((data.notifications || []).length); // mock: all are unread
    });
  }, []);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Profile</Text>
        <TouchableOpacity onPress={() => navigation.navigate('Notifications')} style={{ position: 'relative' }}>
          <Ionicons name="settings-outline" size={28} color={COLORS.primary} />
          {unreadCount > 0 && (
            <View style={styles.badge} />
          )}
        </TouchableOpacity>
      </View>
      <View style={styles.avatarContainer}>
        <Image source={{ uri: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=256&q=80' }} style={styles.avatar} />
        <Text style={styles.name}>Olivia Chen</Text>
        <Text style={styles.bio}>Food photographer and healthy recipe developer. Plant-based eating enthusiast.</Text>
        <View style={styles.statsRow}>
          <View style={styles.stat}><Text style={styles.statNumber}>12.5k</Text><Text style={styles.statLabel}>Followers</Text></View>
          <View style={styles.stat}><Text style={styles.statNumber}>420</Text><Text style={styles.statLabel}>Following</Text></View>
        </View>
      </View>
      <View style={styles.buttonsRow}>
        <TouchableOpacity style={styles.button} onPress={() => navigation.navigate('MyPantry')}><Ionicons name="basket-outline" size={24} color={COLORS.primary} /><Text style={styles.buttonText}>My Pantry</Text></TouchableOpacity>
        <TouchableOpacity style={styles.button} onPress={() => navigation.navigate('SavedRecipes')}><Ionicons name="bookmark-outline" size={24} color={COLORS.primary} /><Text style={styles.buttonText}>Saved</Text></TouchableOpacity>
        <TouchableOpacity style={styles.button} onPress={() => navigation.navigate('Achievements')}><Ionicons name="trophy-outline" size={24} color={COLORS.primary} /><Text style={styles.buttonText}>Achievements</Text></TouchableOpacity>
        <TouchableOpacity style={styles.button} onPress={() => navigation.navigate('Leaderboard')}><Ionicons name="podium-outline" size={24} color={COLORS.primary} /><Text style={styles.buttonText}>Leaderboard</Text></TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: SPACING.m },
  title: { fontSize: SIZES.h2, fontWeight: 'bold', color: COLORS.primary },
  avatarContainer: { alignItems: 'center', marginTop: SPACING.l },
  avatar: { width: 100, height: 100, borderRadius: 50, marginBottom: 12 },
  name: { fontSize: SIZES.h2, fontWeight: 'bold', color: COLORS.text.primary },
  bio: { fontSize: SIZES.body3, color: COLORS.text.secondary, textAlign: 'center', marginVertical: 8, paddingHorizontal: 24 },
  statsRow: { flexDirection: 'row', justifyContent: 'center', marginVertical: 12 },
  stat: { alignItems: 'center', marginHorizontal: 24 },
  statNumber: { fontSize: SIZES.body1, fontWeight: 'bold', color: COLORS.primary },
  statLabel: { fontSize: SIZES.body3, color: COLORS.text.secondary },
  buttonsRow: { flexDirection: 'row', justifyContent: 'space-around', marginTop: SPACING.l },
  button: { alignItems: 'center' },
  buttonText: { fontSize: SIZES.body3, color: COLORS.primary, marginTop: 4 },
  badge: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.error,
    zIndex: 2,
  },
});

export default ProfileScreen; 