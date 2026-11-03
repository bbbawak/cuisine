import React from 'react';
import { View, Text } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { COLORS } from './src/utils/theme';
import AppNavigator from './src/navigation';
import FlashMessage from 'react-native-flash-message';
import 'react-native-url-polyfill/auto';

export default function App() {
  try {
    return (
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider>
          <StatusBar style="dark" backgroundColor={COLORS.background} />
          <AppNavigator />
          <FlashMessage position="top" />
        </SafeAreaProvider>
      </GestureHandlerRootView>
    );
  } catch (error) {
    console.error("App render failed:", error);
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <Text>Something went wrong. Please restart the app.</Text>
      </View>
    );
  }
}
