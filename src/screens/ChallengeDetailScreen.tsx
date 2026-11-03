import React from 'react';
import { View, Text, StyleSheet, SafeAreaView, Image, TouchableOpacity } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { COLORS, SIZES, SPACING } from '../utils/theme';
import { mockChallenges } from '../utils/mockData';

const challenge = mockChallenges[0];

const ChallengeDetailScreen = ({ navigation }) => {
  return (
    <SafeAreaView style={styles.container}>
      <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
        <Ionicons name="arrow-back" size={24} color={COLORS.text.primary} />
      </TouchableOpacity>
      <Image source={{ uri: challenge.image }} style={styles.image} />
      <View style={styles.content}>
        <Text style={styles.title}>{challenge.title}</Text>
        <Text style={styles.desc}>{challenge.description}</Text>
        <Text style={styles.detail}>Start: {challenge.startDate.split('T')[0]}</Text>
        <Text style={styles.detail}>End: {challenge.endDate.split('T')[0]}</Text>
        <Text style={styles.detail}>Participants: {challenge.participants}</Text>
        <TouchableOpacity style={styles.joinBtn}><Text style={styles.joinBtnText}>Join Challenge</Text></TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  backButton: { position: 'absolute', top: 40, left: 20, zIndex: 2, backgroundColor: COLORS.white, borderRadius: 20, padding: 6 },
  image: { width: '100%', height: 200 },
  content: { padding: SPACING.l },
  title: { fontSize: SIZES.h2, fontWeight: 'bold', color: COLORS.primary, marginBottom: 8 },
  desc: { fontSize: SIZES.body2, color: COLORS.text.secondary, marginBottom: 16 },
  detail: { fontSize: SIZES.body3, color: COLORS.text.primary, marginBottom: 4 },
  joinBtn: { backgroundColor: COLORS.primary, borderRadius: 12, padding: 16, alignItems: 'center', marginTop: 24 },
  joinBtnText: { color: COLORS.white, fontWeight: 'bold', fontSize: SIZES.body1 },
});
export default ChallengeDetailScreen; 