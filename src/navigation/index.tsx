import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';

// Import screens
import HomeScreen from '../screens/HomeScreen';
import ExploreScreen from '../screens/ExploreScreen';
import CreateScreen from '../screens/CreateScreen';
import ChallengesScreen from '../screens/ChallengesScreen';
import ProfileScreen from '../screens/ProfileScreen';
import RecipeDetailScreen from '../screens/RecipeDetailScreen';
import CookingModeScreen from '../screens/CookingModeScreen';
import LiveCookingSession from '../screens/CookingSession/LiveCookingSession';
import UserProfileScreen from '../screens/UserProfileScreen';
import MyPantryScreen from '../screens/MyPantryScreen';
import SavedRecipesScreen from '../screens/SavedRecipesScreen';
import ChallengeDetailScreen from '../screens/ChallengeDetailScreen';
import MysteryBoxScreen from '../screens/MysteryBoxScreen';
import NotificationsScreen from '../screens/NotificationsScreen';
import SpinToCookScreen from '../screens/SpinToCookScreen';
import SmoothieStudioScreen from '../screens/SmoothieStudioScreen';
import MealPlanScreen from '../screens/MealPlanScreen';
import AssistantScreen from '../screens/AssistantScreen';
import AchievementsScreen from '../screens/AchievementsScreen';
import LeaderboardScreen from '../screens/LeaderboardScreen';
import MyCookbookScreen from '../screens/MyCookbookScreen';
import FindByFiltersScreen from '../screens/FindByFiltersScreen';
import FindByIngredientsScreen from '../screens/FindByIngredientsScreen';
import FindByPantryScreen from '../screens/FindByPantryScreen';
import RecipeResultScreen from '../screens/RecipeResultScreen';

import { COLORS } from '../utils/theme';

const Tab = createBottomTabNavigator();
const HomeStack = createNativeStackNavigator();
const ExploreStack = createNativeStackNavigator();
const CreateStack = createNativeStackNavigator();
const ChallengesStack = createNativeStackNavigator();
const ProfileStack = createNativeStackNavigator();
const MyCookbookStack = createNativeStackNavigator();

const HomeStackNavigator = () => {
  return (
    <HomeStack.Navigator screenOptions={{ headerShown: false }}>
      <HomeStack.Screen name="HomeMain" component={HomeScreen} />
      <HomeStack.Screen name="RecipeDetail" component={RecipeDetailScreen} />
      <HomeStack.Screen name="CookingMode" component={CookingModeScreen} />
      <HomeStack.Screen name="LiveCookingSession" component={LiveCookingSession} />
      <HomeStack.Screen name="UserProfile" component={UserProfileScreen} />
      <HomeStack.Screen name="Notifications" component={NotificationsScreen} />
      <HomeStack.Screen name="MysteryBox" component={MysteryBoxScreen} />
      <HomeStack.Screen name="SpinToCook" component={SpinToCookScreen} />
      <HomeStack.Screen name="SmoothieStudio" component={SmoothieStudioScreen} />
      <HomeStack.Screen name="MealPlan" component={MealPlanScreen} />
      <HomeStack.Screen name="Assistant" component={AssistantScreen} />
      <HomeStack.Screen name="FindByFilters" component={FindByFiltersScreen} />
      <HomeStack.Screen name="FindByIngredients" component={FindByIngredientsScreen} />
      <HomeStack.Screen name="FindByPantry" component={FindByPantryScreen} />
      <HomeStack.Screen name="RecipeResult" component={RecipeResultScreen} />
    </HomeStack.Navigator>
  );
};

const ExploreStackNavigator = () => {
  return (
    <ExploreStack.Navigator screenOptions={{ headerShown: false }}>
      <ExploreStack.Screen name="ExploreMain" component={ExploreScreen} />
      <ExploreStack.Screen name="RecipeDetail" component={RecipeDetailScreen} />
      <ExploreStack.Screen name="UserProfile" component={UserProfileScreen} />
    </ExploreStack.Navigator>
  );
};

