import React from 'react';
import { View, Text, StyleSheet, SafeAreaView, FlatList, Image, TouchableOpacity } from 'react-native';
import { COLORS, SIZES, SPACING } from '../utils/theme';
import { mockChallenges } from '../utils/mockData';

const ChallengesScreen = ({ navigation }) => {
  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>Challenges</Text>
      <FlatList
        data={mockChallenges}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Image source={{ uri: item.image }} style={styles.image} />
            <View style={styles.info}>
              <Text style={styles.cardTitle}>{item.title}</Text>
              <Text style={styles.cardDesc}>{item.description}</Text>
              <TouchableOpacity style={styles.button} onPress={() => navigation.navigate('ChallengeDetail', { challengeId: item.id })}>
                <Text style={styles.buttonText}>View Details</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.joinButton}><Text style={styles.joinButtonText}>Join</Text></TouchableOpacity>
            </View>
          </View>
        )}
      />
    </SafeAreaView>
  );
};
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  title: { fontSize: SIZES.h2, fontWeight: 'bold', color: COLORS.primary, margin: SPACING.m },
  list: { padding: SPACING.m },
  card: { backgroundColor: COLORS.white, borderRadius: 12, marginBottom: SPACING.l, overflow: 'hidden', ...COLORS.SHADOWS?.small },
  image: { width: '100%', height: 120 },
  info: { padding: SPACING.m },
  cardTitle: { fontSize: SIZES.body1, fontWeight: 'bold', color: COLORS.text.primary },
  cardDesc: { fontSize: SIZES.body3, color: COLORS.text.secondary, marginVertical: 8 },
  button: { backgroundColor: COLORS.primary, borderRadius: 8, padding: 10, alignItems: 'center', marginBottom: 8 },
  buttonText: { color: COLORS.white, fontWeight: 'bold' },
  joinButton: { borderColor: COLORS.primary, borderWidth: 1, borderRadius: 8, padding: 10, alignItems: 'center' },
  joinButtonText: { color: COLORS.primary, fontWeight: 'bold' },
});
export default ChallengesScreen; 