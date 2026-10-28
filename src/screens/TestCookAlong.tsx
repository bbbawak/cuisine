import React from 'react';
import { View, TouchableOpacity, Text, StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { testRecipe } from '../data/testRecipe';
import { COLORS, SPACING, SIZES } from '../utils/theme';
import { StackNavigationProp } from '@react-navigation/stack';

type RootStackParamList = {
  LiveCookingSession: {
    sessionId: string;
    recipe: typeof testRecipe;
    isHost: boolean;
    userRole: 'host' | 'participant' | 'viewer';
  };
};

type NavigationProp = StackNavigationProp<RootStackParamList, 'LiveCookingSession'>;

export const TestCookAlong = () => {
  const navigation = useNavigation<NavigationProp>();

  const startCookingSession = () => {
    navigation.navigate('LiveCookingSession', {
      sessionId: 'test-session-' + Date.now(),
      recipe: testRecipe,
      isHost: true,
      userRole: 'host'
    });
  };

  const joinCookingSession = () => {
    navigation.navigate('LiveCookingSession', {
      sessionId: 'test-session-' + Date.now(), // In real app, this would be the shared session ID
      recipe: testRecipe,
      isHost: false,
      userRole: 'viewer'
    });
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Test Cook-Along Feature</Text>
      <Text style={styles.recipe}>{testRecipe.title}</Text>
      
      <TouchableOpacity 
        style={[styles.button, styles.hostButton]}
        onPress={startCookingSession}
      >
        <Text style={styles.buttonText}>Start Cooking Session (Host)</Text>
      </TouchableOpacity>

      <TouchableOpacity 
        style={[styles.button, styles.joinButton]}
        onPress={joinCookingSession}
      >
        <Text style={styles.buttonText}>Join as Viewer</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.l,
    backgroundColor: COLORS.background,
  },
  title: {
    fontSize: SIZES.h2,
    fontWeight: 'bold',
    color: COLORS.text.primary,
    marginBottom: SPACING.m,
  },
  recipe: {
    fontSize: SIZES.h3,
    color: COLORS.text.secondary,
    marginBottom: SPACING.xl,
  },
  button: {
    width: '80%',
    padding: SPACING.m,
    borderRadius: 12,
    marginBottom: SPACING.m,
    alignItems: 'center',
  },
  hostButton: {
    backgroundColor: COLORS.primary,
  },
  joinButton: {
    backgroundColor: COLORS.secondary,
  },
  buttonText: {
    color: COLORS.white,
    fontSize: SIZES.body2,
    fontWeight: '600',
  },
}); 