const CreateStackNavigator = () => {
  return (
    <CreateStack.Navigator screenOptions={{ headerShown: false }}>
      <CreateStack.Screen name="CreateMain" component={CreateScreen} />
    </CreateStack.Navigator>
  );
};

const ChallengesStackNavigator = () => {
  return (
    <ChallengesStack.Navigator screenOptions={{ headerShown: false }}>
      <ChallengesStack.Screen name="ChallengesMain" component={ChallengesScreen} />
      <ChallengesStack.Screen name="ChallengeDetail" component={ChallengeDetailScreen} />
    </ChallengesStack.Navigator>
  );
};

const ProfileStackNavigator = () => {
  return (
    <ProfileStack.Navigator screenOptions={{ headerShown: false }}>
      <ProfileStack.Screen name="ProfileMain" component={ProfileScreen} />
      <ProfileStack.Screen name="MyPantry" component={MyPantryScreen} />
      <ProfileStack.Screen name="SavedRecipes" component={SavedRecipesScreen} />
      <ProfileStack.Screen name="UserProfile" component={UserProfileScreen} />
      <ProfileStack.Screen name="RecipeDetail" component={RecipeDetailScreen} />
      <ProfileStack.Screen name="Achievements" component={AchievementsScreen} />
      <ProfileStack.Screen name="Leaderboard" component={LeaderboardScreen} />
    </ProfileStack.Navigator>
  );
};

const MyCookbookStackNavigator = () => {
  return (
    <MyCookbookStack.Navigator screenOptions={{ headerShown: false }}>
      <MyCookbookStack.Screen name="MyCookbookMain" component={MyCookbookScreen} />
    </MyCookbookStack.Navigator>
  );
};

const AppNavigator = () => {
  return (
    <NavigationContainer>
      <Tab.Navigator
        screenOptions={({ route }) => ({
          headerShown: false,
          tabBarShowLabel: true,
          tabBarActiveTintColor: COLORS.primary,
          tabBarInactiveTintColor: COLORS.gray,
          tabBarStyle: {
            backgroundColor: COLORS.white,
            borderTopWidth: 0,
            elevation: 10,
            shadowColor: COLORS.black,
            shadowOffset: { width: 0, height: -3 },
            shadowOpacity: 0.1,
            shadowRadius: 5,
            paddingBottom: 5,
            height: 60,
          },
          tabBarIcon: ({ focused, color, size }) => {
            let iconName;

            if (route.name === 'Home') {
              return <Ionicons name={focused ? 'home' : 'home-outline'} size={size} color={color} />;
            } else if (route.name === 'Explore') {
              return <Ionicons name={focused ? 'search' : 'search-outline'} size={size} color={color} />;
            } else if (route.name === 'My Cookbook') {
              return <Ionicons name={focused ? 'book' : 'book-outline'} size={size} color={color} />;
            } else if (route.name === 'Challenges') {
              return <MaterialCommunityIcons name={focused ? 'trophy' : 'trophy-outline'} size={size} color={color} />;
            } else if (route.name === 'Profile') {
              return <Ionicons name={focused ? 'person' : 'person-outline'} size={size} color={color} />;
            }
          },
        })}
      >
        <Tab.Screen name="Home" component={HomeStackNavigator} />
        <Tab.Screen name="Explore" component={ExploreStackNavigator} />
        <Tab.Screen 
          name="My Cookbook"
          component={MyCookbookStackNavigator}
          options={{
            tabBarLabel: 'My Cookbook',
          }}
        />
        <Tab.Screen name="Challenges" component={ChallengesStackNavigator} />
        <Tab.Screen name="Profile" component={ProfileStackNavigator} />
      </Tab.Navigator>
    </NavigationContainer>
  );
};

export default AppNavigator;
export { FindByFiltersScreen, FindByIngredientsScreen, FindByPantryScreen }; 