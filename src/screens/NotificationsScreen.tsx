import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, SafeAreaView, FlatList, TouchableOpacity, ActivityIndicator } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { COLORS, SIZES, SPACING } from '../utils/theme';
import { getNotifications } from '../utils/api';

const NotificationsScreen = () => {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    getNotifications()
      .then(data => setNotifications(data.notifications || []))
      .catch(() => setError('Failed to load notifications'))
      .finally(() => setLoading(false));
  }, []);

  const markAllRead = () => setNotifications([]);

  if (loading) return <ActivityIndicator style={{ marginTop: 40 }} />;
  if (error) return <Text style={{ color: 'red', marginTop: 40 }}>{error}</Text>;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Notifications</Text>
        <TouchableOpacity onPress={markAllRead}><Text style={styles.markRead}>Mark all as read</Text></TouchableOpacity>
      </View>
      <FlatList
        data={notifications}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Ionicons name={item.icon || 'notifications-outline'} size={28} color={COLORS.primary} style={styles.icon} />
            <View style={styles.info}>
              <Text style={styles.cardTitle}>{item.title}</Text>
              <Text style={styles.cardDesc}>{item.desc}</Text>
            </View>
          </View>
        )}
        ListEmptyComponent={<Text style={styles.empty}>No notifications 🎉</Text>}
      />
    </SafeAreaView>
  );
};
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: SPACING.m },
  title: { fontSize: SIZES.h2, fontWeight: 'bold', color: COLORS.primary },
  markRead: { color: COLORS.primary, fontWeight: 'bold' },
  list: { padding: SPACING.m },
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.white, borderRadius: 12, marginBottom: SPACING.m, padding: SPACING.m, ...COLORS.SHADOWS?.small },
  icon: { marginRight: 16 },
  info: { flex: 1 },
  cardTitle: { fontSize: SIZES.body1, fontWeight: 'bold', color: COLORS.text.primary },
  cardDesc: { fontSize: SIZES.body3, color: COLORS.text.secondary },
  empty: { textAlign: 'center', color: COLORS.text.secondary, marginTop: 40, fontSize: SIZES.body2 },
});
export default NotificationsScreen; 