import { Tabs } from 'expo-router';
import React from 'react';
import { useWindowDimensions } from 'react-native';
import { TabBar } from '@/kit/TabBar';

export default function TabsLayout() {
  const { width } = useWindowDimensions();
  const wide = width >= 1024;

  return (
    <Tabs
      initialRouteName="home"
      tabBar={(props) => <TabBar {...props} />}
      sceneContainerStyle={{
        backgroundColor: 'transparent',
        marginTop: wide ? 64 : 0,
        // The bottom tab bar already reserves its own height.
        marginBottom: 0,
      }}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen name="home" options={{ title: 'Home' }} />
      <Tabs.Screen name="explore" options={{ title: 'Explore' }} />
      <Tabs.Screen name="kitchen" options={{ title: 'Kitchen' }} />
      <Tabs.Screen name="cookbook" options={{ title: 'My Cookbook' }} />
      <Tabs.Screen name="challenges" options={{ title: 'Challenges' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
    </Tabs>
  );
}
