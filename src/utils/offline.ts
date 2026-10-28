import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo, { NetInfoState } from '@react-native-community/netinfo';
import { Platform } from 'react-native';

// Cache keys
export const CACHE_KEYS = {
  RECENT_SEARCHES: 'recent_searches',
  FAVORITE_RECIPES: 'favorite_recipes',
  USER_RECIPES: 'user_recipes',
  RECIPE_DETAIL: (id: string) => `recipe_detail_${id}`,
  SUGGESTIONS: 'suggestions',
  USER_PROFILE: 'user_profile',
};

// Store data in local storage
export const storeData = async (key: string, value: any): Promise<boolean> => {
  try {
    const jsonValue = JSON.stringify(value);
    await AsyncStorage.setItem(key, jsonValue);
    return true;
  } catch (e) {
    console.error('Error storing data:', e);
    return false;
  }
};

// Retrieve data from local storage
export const getData = async <T>(key: string): Promise<T | null> => {
  try {
    const jsonValue = await AsyncStorage.getItem(key);
    return jsonValue != null ? JSON.parse(jsonValue) : null;
  } catch (e) {
    console.error('Error retrieving data:', e);
    return null;
  }
};

// Remove data from local storage
export const removeData = async (key: string): Promise<boolean> => {
  try {
    await AsyncStorage.removeItem(key);
    return true;
  } catch (e) {
    console.error('Error removing data:', e);
    return false;
  }
};

// Check if device is connected to the internet
export const isConnected = async (): Promise<boolean> => {
  const state = await NetInfo.fetch();
  return !!state.isConnected;
};

// Listen for network status changes
export const addNetworkListener = (
  onChange: (isConnected: boolean) => void
): (() => void) => {
  const unsubscribe = NetInfo.addEventListener((state: NetInfoState) => {
    onChange(!!state.isConnected);
  });
  return unsubscribe;
};

// Helper to handle offline-first data fetching
export const fetchWithOfflineSupport = async <T>(
  key: string,
  fetchFn: () => Promise<T>,
  expiryTime = 60 * 60 * 1000 // 1 hour by default
): Promise<T | null> => {
  try {
    // Try to get from cache first
    const cachedData = await getData<{ data: T; timestamp: number }>(key);
    const now = Date.now();
    const isExpired = cachedData?.timestamp ? now - cachedData.timestamp > expiryTime : true;
    
    // Check network status
    const connected = await isConnected();
    
    if (cachedData?.data && (!isExpired || !connected)) {
      // Use cache if it's not expired or if offline
      return cachedData.data;
    }
    
    if (!connected) {
      // If offline and no valid cache, return null
      return null;
    }
    
    // Fetch fresh data
    const freshData = await fetchFn();
    
    // Update cache
    await storeData(key, { data: freshData, timestamp: now });
    
    return freshData;
  } catch (e) {
    console.error('Error in fetchWithOfflineSupport:', e);
    
    // Fallback to cache on error
    const cachedData = await getData<{ data: T; timestamp: number }>(key);
    return cachedData?.data || null;
  }
};

// Save user's recent searches
export const saveRecentSearch = async (searchTerm: string): Promise<void> => {
  try {
    const recentSearches = await getData<string[]>(CACHE_KEYS.RECENT_SEARCHES) || [];
    
    // Remove duplicate if exists
    const filteredSearches = recentSearches.filter(term => term !== searchTerm);
    
    // Add new search term at the beginning
    filteredSearches.unshift(searchTerm);
    
    // Keep only the most recent 10 searches
    const trimmedSearches = filteredSearches.slice(0, 10);
    
    await storeData(CACHE_KEYS.RECENT_SEARCHES, trimmedSearches);
  } catch (e) {
    console.error('Error saving recent search:', e);
  }
};

// Get user's recent searches
export const getRecentSearches = async (): Promise<string[]> => {
  return await getData<string[]>(CACHE_KEYS.RECENT_SEARCHES) || [];
};

// Clear all cached data
export const clearAllCache = async (): Promise<boolean> => {
  try {
    const keys = await AsyncStorage.getAllKeys();
    await AsyncStorage.multiRemove(keys);
    return true;
  } catch (e) {
    console.error('Error clearing cache:', e);
    return false;
  }
};

export default {
  storeData,
  getData,
  removeData,
  isConnected,
  addNetworkListener,
  fetchWithOfflineSupport,
  saveRecentSearch,
  getRecentSearches,
  clearAllCache,
  CACHE_KEYS,
}; 