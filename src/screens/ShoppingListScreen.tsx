import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  FlatList,
  TextInput,
  ActivityIndicator,
  Alert,
  SectionList,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import Ionicons from '@expo/vector-icons/Ionicons';
import { COLORS, SIZES, SPACING } from '../utils/theme';
import { Recipe } from '../types';
import { useFocusEffect } from '@react-navigation/native';
import { 
  ShoppingListItem, 
  generateShoppingList, 
  groupShoppingListByCategory,
  loadShoppingList,
  saveShoppingList,
  updateShoppingListItem,
  clearCheckedItems 
} from '../utils/shoppingList';
import AsyncStorage from '@react-native-async-storage/async-storage';

type Props = NativeStackScreenProps<any>;

// Modified local storage functions for React Native
const saveShoppingListToStorage = async (
  items: ShoppingListItem[],
  listName: string = 'default'
): Promise<void> => {
  try {
    const key = `shopping_list_${listName}`;
    const value = JSON.stringify({
      items,
      createdAt: new Date().toISOString(),
      lastUpdated: new Date().toISOString(),
    });
    
    await AsyncStorage.setItem(key, value);
  } catch (err) {
    console.error('Failed to save shopping list:', err);
    throw new Error('Failed to save shopping list');
  }
};

const loadShoppingListFromStorage = async (
  listName: string = 'default'
): Promise<ShoppingListItem[]> => {
  try {
    const key = `shopping_list_${listName}`;
    const value = await AsyncStorage.getItem(key);
    
    if (!value) {
      return [];
    }
    
    const parsed = JSON.parse(value);
    return parsed.items || [];
  } catch (err) {
    console.error('Failed to load shopping list:', err);
    return [];
  }
};

