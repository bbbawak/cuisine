import React from 'react';
import { View, Text, StyleSheet, SafeAreaView, TouchableOpacity } from 'react-native';
import { COLORS, SIZES, SPACING } from '../../utils/theme';

const LiveCookingSession = ({ navigation }: { navigation: any }) => {
  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>Cook Together</Text>
      <Text style={styles.body}>
        Live video with a friend, and followers watching, runs in the phone app.
      </Text>
      <TouchableOpacity style={styles.button} onPress={() => navigation.goBack()}>
        <Text style={styles.buttonText}>Back</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background, padding: SPACING.l, justifyContent: 'center' },
  title: { fontSize: SIZES.h2, fontWeight: 'bold', color: COLORS.primary, marginBottom: 12 },
  body: { fontSize: SIZES.body2, color: COLORS.text.secondary, marginBottom: 24 },
  button: { backgroundColor: COLORS.primary, borderRadius: 12, padding: 14, alignItems: 'center' },
  buttonText: { color: COLORS.white, fontWeight: 'bold' },
});

export default LiveCookingSession;
