import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  Image,
  ImageBackground,
  TextInput,
  FlatList,
  Dimensions,
  StatusBar,
  ActivityIndicator,
  useColorScheme,
  Animated,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons, MaterialCommunityIcons, FontAwesome5 } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { COLORS, SIZES, SHADOWS, SPACING, DARK_COLORS } from '../utils/theme';
import { mockRecipes, mockChallenges } from '../utils/mockData';
import RecipeCard from '../components/Recipe/RecipeCard';
import { useNavigation } from '@react-navigation/native';
import { streamRecipes, BASE_URL, socketManager } from '../utils/api';
import { RecipeCardSkeleton } from '../components/Recipe/RecipeCard';
import { saveRecentSearch, getRecentSearches, fetchWithOfflineSupport, CACHE_KEYS } from '../utils/offline';
import { addNetworkListener } from '../utils/network';
import type { Socket } from 'socket.io-client';

const { width } = Dimensions.get('window');

type Props = NativeStackScreenProps<any>;

const cuisineCategories = [
  'All',
  'Italian',
  'Asian',
  'Mexican',
  'American',
  'Mediterranean',
  'Indian',
  'French',
];

const mealTypes = [
  { id: 'trending', name: 'Trending' },
  { id: 'quick', name: 'Quick' },
  { id: 'vegan', name: 'Vegan' },
];

const PAGE_SIZE = 8;