const ShoppingListScreen: React.FC<Props> = ({ navigation, route }) => {
  const [items, setItems] = useState<ShoppingListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedRecipes, setSelectedRecipes] = useState<Recipe[]>([]);
  const [groupedItems, setGroupedItems] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  
  // Load shopping list when screen is focused
  useFocusEffect(
    useCallback(() => {
      loadSavedList();
      
      // If there are recipes passed from another screen
      if (route.params?.recipes) {
        setSelectedRecipes(route.params.recipes);
      }
    }, [route.params])
  );
  
  // Update grouped items whenever items change
  useEffect(() => {
    if (items.length > 0) {
      updateGroupedItems();
    }
  }, [items, searchQuery]);
  
  // Generate shopping list when selected recipes change
  useEffect(() => {
    if (selectedRecipes.length > 0) {
      generateList();
    }
  }, [selectedRecipes]);
  
  const loadSavedList = async () => {
    setLoading(true);
    try {
      const savedItems = await loadShoppingListFromStorage();
      setItems(savedItems);
    } catch (err) {
      setError('Failed to load shopping list');
    } finally {
      setLoading(false);
    }
  };
  
  const saveList = async () => {
    try {
      await saveShoppingListToStorage(items);
    } catch (err) {
      setError('Failed to save shopping list');
    }
  };
  
  const generateList = async () => {
    setLoading(true);
    try {
      // Generate new shopping list from selected recipes
      const newItems = generateShoppingList(selectedRecipes);
      
      // Combine with existing items if needed
      if (items.length > 0) {
        const combinedItems = [...items];
        
        // Add new items without duplicates
        newItems.forEach(newItem => {
          const existingItemIndex = combinedItems.findIndex(
            item => item.name.toLowerCase() === newItem.name.toLowerCase() && item.unit === newItem.unit
          );
          
          if (existingItemIndex >= 0) {
            // Update quantity if same item already exists
            combinedItems[existingItemIndex].quantity += newItem.quantity;
          } else {
            // Add new item
            combinedItems.push(newItem);
          }
        });
        
        setItems(combinedItems);
      } else {
        setItems(newItems);
      }
      
      // Clear selected recipes after generating list
      setSelectedRecipes([]);
      
      // Save immediately
      await saveList();
    } catch (err) {
      setError('Failed to generate shopping list');
    } finally {
      setLoading(false);
    }
  };
  
  const updateGroupedItems = () => {
    // Filter items if search query is present
    const filteredItems = searchQuery
      ? items.filter(item => 
          item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          item.recipe.toLowerCase().includes(searchQuery.toLowerCase())
        )
      : items;
    
    // Group by category
    const grouped = groupShoppingListByCategory(filteredItems);
    
    // Convert to format required by SectionList
    const sections = Object.entries(grouped).map(([category, categoryItems]) => ({
      title: category,
      data: categoryItems,
    }));
    
    // Sort sections alphabetically
    sections.sort((a, b) => a.title.localeCompare(b.title));
    
    setGroupedItems(sections);
  };
  
  const toggleItemChecked = async (item: ShoppingListItem, index: number) => {
    const updatedItems = [...items];
    const itemIndex = updatedItems.findIndex(i => 
      i.name === item.name && i.unit === item.unit && i.recipe === item.recipe
    );
    
    if (itemIndex >= 0) {
      updatedItems[itemIndex].checked = !updatedItems[itemIndex].checked;
      setItems(updatedItems);
      await saveList();
    }
  };
  
  const removeItem = async (item: ShoppingListItem) => {
    const updatedItems = items.filter(i => 
      !(i.name === item.name && i.unit === item.unit && i.recipe === item.recipe)
    );
    setItems(updatedItems);
    await saveList();
  };
  
  const clearChecked = async () => {
    const uncheckedItems = items.filter(item => !item.checked);
    setItems(uncheckedItems);
    await saveList();
  };
  
  const clearAll = () => {
    Alert.alert(
      'Clear Shopping List',
      'Are you sure you want to clear the entire shopping list?',
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Clear All', 
          style: 'destructive',
          onPress: async () => {
            setItems([]);
            await saveList();
          }
        }
      ]
    );
  };
  
  const addRecipes = () => {
    navigation.navigate('RecipeSelection', { 
      onSelect: (recipes: Recipe[]) => {
        setSelectedRecipes(prev => [...prev, ...recipes]);
      }
    });
  };
  
  const renderSectionHeader = ({ section }) => (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionHeaderText}>{section.title}</Text>
    </View>
  );
  
  const renderItem = ({ item, index, section }) => (
    <View style={styles.itemContainer}>
      <TouchableOpacity 
        style={styles.checkBox}
        onPress={() => toggleItemChecked(item, index)}
      >
        <Ionicons 
          name={item.checked ? 'checkbox' : 'square-outline'} 
          size={24} 
          color={item.checked ? COLORS.primary : COLORS.gray} 
        />
      </TouchableOpacity>
      
      <View style={styles.itemContent}>
        <Text 
          style={[
            styles.itemName, 
            item.checked && styles.itemNameChecked
          ]}
        >
          {item.name}
        </Text>
        <Text style={styles.itemQuantity}>
          {item.quantity} {item.unit}
        </Text>
        <Text style={styles.itemRecipe}>From: {item.recipe}</Text>
      </View>
      
      <TouchableOpacity 
        style={styles.deleteButton}
        onPress={() => removeItem(item)}
      >
        <Ionicons name="trash-outline" size={20} color={COLORS.error} />
      </TouchableOpacity>
    </View>
  );
  
  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Loading shopping list...</Text>
        </View>
      </SafeAreaView>
    );
  }
  
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity 
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Ionicons name="arrow-back" size={24} color={COLORS.text.primary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Shopping List</Text>
        <View style={{ flexDirection: 'row' }}>
          <TouchableOpacity 
            style={styles.headerButton}
            onPress={clearChecked}
          >
            <Ionicons name="checkmark-done-outline" size={24} color={COLORS.primary} />
          </TouchableOpacity>
          <TouchableOpacity 
            style={styles.headerButton}
            onPress={clearAll}
          >
            <Ionicons name="trash-outline" size={24} color={COLORS.error} />
          </TouchableOpacity>
        </View>
      </View>
      
      <View style={styles.searchContainer}>
        <Ionicons name="search" size={20} color={COLORS.gray} style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search items..."
          value={searchQuery}
          onChangeText={setSearchQuery}
          returnKeyType="search"
          placeholderTextColor={COLORS.gray}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity 
            onPress={() => setSearchQuery('')} 
            style={styles.clearSearchButton}
          >
            <Ionicons name="close-circle" size={18} color={COLORS.gray} />
          </TouchableOpacity>
        )}
      </View>
      
      {error && (
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity 
            style={styles.retryButton} 
            onPress={loadSavedList}
          >
            <Text style={styles.retryButtonText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      )}
      
      {items.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons name="cart-outline" size={64} color={COLORS.lightGray} />
          <Text style={styles.emptyText}>Your shopping list is empty</Text>
          <TouchableOpacity 
            style={styles.addButton}
            onPress={addRecipes}
          >
            <Text style={styles.addButtonText}>Add Recipes</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          <SectionList
            sections={groupedItems}
            keyExtractor={(item, index) => item.name + index}
            renderItem={renderItem}
            renderSectionHeader={renderSectionHeader}
            stickySectionHeadersEnabled={true}
            contentContainerStyle={styles.listContent}
          />
          
          <TouchableOpacity 
            style={styles.addRecipesButton}
            onPress={addRecipes}
          >
            <Ionicons name="add-circle" size={20} color={COLORS.white} />
            <Text style={styles.addRecipesButtonText}>Add More Recipes</Text>
          </TouchableOpacity>
        </>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.m,
    paddingVertical: SPACING.m,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.lightGray,
  },
  headerTitle: {
    fontSize: SIZES.h3,
    fontWeight: 'bold',
    color: COLORS.text.primary,
  },
  backButton: {
    padding: 8,
  },
  headerButton: {
    padding: 8,
    marginLeft: 8,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderRadius: 12,
    paddingHorizontal: SPACING.m,
    paddingVertical: SPACING.s,
    marginHorizontal: SPACING.m,
    marginVertical: SPACING.m,
  },
  searchIcon: {
    marginRight: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: SIZES.body2,
    color: COLORS.text.primary,
  },
  clearSearchButton: {
    padding: 4,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.l,
  },
  loadingText: {
    marginTop: SPACING.m,
    fontSize: SIZES.body2,
    color: COLORS.text.secondary,
  },
  errorContainer: {
    padding: SPACING.m,
    backgroundColor: 'rgba(255, 0, 0, 0.05)',
    borderRadius: 8,
    marginHorizontal: SPACING.m,
    alignItems: 'center',
  },
  errorText: {
    color: COLORS.error,
    marginBottom: SPACING.s,
  },
  retryButton: {
    backgroundColor: COLORS.primary,
    paddingVertical: SPACING.s,
    paddingHorizontal: SPACING.m,
    borderRadius: 8,
  },
  retryButtonText: {
    color: COLORS.white,
    fontWeight: 'bold',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.l,
  },
  emptyText: {
    fontSize: SIZES.body1,
    color: COLORS.text.secondary,
    marginVertical: SPACING.m,
  },
  addButton: {
    backgroundColor: COLORS.primary,
    padding: SPACING.m,
    borderRadius: 8,
    marginTop: SPACING.m,
  },
  addButtonText: {
    color: COLORS.white,
    fontWeight: 'bold',
  },
  sectionHeader: {
    backgroundColor: COLORS.lightGray,
    padding: SPACING.m,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: COLORS.gray,
  },
  sectionHeaderText: {
    fontSize: SIZES.body2,
    fontWeight: 'bold',
    color: COLORS.text.primary,
  },
  itemContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    padding: SPACING.m,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.lightGray,
  },
  checkBox: {
    marginRight: SPACING.m,
  },
  itemContent: {
    flex: 1,
  },
  itemName: {
    fontSize: SIZES.body2,
    fontWeight: 'bold',
    color: COLORS.text.primary,
    marginBottom: 2,
  },
  itemNameChecked: {
    textDecorationLine: 'line-through',
    color: COLORS.text.tertiary,
  },
  itemQuantity: {
    fontSize: SIZES.body3,
    color: COLORS.text.secondary,
    marginBottom: 2,
  },
  itemRecipe: {
    fontSize: SIZES.caption,
    color: COLORS.text.tertiary,
  },
  deleteButton: {
    padding: 8,
  },
  listContent: {
    paddingBottom: 80,
  },
  addRecipesButton: {
    position: 'absolute',
    bottom: 20,
    left: 20,
    right: 20,
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addRecipesButtonText: {
    color: COLORS.white,
    fontWeight: 'bold',
    marginLeft: 8,
    fontSize: SIZES.body2,
  },
});

export default ShoppingListScreen; 