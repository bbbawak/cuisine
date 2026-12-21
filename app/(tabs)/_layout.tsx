import { Tabs } from 'expo-router';
import { useWindowDimensions } from '@/kit/appWindow';
import React from 'react';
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
        marginTop: 0,
        // Room for the wide-screen sidebar, so it never covers a page.
        marginLeft: wide ? 248 : 0,
        // The bottom tab bar already reserves its own height.
        marginBottom: 0,
      }}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen name="home" options={{ title: 'Home' }} />
      <Tabs.Screen name="explore" options={{ title: 'Explore' }} />
      <Tabs.Screen name="menu" options={{ title: 'More' }} />
      <Tabs.Screen name="kitchen" options={{ title: 'Kitchen' }} />
      <Tabs.Screen name="cookbook" options={{ title: 'My Cookbook' }} />
      <Tabs.Screen name="challenges" options={{ title: 'Challenges' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
    </Tabs>
  );
}