const HomeScreen: React.FC<Props> = ({ navigation }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [searchPage, setSearchPage] = useState(0);
  const [searchTotal, setSearchTotal] = useState(0);
  const [searching, setSearching] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [activeMealType, setActiveMealType] = useState('trending');
  const [autocompleteGroups, setAutocompleteGroups] = useState<any[]>([]);
  const [showAutocomplete, setShowAutocomplete] = useState(false);
  const debounceTimeout = useRef<any>(null);
  const searchAbortController = useRef(null);
  const systemColorScheme = useColorScheme();
  const [darkMode, setDarkMode] = useState(systemColorScheme === 'dark');
  const themeColors = darkMode ? DARK_COLORS : COLORS;
  const [autocompleteAnim] = useState(new Animated.Value(0));
  const [done, setDone] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [autocompleteLoading, setAutocompleteLoading] = useState(false);
  const [autocompleteError, setAutocompleteError] = useState<string | null>(null);
  const [selectedSuggestionIndex, setSelectedSuggestionIndex] = useState(-1);
  const [blurTimeout, setBlurTimeout] = useState<NodeJS.Timeout | null>(null);
  const textInputRef = useRef<TextInput>(null);
  const searchCancelRef = useRef<(() => void) | null>(null);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [isOffline, setIsOffline] = useState(false);
  const [currentSocket, setCurrentSocket] = useState<Socket | null>(socketManager.getSocket());

  const groupIcons: Record<string, any> = {
    'Popular Recipes': <Ionicons name="star" size={18} color={themeColors.primary} style={{ marginRight: 6 }} />,
    'By Cuisine': <Ionicons name="globe-outline" size={18} color={themeColors.secondary} style={{ marginRight: 6 }} />,
    'By Diet': <Ionicons name="leaf-outline" size={18} color={themeColors.tertiary} style={{ marginRight: 6 }} />,
    'Other Suggestions': <Ionicons name="bulb-outline" size={18} color={themeColors.gray} style={{ marginRight: 6 }} />,
  };

  const handleRecipePress = (recipe: any) => {
    navigation.navigate('RecipeDetail', { recipe });
  };

  const handleUserProfile = (userId: string) => {
    navigation.navigate('UserProfile', { userId });
  };

  const handleMysteryBox = () => {
    navigation.navigate('MysteryBox');
  };

  const handleNotifications = () => {
    navigation.navigate('Notifications');
  };

  // Flatten suggestions for keyboard navigation
  const flattenedSuggestions = useMemo(() => {
    if (!autocompleteGroups.length) return [];
    return autocompleteGroups.reduce((acc, group) => {
      if (group.suggestions && group.suggestions.length) {
        return [...acc, ...group.suggestions];
      }
      return acc;
    }, [] as any[]);
  }, [autocompleteGroups]);

  // Handle keyboard navigation for autocomplete
  const handleKeyPress = useCallback((e: any) => {
    if (!showAutocomplete || !flattenedSuggestions.length) return;
    
    const { key } = e.nativeEvent;
    
    if (key === 'ArrowDown') {
      setSelectedSuggestionIndex(prev => 
        prev < flattenedSuggestions.length - 1 ? prev + 1 : 0
      );
    } else if (key === 'ArrowUp') {
      setSelectedSuggestionIndex(prev => 
        prev > 0 ? prev - 1 : flattenedSuggestions.length - 1
      );
    } else if (key === 'Enter' && selectedSuggestionIndex >= 0) {
      handleSuggestionTap(flattenedSuggestions[selectedSuggestionIndex]);
    }
  }, [showAutocomplete, flattenedSuggestions, selectedSuggestionIndex]);

  const handleAutocomplete = (text: string) => {
    setSearchQuery(text);
    setSelectedSuggestionIndex(-1);
    
    if (text.trim().length < 2) {
      setShowAutocomplete(false);
      setAutocompleteGroups([]);
      setAutocompleteLoading(false);
      setAutocompleteError(null);
      if (debounceTimeout.current) clearTimeout(debounceTimeout.current as any);
      return;
    }
    
    setAutocompleteLoading(true);
    setAutocompleteError(null);
    
    if (debounceTimeout.current) clearTimeout(debounceTimeout.current as any);
    
    debounceTimeout.current = setTimeout(async () => {
      try {
        // Use offline support for autocomplete
        const data = await fetchWithOfflineSupport(
          `${CACHE_KEYS.SUGGESTIONS}:${text}`,
          async () => {
            const res = await fetch(`${BASE_URL}/recipes/autocomplete?query=${encodeURIComponent(text)}`);
            
            if (!res.ok) {
              throw new Error(`Server returned ${res.status}`);
            }
            
            return res.json();
          },
          60 * 60 * 1000 // 1 hour cache
        );
        
        if (!data) {
          throw new Error('No data available');
        }
        
        const groups = Array.isArray(data.groups) ? data.groups : [];
        
        setAutocompleteGroups(groups);
        setShowAutocomplete(groups.some((g: any) => g.suggestions.length > 0));
        
        if (groups.some((g: any) => g.suggestions.length > 0)) {
          autocompleteAnim.setValue(0);
          Animated.timing(autocompleteAnim, {
            toValue: 1,
            duration: 200,
            useNativeDriver: true,
          }).start();
        }
      } catch (e) {
        console.error('Autocomplete error:', e);
        setAutocompleteError('Failed to load suggestions');
        setAutocompleteGroups([]);
        setShowAutocomplete(false);
      } finally {
        setAutocompleteLoading(false);
      }
    }, 300) as any;
  };

  const handleInputFocus = () => {
    if (blurTimeout) {
      clearTimeout(blurTimeout);
      setBlurTimeout(null);
    }
    
    if (searchQuery.trim().length >= 2 && autocompleteGroups.some(g => g.suggestions.length > 0)) {
      setShowAutocomplete(true);
    }
  };

  const handleInputBlur = () => {
    const timeout = setTimeout(() => {
      setShowAutocomplete(false);
    }, 300); // Increased from 200ms to give users more time to click
    
    setBlurTimeout(timeout);
  };

  const isSuggestionSelected = useCallback((groupIndex: number, suggestionIndex: number) => {
    if (selectedSuggestionIndex === -1) return false;
    
    let currentIndex = 0;
    for (let i = 0; i < autocompleteGroups.length; i++) {
      if (i === groupIndex) {
        return selectedSuggestionIndex === currentIndex + suggestionIndex;
      }
      currentIndex += autocompleteGroups[i].suggestions.length;
    }
    return false;
  }, [selectedSuggestionIndex, autocompleteGroups]);

  useEffect(() => {
    const handleSocketConnect = () => {
      console.log('HomeScreen: SocketManager reported connect');
      setCurrentSocket(socketManager.getSocket());
    };

    const handleSocketDisconnect = (reason?: Socket.DisconnectReason) => {
      console.log('HomeScreen: SocketManager reported disconnect', reason);
      setCurrentSocket(null);
      
      // Try to reconnect if disconnected for network reasons
      if (reason === 'transport close' || reason === 'ping timeout') {
        console.log('HomeScreen: Transport closed, attempting to reconnect...');
        socketManager.reconnect(); // Use the correct method from the manager
      }
    };

    // Subscribe to SocketManager events
    const unsubscribeConnect = socketManager.onConnect(handleSocketConnect);
    const unsubscribeDisconnect = socketManager.onDisconnect(handleSocketDisconnect);

    // Initial state
    setCurrentSocket(socketManager.getSocket());

    return () => {
      // Unsubscribe when component unmounts
      unsubscribeConnect();
      unsubscribeDisconnect();
    };
  }, []); // Empty dependency array: runs once on mount, cleans up on unmount

  useEffect(() => {
    if (currentSocket) {
      const handleStatus = (data: { message: string }) => {
        setStatusMessage(data.message);
      };
      
      console.log('HomeScreen: Attaching status listener to socket', currentSocket.id);
      currentSocket.on('status', handleStatus);

      return () => {
        console.log('HomeScreen: Removing status listener from socket', currentSocket.id);
        currentSocket.off('status', handleStatus);
        if (searchCancelRef.current) {
          searchCancelRef.current();
          searchCancelRef.current = null;
        }
      };
    } else {
      console.log('HomeScreen: Socket not available for status listener');
       // Optionally clear status message if socket is lost
      setStatusMessage('');
    }
  }, [currentSocket]); // Re-run if currentSocket changes

  const handleSuggestionTap = (suggestion: any) => {
    const label = typeof suggestion === 'string' ? suggestion : suggestion.label;
    setSearchQuery(label);
    setShowAutocomplete(false);
    setAutocompleteGroups([]);
    setSearchResults([]);
    setSearchLoading(true);
    setSearchError('');
    setDone(false);
    setStatusMessage('Finding recipes...');
    
    // Cancel any ongoing search
    if (searchCancelRef.current) {
      searchCancelRef.current();
    }
    
    searchCancelRef.current = streamRecipes(
      label,
      (recipe: any) => {
        setSearchResults(prev => {
          if (prev.some(r => r.title === recipe.title)) return prev;
          return [...prev, recipe];
        });
      },
      () => {
        setSearchLoading(false);
        setDone(true);
        setStatusMessage('');
        searchCancelRef.current = null;
        
        // Check if we got any results
        setTimeout(() => {
          if (searchResults.length === 0) {
            setStatusMessage('No recipes found. Try a different search.');
          }
        }, 100);
      },
      (error: string) => {
        setSearchError(error || 'Error searching for recipes. Please try again.');
        setSearchLoading(false);
        searchCancelRef.current = null;
      }
    );
  };

  const handleSearch = useCallback(async (query: string, page: number = 0) => {
    // ... existing search logic ...
    // Ensure streamRecipes uses the socketManager or gets a fresh socket
    if (searchCancelRef.current) {
      searchCancelRef.current();
    }
    setDone(false);
    setStatusMessage('');
    // Pass socketManager or a way to get socket to streamRecipes if it needs it directly
    // For now, assuming streamRecipes internally uses socketManager.getSocket()
    searchCancelRef.current = streamRecipes(
      query,
      (recipe) => {
        setSearchResults(prev => (page === 0 ? [recipe] : [...prev, recipe]));
      },
      () => {
        setSearchLoading(false);
        setSearching(false);
        setDone(true);
        // console.log('Search done');
      },
      (err) => {
        setSearchError(err);
        setSearchLoading(false);
        setSearching(false);
        // console.error('Search error:', err);
      }
    );
  }, [themeColors]); // Added themeColors to dependencies

  // Remove the debounced navigation in the useEffect for searchQuery
  React.useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      setSearchTotal(0);
      setSearchError('');
      setSearching(false);
      return;
    }
    if (searchQuery.trim().length < 3) {
      setSearchResults([]);
      setSearchTotal(0);
      setSearchError('');
      setSearching(false);
      return;
    }
    // Only fetch autocomplete suggestions, do not navigate automatically
    // (Navigation now only happens on suggestion tap or search submit)
    return () => {
      if (debounceTimeout.current) {
        clearTimeout(debounceTimeout.current as any);
      }
    };
  }, [searchQuery]);

  // Handle page change
  React.useEffect(() => {
    if (searching || !searchQuery.trim()) return;
    handleSearch(searchQuery);
  }, [searchPage]);

  const handleMealPlan = () => {
    navigation.navigate('MealPlan');
  };

  const handleAssistant = () => {
    navigation.navigate('Assistant');
  };

  const renderGreeting = () => {
    const hours = new Date().getHours();
    let greeting = 'Good morning!';
    
    if (hours >= 12 && hours < 17) {
      greeting = 'Good afternoon!';
    } else if (hours >= 17) {
      greeting = 'Good evening!';
    }
    
    return greeting;
  };

  const renderHeader = () => (
    <View style={styles.header}>
      <View>
        <Text style={[styles.greeting, { color: themeColors.text.primary }]}>{renderGreeting()}</Text>
        <Text style={[styles.tagline, { color: themeColors.text.secondary }]}>What are we cooking today?</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <TouchableOpacity onPress={() => setDarkMode(dm => !dm)} style={{ marginRight: 8 }}>
          <Ionicons name={darkMode ? 'sunny' : 'moon'} size={28} color={themeColors.primary} />
        </TouchableOpacity>
        <Image 
          source={{ uri: 'https://img.icons8.com/ios-filled/100/chef-hat.png' }}
          style={styles.chefAvatar}
        />
      </View>
    </View>
  );

  const renderSearchBar = () => (
    <View style={{ position: 'relative' }}>
      <View style={styles.searchContainer}>
        <Ionicons name="search" size={20} color={themeColors.gray} style={styles.searchIcon} />
        <TextInput
          ref={textInputRef}
          style={styles.searchInput}
          placeholder="Search recipes, cuisines, diets..."
          value={searchQuery}
          onChangeText={handleAutocomplete}
          onFocus={handleInputFocus}
          onBlur={handleInputBlur}
          returnKeyType="search"
          placeholderTextColor={themeColors.gray}
          onSubmitEditing={() => handleSearch(searchQuery)}
          onKeyPress={handleKeyPress}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity 
            onPress={() => {
              setSearchQuery('');
              setShowAutocomplete(false);
              setAutocompleteGroups([]);
              textInputRef.current?.focus();
            }} 
            style={styles.clearSearchButton}
          >
            <Ionicons name="close-circle" size={18} color={themeColors.gray} />
          </TouchableOpacity>
        )}
        {autocompleteLoading && (
          <ActivityIndicator size="small" color={themeColors.primary} style={styles.searchLoading} />
        )}
      </View>
      
      {showAutocomplete && autocompleteGroups.length > 0 && (
        <Animated.View
          style={{
            ...styles.autocompleteDropdown,
            opacity: autocompleteAnim,
            transform: [{ translateY: autocompleteAnim.interpolate({ inputRange: [0, 1], outputRange: [-10, 0] }) }],
            backgroundColor: darkMode ? DARK_COLORS.background : '#fff',
          }}
        >
          <ScrollView keyboardShouldPersistTaps="handled">
            {recentSearches.length > 0 && searchQuery.length < 2 && (
              <View>
                <View style={styles.autocompleteGroupHeaderRow}>
                  <Ionicons name="time-outline" size={18} color={themeColors.primary} style={{ marginRight: 6 }} />
                  <Text style={styles.autocompleteGroupHeader}>Recent Searches</Text>
                </View>
                {recentSearches.map((search, idx) => (
                  <TouchableOpacity
                    key={`recent-${idx}`}
                    style={styles.autocompleteItem}
                    onPress={() => handleSuggestionTap(search)}
                  >
                    <Text style={styles.autocompleteText}>{search}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
            
            {autocompleteGroups.map((group: any, gIdx: number) => (
              group.suggestions && group.suggestions.length > 0 && (
                <View key={group.title + gIdx}>
                  <View style={styles.autocompleteGroupHeaderRow}>
                    {groupIcons[group.title] || null}
                    <Text style={styles.autocompleteGroupHeader}>{group.title}</Text>
                  </View>
                  {group.suggestions.map((suggestion: any, idx: number) => {
                    const isSelected = isSuggestionSelected(gIdx, idx);
                    return (
                      <Animated.View
                        key={group.title + '-' + idx}
                        style={{
                          opacity: autocompleteAnim,
                          transform: [{ translateY: autocompleteAnim.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
                        }}
                      >
                        <TouchableOpacity
                          style={[
                            styles.autocompleteItem,
                            isSelected && styles.autocompleteItemSelected
                          ]}
                          onPress={() => handleSuggestionTap(suggestion)}
                          activeOpacity={0.7}
                        >
                          <Text 
                            style={[
                              styles.autocompleteText,
                              isSelected && styles.autocompleteTextSelected
                            ]}
                          >
                            {typeof suggestion === 'string' ? suggestion : suggestion.label}
                          </Text>
                        </TouchableOpacity>
                      </Animated.View>
                    );
                  })}
                </View>
              )
            ))}
            {autocompleteError && (
              <View style={styles.autocompleteError}>
                <Text style={styles.autocompleteErrorText}>{autocompleteError}</Text>
              </View>
            )}
          </ScrollView>
        </Animated.View>
      )}
      
      {isOffline && (
        <View style={styles.offlineBanner}>
          <Ionicons name="cloud-offline-outline" size={16} color={COLORS.white} />
          <Text style={styles.offlineText}>You're offline. Some features may be limited.</Text>
        </View>
      )}
    </View>
  );

  const renderMealTypeFilter = () => (
    <View style={styles.mealTypesContainer}>
      {mealTypes.map((type) => (
        <TouchableOpacity
          key={type.id}
          style={[
            styles.mealTypeBtn,
            activeMealType === type.id && styles.activeMealTypeBtn
          ]}
          onPress={() => setActiveMealType(type.id)}
        >
          <Text
            style={[
              styles.mealTypeText,
              activeMealType === type.id && styles.activeMealTypeText
            ]}
          >
            {type.name}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  const renderCookingTips = () => (
    <TouchableOpacity 
      style={styles.cookingTipsCard}
      onPress={() => console.log('Cooking tips pressed')}
    >
      <View style={styles.cookingTipsContent}>
        <View style={styles.cookingTipsIcon}>
          <Ionicons name="flame" size={24} color={themeColors.primary} />
        </View>
        <View style={styles.cookingTipsTextContainer}>
          <Text style={styles.cookingTipsTitle}>Cooking Tips</Text>
          <Text style={styles.cookingTipsSubtitle}>Learn helpful kitchen techniques</Text>
        </View>
      </View>
      <Ionicons name="chevron-forward" size={24} color={themeColors.gray} />
    </TouchableOpacity>
  );

  const renderFeaturedRecipes = () => (
    <View style={styles.featuredRecipesContainer}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Trending Recipes</Text>
        <TouchableOpacity onPress={() => navigation.navigate('Explore')}>
          <Text style={styles.seeAllText}>See All</Text>
        </TouchableOpacity>
      </View>
      
      <FlatList
        data={mockRecipes}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyExtractor={item => item.id}
        renderItem={({ item }) => (
          <RecipeCard
            recipe={item}
            variant="default"
            onPress={() => handleRecipePress(item)}
            onLike={() => console.log('Like recipe:', item.id)}
            onSave={() => console.log('Save recipe:', item.id)}
          />
        )}
        contentContainerStyle={styles.recipeList}
      />
    </View>
  );

  const renderChallenges = () => (
    <View style={styles.challengesContainer}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Interactive Challenges</Text>
        <TouchableOpacity onPress={() => navigation.navigate('Challenges')}>
          <Text style={styles.seeAllText}>See All</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.challengeCards}>
        <TouchableOpacity 
          style={[styles.challengeCard, styles.spinWheelCard]}
          onPress={() => navigation.navigate('SpinToCook')}
        >
          <View style={styles.wheelIcon}>
            <Image 
              source={{ uri: 'https://img.icons8.com/ios-filled/100/wheel.png' }}
              style={styles.wheelImage} 
              resizeMode="contain"
            />
          </View>
          <Text style={styles.challengeTitle}>Spin to Cook</Text>
        </TouchableOpacity>

        <TouchableOpacity 
          style={[styles.challengeCard, styles.smoothieCard]}
          onPress={() => navigation.navigate('SmoothieStudio')}
        >
          <MaterialCommunityIcons name="blender" size={32} color={themeColors.white} />
          <Text style={styles.challengeTitle}>Smoothie Studio</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderMysteryBox = () => (
    <TouchableOpacity 
      style={styles.mysteryBoxContainer}
      onPress={handleMysteryBox}
    >
      <LinearGradient
        colors={[themeColors.primary, '#00BFFF']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.mysteryBoxGradient}
      >
        <MaterialCommunityIcons name="cube-outline" size={28} color={themeColors.white} />
        <View style={styles.mysteryBoxContent}>
          <Text style={styles.mysteryBoxTitle}>Mystery Box Creator</Text>
          <Text style={styles.mysteryBoxSubtitle}>Get a recipe idea from ingredients you already have</Text>
        </View>
        <Ionicons name="chevron-forward" size={24} color={themeColors.white} />
      </LinearGradient>
    </TouchableOpacity>
  );

  const renderMealPlan = () => (
    <TouchableOpacity 
      style={styles.mysteryBoxContainer}
      onPress={handleMealPlan}
    >
      <LinearGradient
        colors={[themeColors.secondary, '#FFD700']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.mysteryBoxGradient}
      >
        <MaterialCommunityIcons name="calendar-month-outline" size={28} color={themeColors.white} />
        <View style={styles.mysteryBoxContent}>
          <Text style={styles.mysteryBoxTitle}>AI Meal Planner</Text>
          <Text style={styles.mysteryBoxSubtitle}>Generate a meal plan for your goals</Text>
        </View>
        <Ionicons name="chevron-forward" size={24} color={themeColors.white} />
      </LinearGradient>
    </TouchableOpacity>
  );

  const renderAssistant = () => (
    <TouchableOpacity 
      style={styles.mysteryBoxContainer}
      onPress={handleAssistant}
    >
      <LinearGradient
        colors={[themeColors.tertiary, '#8A2BE2']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.mysteryBoxGradient}
      >
        <MaterialCommunityIcons name="robot-outline" size={28} color={themeColors.white} />
        <View style={styles.mysteryBoxContent}>
          <Text style={styles.mysteryBoxTitle}>AI Cooking Assistant</Text>
          <Text style={styles.mysteryBoxSubtitle}>Chat with your personal AI chef</Text>
        </View>
        <Ionicons name="chevron-forward" size={24} color={themeColors.white} />
      </LinearGradient>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: themeColors.background }]}>
      <LinearGradient
        colors={darkMode ? ['#23242A', '#181A20'] : ['#F8F9FB', '#FFEFEB']}
        style={StyleSheet.absoluteFill}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      />
      <StatusBar barStyle={darkMode ? 'light-content' : 'dark-content'} backgroundColor={themeColors.background} />
      <FlatList
        data={searchResults.length > 0 ? searchResults : []}
        renderItem={searchResults.length > 0 ? ({ item, index }) => (
          <TouchableOpacity 
            style={[
              styles.card, 
              index % 2 === 0 ? { marginRight: 8 } : { marginLeft: 8 }
            ]} 
            onPress={() => handleRecipePress(item)}
            activeOpacity={0.75}
          >
            <View style={styles.cardImageContainer}>
              <Image 
                source={{ 
                  uri: item.image || 'https://picsum.photos/600/400',
                  cache: 'force-cache'
                }} 
                style={styles.cardImage}
                defaultSource={{ uri: 'https://picsum.photos/600/400' }}
              />
            </View>
            <View style={styles.cardContent}>
              <Text style={styles.cardTitle} numberOfLines={2}>{item.title}</Text>
              <Text style={styles.cardMeta} numberOfLines={1}>
                {item.prep_time || item.prepTime || '15 min'} • {item.cook_time || item.cookTime || '30 min'}
              </Text>
              <View style={styles.cardActions}>
                <View style={styles.cardDifficulty}>
                  <Text style={styles.cardDifficultyText}>{item.difficulty || 'Easy'}</Text>
                </View>
                <TouchableOpacity 
                  style={styles.cardActionButton}
                  onPress={() => console.log('Save recipe:', item.id)}
                >
                  <Ionicons name="bookmark-outline" size={16} color={themeColors.primary} />
                </TouchableOpacity>
              </View>
            </View>
          </TouchableOpacity>
        ) : undefined}
        keyExtractor={(item, index) => (item.id || item.title) + index}
        numColumns={2}
        contentContainerStyle={styles.cardList}
        initialNumToRender={4}
        maxToRenderPerBatch={6}
        windowSize={3}
        removeClippedSubviews={true}
        ListHeaderComponent={
          <>
            {renderHeader()}
            {renderSearchBar()}
            {searchResults.length === 0 && (
              <>
                {renderMealTypeFilter()}
                {renderCookingTips()}
                <Text style={[styles.sectionTitle, { color: themeColors.text.primary }]}>What are we cooking today?</Text>
                <View style={styles.discoveryRow}>
                  <TouchableOpacity style={styles.discoveryCard} onPress={() => navigation.navigate('FindByFilters')}>
                    <Ionicons name="options-outline" size={32} color={themeColors.primary} />
                    <Text style={styles.discoveryText}>Find by Filters</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.discoveryCard} onPress={() => navigation.navigate('FindByIngredients')}>
                    <Ionicons name="list-circle-outline" size={32} color={themeColors.secondary} />
                    <Text style={styles.discoveryText}>By Ingredients</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.discoveryCard} onPress={() => navigation.navigate('FindByPantry')}>
                    <Ionicons name="basket-outline" size={32} color={themeColors.tertiary} />
                    <Text style={styles.discoveryText}>With My Pantry</Text>
                  </TouchableOpacity>
                </View>
                {renderFeaturedRecipes()}
                {renderMysteryBox()}
                {renderMealPlan()}
                {renderAssistant()}
                {renderChallenges()}
              </>
            )}
          </>
        }
        ListEmptyComponent={
          searchResults.length > 0 ? (
            <View style={styles.noResultsContainer}>
              <Text style={{ fontSize: 36, marginBottom: 8 }}>🍽️</Text>
              <Text style={{ color: themeColors.text.secondary, marginBottom: 16 }}>
                No recipes found. Try another search.
              </Text>
            </View>
          ) : null
        }
        ListFooterComponent={
          searchResults.length > 6 ? (
            <Text style={styles.moreResultsText}>
              Scroll for more results
            </Text>
          ) : null
        }
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 80,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SPACING.m,
    paddingVertical: SPACING.m,
  },
  greeting: {
    fontSize: SIZES.h2,
    fontWeight: 'bold',
    color: COLORS.text.primary,
    marginBottom: 4,
  },
  tagline: {
    fontSize: SIZES.h3,
    color: COLORS.text.secondary,
    fontWeight: '600',
  },
  chefAvatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderRadius: 12,
    paddingHorizontal: SPACING.m,
    paddingVertical: SPACING.s,
    marginHorizontal: SPACING.m,
    marginBottom: SPACING.m,
    ...SHADOWS.small,
  },
  searchIcon: {
    marginRight: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: SIZES.body2,
    color: COLORS.text.primary,
  },
  mealTypesContainer: {
    flexDirection: 'row',
    paddingHorizontal: SPACING.m,
    marginBottom: SPACING.m,
  },
  mealTypeBtn: {
    paddingHorizontal: SPACING.m,
    paddingVertical: SPACING.s,
    marginRight: SPACING.s,
    borderRadius: 20,
    backgroundColor: COLORS.white,
    ...SHADOWS.small,
  },
  activeMealTypeBtn: {
    backgroundColor: COLORS.primary,
  },
  mealTypeText: {
    fontSize: SIZES.body3,
    fontWeight: '600',
    color: COLORS.text.primary,
  },
  activeMealTypeText: {
    color: COLORS.white,
  },
  cookingTipsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: SPACING.m,
    marginHorizontal: SPACING.m,
    marginBottom: SPACING.l,
    ...SHADOWS.small,
  },
  cookingTipsContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cookingTipsIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: SPACING.m,
  },
  cookingTipsTextContainer: {
    flex: 1,
  },
  cookingTipsTitle: {
    fontSize: SIZES.body1,
    fontWeight: 'bold',
    color: COLORS.text.primary,
    marginBottom: 2,
  },
  cookingTipsSubtitle: {
    fontSize: SIZES.body3,
    color: COLORS.text.tertiary,
  },
  featuredRecipesContainer: {
    marginBottom: SPACING.l,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SPACING.m,
    marginBottom: SPACING.m,
  },
  sectionTitle: {
    fontSize: SIZES.h3,
    fontWeight: 'bold',
    color: COLORS.text.primary,
  },
  seeAllText: {
    fontSize: SIZES.body3,
    color: COLORS.primary,
    fontWeight: '600',
  },
  recipeList: {
    paddingLeft: SPACING.m,
    paddingRight: SPACING.s,
  },
  mysteryBoxContainer: {
    marginHorizontal: SPACING.m,
    marginBottom: SPACING.l,
    borderRadius: 16,
    overflow: 'hidden',
    ...SHADOWS.medium,
  },
  mysteryBoxGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.m,
  },
  mysteryBoxContent: {
    flex: 1,
    marginLeft: SPACING.m,
  },
  mysteryBoxTitle: {
    fontSize: SIZES.body1,
    fontWeight: 'bold',
    color: COLORS.white,
    marginBottom: 4,
  },
  mysteryBoxSubtitle: {
    fontSize: SIZES.body3,
    color: COLORS.white,
    opacity: 0.9,
  },
  challengesContainer: {
    marginBottom: SPACING.l,
  },
  challengeCards: {
    flexDirection: 'row',
    paddingHorizontal: SPACING.m,
  },
  challengeCard: {
    flex: 1,
    height: 140,
    borderRadius: 16,
    padding: SPACING.m,
    justifyContent: 'space-between',
    ...SHADOWS.medium,
  },
  spinWheelCard: {
    backgroundColor: COLORS.tertiary,
    marginRight: 8,
  },
  smoothieCard: {
    backgroundColor: COLORS.secondary,
    marginLeft: 8,
  },
  wheelIcon: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  wheelImage: {
    width: 40,
    height: 40,
  },
  challengeTitle: {
    fontSize: SIZES.body1,
    fontWeight: 'bold',
    color: COLORS.white,
  },
  discoveryRow: { flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: 16, marginTop: 12, marginBottom: 24 },
  discoveryCard: { flex: 1, backgroundColor: COLORS.white, borderRadius: 16, alignItems: 'center', padding: 16, marginHorizontal: 4, ...COLORS.shadow?.small },
  discoveryText: { marginTop: 8, fontWeight: 'bold', color: COLORS.primary, fontSize: SIZES.body2, textAlign: 'center' },
  card: {
    flex: 1,
    backgroundColor: COLORS.white,
    borderRadius: 16,
    margin: 8,
    padding: 16,
    ...SHADOWS.small,
  },
  cardImageContainer: {
    width: '100%',
    height: 160,
    borderRadius: 12,
    marginBottom: 12,
  },
  cardImage: {
    width: '100%',
    height: '100%',
    borderRadius: 12,
  },
  cardContent: {
    flex: 1,
  },
  cardTitle: {
    fontSize: SIZES.body1,
    fontWeight: 'bold',
    color: COLORS.text.primary,
  },
  cardMeta: {
    fontSize: SIZES.body3,
    color: COLORS.text.secondary,
  },
  cardActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardDifficulty: {
    padding: 4,
    borderRadius: 20,
    backgroundColor: COLORS.lightGray,
  },
  cardDifficultyText: {
    fontSize: SIZES.body3,
    fontWeight: 'bold',
    color: COLORS.text.primary,
  },
  cardActionButton: {
    padding: 4,
    borderRadius: 16,
  },
  searchResultsContainer: {
    marginBottom: SPACING.l,
  },
  searchResultsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: SPACING.m,
  },
  searchResultsTitle: {
    fontSize: SIZES.body1,
    fontWeight: 'bold',
    color: COLORS.text.primary,
  },
  clearResultsButton: {
    padding: 12,
    borderRadius: 20,
    backgroundColor: COLORS.primary,
  },
  clearResultsText: {
    fontSize: SIZES.body2,
    fontWeight: 'bold',
    color: COLORS.white,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  retryButton: {
    padding: 12,
    borderRadius: 20,
    backgroundColor: COLORS.primary,
  },
  noResultsContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  moreResultsText: {
    fontSize: SIZES.body2,
    fontWeight: 'bold',
    color: COLORS.primary,
    textAlign: 'center',
    marginTop: 16,
  },
  autocompleteDropdown: {
    position: 'absolute',
    top: 56,
    left: 12,
    right: 12,
    backgroundColor: '#fff',
    borderRadius: 16,
    zIndex: 10,
    ...SHADOWS.medium,
    maxHeight: 240,
    minWidth: 0,
    maxWidth: 420,
    alignSelf: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 8,
  },
  autocompleteItem: {
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.lightGray,
    backgroundColor: '#fff',
  },
  autocompleteText: {
    fontSize: SIZES.body2,
    color: COLORS.text.primary,
  },
  autocompleteGroupHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.lightGray,
    paddingVertical: 6,
    paddingHorizontal: 18,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
  },
  autocompleteGroupHeader: {
    fontWeight: 'bold',
    fontSize: SIZES.body2,
    color: COLORS.primary,
  },
  cardList: {
    paddingLeft: SPACING.m,
    paddingRight: SPACING.s,
  },
  contentContainer: {
    paddingBottom: 80,
  },
  clearSearchButton: {
    padding: 4,
    borderRadius: 16,
  },
  searchLoading: {
    marginLeft: 8,
  },
  autocompleteItemSelected: {
    backgroundColor: COLORS.primary + '20',
  },
  autocompleteTextSelected: {
    color: COLORS.primary,
    fontWeight: 'bold',
  },
  autocompleteError: {
    padding: 12,
    backgroundColor: 'rgba(255, 0, 0, 0.1)',
    borderRadius: 8,
    margin: 12,
  },
  autocompleteErrorText: {
    color: 'red',
    fontSize: SIZES.body3,
    textAlign: 'center',
  },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.error,
    paddingVertical: 4,
    paddingHorizontal: 12,
    borderRadius: 4,
    marginTop: 8,
    marginHorizontal: 16,
  },
  offlineText: {
    color: COLORS.white,
    fontSize: SIZES.body4,
    marginLeft: 6,
  },
});

export default HomeScreen; 