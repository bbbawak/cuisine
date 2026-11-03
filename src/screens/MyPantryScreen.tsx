import React, { useState, useEffect, useCallback } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  SafeAreaView, 
  FlatList, 
  TouchableOpacity, 
  ActivityIndicator,
  TextInput,
  Modal,
  KeyboardAvoidingView,
  Platform,
  Alert
} from 'react-native';
import { COLORS, SIZES, SPACING } from '../utils/theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { PantryItem } from '../types';
import { BASE_URL } from '../utils/api';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const PANTRY_CATEGORIES = [
  'All',
  'Produce',
  'Meat & Seafood',
  'Dairy & Eggs',
  'Bakery',
  'Canned Goods',
  'Dry Goods',
  'Frozen',
  'Condiments',
  'Spices',
  'Snacks',
  'Beverages',
  'Other'
];

const UNITS = [
  'g',   // grams
  'kg',  // kilograms
  'ml',  // milliliters
  'l',   // liters
  'cup',
  'tsp', // teaspoon
  'tbsp', // tablespoon
  'oz',  // ounce
  'lb',  // pound
  'pcs', // pieces
  'bunch',
  'package'
];

const MyPantryScreen = () => {
  const [pantryItems, setPantryItems] = useState<PantryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [modalVisible, setModalVisible] = useState(false);
  const [editItem, setEditItem] = useState<PantryItem | null>(null);
  
  // Form state for adding/editing items
  const [itemName, setItemName] = useState('');
  const [itemQuantity, setItemQuantity] = useState('1');
  const [itemUnit, setItemUnit] = useState('pcs');
  const [itemCategory, setItemCategory] = useState('Other');
  const [itemExpiration, setItemExpiration] = useState('');
  
  // Load pantry items when the screen is focused
  useFocusEffect(
    useCallback(() => {
      fetchPantryItems();
    }, [])
  );
  
  const fetchPantryItems = async () => {
    setLoading(true);
    setError(null);
    
    try {
      // First, try to fetch from the API
      const response = await fetch(`${BASE_URL}/pantry/items`);
      
      if (response.ok) {
        const data = await response.json();
        setPantryItems(data.items || []);
      } else {
        // If API fails, try to load from local storage
        const storedItems = await loadPantryFromStorage();
        
        if (storedItems.length > 0) {
          setPantryItems(storedItems);
        } else {
          // As a last resort, use basic sample data
          setPantryItems([
            { id: '1', name: 'Chicken', quantity: 500, unit: 'g', category: 'Meat & Seafood', expirationDate: '2023-12-31' },
            { id: '2', name: 'Rice', quantity: 2, unit: 'kg', category: 'Dry Goods' },
            { id: '3', name: 'Tomatoes', quantity: 5, unit: 'pcs', category: 'Produce', expirationDate: '2023-12-25' },
            { id: '4', name: 'Milk', quantity: 1, unit: 'l', category: 'Dairy & Eggs', expirationDate: '2023-12-20' },
            { id: '5', name: 'Eggs', quantity: 12, unit: 'pcs', category: 'Dairy & Eggs', expirationDate: '2023-12-28' },
          ]);
        }
      }
    } catch (err) {
      console.error('Failed to fetch pantry items:', err);
      setError('Failed to load pantry items');
      
      // Try to load from local storage as fallback
      const storedItems = await loadPantryFromStorage();
      if (storedItems.length > 0) {
        setPantryItems(storedItems);
      }
    } finally {
      setLoading(false);
    }
  };
  
  const loadPantryFromStorage = async (): Promise<PantryItem[]> => {
    try {
      const jsonValue = await AsyncStorage.getItem('@pantry_items');
      return jsonValue != null ? JSON.parse(jsonValue) : [];
    } catch (e) {
      console.error('Error loading pantry from storage:', e);
      return [];
    }
  };
  
  const savePantryToStorage = async (items: PantryItem[]) => {
    try {
      const jsonValue = JSON.stringify(items);
      await AsyncStorage.setItem('@pantry_items', jsonValue);
    } catch (e) {
      console.error('Error saving pantry to storage:', e);
    }
  };
  
  const handleAddItem = () => {
    setEditItem(null);
    setItemName('');
    setItemQuantity('1');
    setItemUnit('pcs');
    setItemCategory('Other');
    setItemExpiration('');
    setModalVisible(true);
  };
  
  const handleEditItem = (item: PantryItem) => {
    setEditItem(item);
    setItemName(item.name);
    setItemQuantity(item.quantity.toString());
    setItemUnit(item.unit);
    setItemCategory(item.category);
    setItemExpiration(item.expirationDate || '');
    setModalVisible(true);
  };
  
  const handleDeleteItem = (id: string) => {
    Alert.alert(
      'Delete Item',
      'Are you sure you want to remove this item from your pantry?',
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Delete', 
          style: 'destructive',
          onPress: async () => {
            // First try to delete from API
            try {
              const response = await fetch(`${BASE_URL}/pantry/items/${id}`, {
                method: 'DELETE',
              });
              
              if (!response.ok) {
                throw new Error('Failed to delete item');
              }
            } catch (err) {
              console.error('Failed to delete from API:', err);
              // If API fails, delete locally only
            }
            
            // Update local state
            const updatedItems = pantryItems.filter(item => item.id !== id);
            setPantryItems(updatedItems);
            
            // Update local storage
            await savePantryToStorage(updatedItems);
          }
        }
      ]
    );
  };
  
  const handleSaveItem = async () => {
    if (!itemName.trim()) {
      Alert.alert('Error', 'Item name is required');
      return;
    }
    
    const quantity = parseFloat(itemQuantity);
    if (isNaN(quantity) || quantity <= 0) {
      Alert.alert('Error', 'Quantity must be a positive number');
      return;
    }
    
    // Prepare the item data
    const itemData: Partial<PantryItem> = {
      name: itemName.trim(),
      quantity,
      unit: itemUnit,
      category: itemCategory,
    };
    
    if (itemExpiration.trim()) {
      itemData.expirationDate = itemExpiration.trim();
    }
    
    try {
      let updatedItems: PantryItem[];
      
      if (editItem) {
        // Update existing item
        itemData.id = editItem.id;
        
        // Try to update via API first
        try {
          const response = await fetch(`${BASE_URL}/pantry/items/${editItem.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(itemData),
          });
          
          if (!response.ok) {
            throw new Error('Failed to update item');
          }
        } catch (err) {
          console.error('Failed to update item via API:', err);
          // Continue with local update even if API fails
        }
        
        // Update locally
        updatedItems = pantryItems.map(item => 
          item.id === editItem.id ? { ...item, ...itemData } : item
        );
      } else {
        // Add new item
        const newItem: PantryItem = {
          id: Date.now().toString(), // Temporary ID for local storage
          ...itemData as Omit<PantryItem, 'id'>,
        };
        
        // Try to add via API first
        try {
          const response = await fetch(`${BASE_URL}/pantry/items`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(newItem),
          });
          
          if (response.ok) {
            const data = await response.json();
            if (data.id) {
              newItem.id = data.id; // Update with server-generated ID
            }
          } else {
            throw new Error('Failed to add item');
          }
        } catch (err) {
          console.error('Failed to add item via API:', err);
          // Continue with local add even if API fails
        }
        
        // Add locally
        updatedItems = [...pantryItems, newItem];
      }
      
      // Update state and local storage
      setPantryItems(updatedItems);
      await savePantryToStorage(updatedItems);
      
      // Close modal
      setModalVisible(false);
    } catch (err) {
      console.error('Error saving pantry item:', err);
      Alert.alert('Error', 'Failed to save item');
    }
  };
  
  const getFilteredItems = () => {
    return pantryItems.filter(item => {
      const matchesCategory = selectedCategory === 'All' || item.category === selectedCategory;
      const matchesSearch = !searchQuery.trim() || 
        item.name.toLowerCase().includes(searchQuery.toLowerCase());
      
      return matchesCategory && matchesSearch;
    });
  };
  
  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Loading your pantry...</Text>
        </View>
      </SafeAreaView>
    );
  }
  
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>My Pantry</Text>
        <TouchableOpacity 
          style={styles.addButton}
          onPress={handleAddItem}
        >
          <Text style={styles.addButtonText}>+ Add Item</Text>
        </TouchableOpacity>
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
      
      <View style={styles.categoriesContainer}>
        <FlatList
          data={PANTRY_CATEGORIES}
          horizontal
          showsHorizontalScrollIndicator={false}
          keyExtractor={item => item}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[
                styles.categoryButton,
                selectedCategory === item && styles.categoryButtonActive
              ]}
              onPress={() => setSelectedCategory(item)}
            >
              <Text
                style={[
                  styles.categoryButtonText,
                  selectedCategory === item && styles.categoryButtonTextActive
                ]}
              >
                {item}
              </Text>
            </TouchableOpacity>
          )}
          contentContainerStyle={styles.categoriesList}
        />
      </View>
      
      {error && (
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity 
            style={styles.retryButton}
            onPress={fetchPantryItems}
          >
            <Text style={styles.retryButtonText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      )}
      
      <FlatList
        data={getFilteredItems()}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>{item.name}</Text>
              <View style={styles.cardActions}>
                <TouchableOpacity 
                  style={styles.cardAction}
                  onPress={() => handleEditItem(item)}
                >
                  <Ionicons name="pencil-outline" size={20} color={COLORS.primary} />
                </TouchableOpacity>
                <TouchableOpacity 
                  style={styles.cardAction}
                  onPress={() => handleDeleteItem(item.id)}
                >
                  <Ionicons name="trash-outline" size={20} color={COLORS.error} />
                </TouchableOpacity>
              </View>
            </View>
            <View style={styles.cardBody}>
              <Text style={styles.cardDetail}>
                <Text style={styles.cardDetailLabel}>Quantity: </Text>
                {item.quantity} {item.unit}
              </Text>
              <Text style={styles.cardDetail}>
                <Text style={styles.cardDetailLabel}>Category: </Text>
                {item.category}
              </Text>
              {item.expirationDate && (
                <Text style={[
                  styles.cardDetail,
                  isExpiringSoon(item.expirationDate) && styles.expiringText
                ]}>
                  <Text style={styles.cardDetailLabel}>Expires: </Text>
                  {formatDate(item.expirationDate)}
                  {isExpiringSoon(item.expirationDate) && ' (Expiring soon)'}
                </Text>
              )}
            </View>
          </View>
        )}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="basket-outline" size={64} color={COLORS.lightGray} />
            <Text style={styles.emptyText}>
              {searchQuery || selectedCategory !== 'All' 
                ? 'No items match your search or filter'
                : 'Your pantry is empty!'}
            </Text>
            {!searchQuery && selectedCategory === 'All' && (
              <TouchableOpacity 
                style={styles.addButtonEmpty}
                onPress={handleAddItem}
              >
                <Text style={styles.addButtonText}>Add First Item</Text>
              </TouchableOpacity>
            )}
          </View>
        }
      />
      
      {/* Add/Edit Item Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalContainer}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editItem ? 'Edit Item' : 'Add New Item'}
              </Text>
              <TouchableOpacity
                style={styles.modalCloseButton}
                onPress={() => setModalVisible(false)}
              >
                <Ionicons name="close" size={24} color={COLORS.text.primary} />
              </TouchableOpacity>
            </View>
            
            <View style={styles.formGroup}>
              <Text style={styles.formLabel}>Name</Text>
              <TextInput
                style={styles.formInput}
                value={itemName}
                onChangeText={setItemName}
                placeholder="Item name"
                placeholderTextColor={COLORS.gray}
              />
            </View>
            
            <View style={styles.formRow}>
              <View style={[styles.formGroup, { flex: 1, marginRight: 8 }]}>
                <Text style={styles.formLabel}>Quantity</Text>
                <TextInput
                  style={styles.formInput}
                  value={itemQuantity}
                  onChangeText={setItemQuantity}
                  placeholder="Quantity"
                  placeholderTextColor={COLORS.gray}
                  keyboardType="numeric"
                />
              </View>
              
              <View style={[styles.formGroup, { flex: 1, marginLeft: 8 }]}>
                <Text style={styles.formLabel}>Unit</Text>
                <View style={styles.pickerContainer}>
                  <FlatList
                    data={UNITS}
                    horizontal
                    showsHorizontalScrollIndicator={true}
                    keyExtractor={item => item}
                    renderItem={({ item: unit }) => (
                      <TouchableOpacity
                        style={[
                          styles.unitButton,
                          itemUnit === unit && styles.unitButtonActive
                        ]}
                        onPress={() => setItemUnit(unit)}
                      >
                        <Text
                          style={[
                            styles.unitButtonText,
                            itemUnit === unit && styles.unitButtonTextActive
                          ]}
                        >
                          {unit}
                        </Text>
                      </TouchableOpacity>
                    )}
                  />
                </View>
              </View>
            </View>
            
            <View style={styles.formGroup}>
              <Text style={styles.formLabel}>Category</Text>
              <View style={styles.categoryPickerContainer}>
                <FlatList
                  data={PANTRY_CATEGORIES.filter(cat => cat !== 'All')}
                  horizontal
                  showsHorizontalScrollIndicator={true}
                  keyExtractor={item => item}
                  renderItem={({ item: category }) => (
                    <TouchableOpacity
                      style={[
                        styles.categoryPickerButton,
                        itemCategory === category && styles.categoryPickerButtonActive
                      ]}
                      onPress={() => setItemCategory(category)}
                    >
                      <Text
                        style={[
                          styles.categoryPickerButtonText,
                          itemCategory === category && styles.categoryPickerButtonTextActive
                        ]}
                      >
                        {category}
                      </Text>
                    </TouchableOpacity>
                  )}
                />
              </View>
            </View>
            
            <View style={styles.formGroup}>
              <Text style={styles.formLabel}>Expiration Date (optional)</Text>
              <TextInput
                style={styles.formInput}
                value={itemExpiration}
                onChangeText={setItemExpiration}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={COLORS.gray}
              />
            </View>
            
            <TouchableOpacity
              style={styles.saveButton}
              onPress={handleSaveItem}
            >
              <Text style={styles.saveButtonText}>Save</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
};

// Helper functions
const isExpiringSoon = (dateString: string): boolean => {
  const expirationDate = new Date(dateString);
  const today = new Date();
  const diffDays = Math.ceil((expirationDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  return diffDays >= 0 && diffDays <= 7; // Within a week
};

const formatDate = (dateString: string): string => {
  const options: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: 'numeric' };
  return new Date(dateString).toLocaleDateString(undefined, options);
};

const styles = StyleSheet.create({
  container: { 
    flex: 1, 
    backgroundColor: COLORS.background 
  },
  header: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    padding: SPACING.m,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.lightGray,
  },
  title: { 
    fontSize: SIZES.h2, 
    fontWeight: 'bold', 
    color: COLORS.primary 
  },
  addButton: { 
    backgroundColor: COLORS.primary, 
    borderRadius: 8, 
    padding: 10 
  },
  addButtonText: { 
    color: COLORS.white, 
    fontWeight: 'bold' 
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderRadius: 12,
    paddingHorizontal: SPACING.m,
    paddingVertical: SPACING.s,
    marginHorizontal: SPACING.m,
    marginTop: SPACING.m,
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
  categoriesContainer: {
    marginVertical: SPACING.m,
  },
  categoriesList: {
    paddingHorizontal: SPACING.m,
  },
  categoryButton: {
    paddingHorizontal: SPACING.m,
    paddingVertical: SPACING.s,
    marginRight: SPACING.s,
    borderRadius: 20,
    backgroundColor: COLORS.white,
  },
  categoryButtonActive: {
    backgroundColor: COLORS.primary,
  },
  categoryButtonText: {
    fontSize: SIZES.body3,
    color: COLORS.text.primary,
  },
  categoryButtonTextActive: {
    color: COLORS.white,
    fontWeight: 'bold',
  },
  list: { 
    padding: SPACING.m,
    paddingBottom: SPACING.xxl,
  },
  card: { 
    backgroundColor: COLORS.white, 
    borderRadius: 12, 
    marginBottom: SPACING.m, 
    padding: SPACING.m,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  cardTitle: { 
    fontSize: SIZES.body1, 
    fontWeight: 'bold', 
    color: COLORS.text.primary,
  },
  cardActions: {
    flexDirection: 'row',
  },
  cardAction: {
    padding: 4,
    marginLeft: 8,
  },
  cardBody: {},
  cardDetail: { 
    fontSize: SIZES.body3, 
    color: COLORS.text.secondary,
    marginBottom: 4,
  },
  cardDetailLabel: {
    fontWeight: 'bold',
    color: COLORS.text.primary,
  },
  expiringText: {
    color: COLORS.error,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  emptyText: { 
    textAlign: 'center', 
    color: COLORS.text.secondary, 
    marginTop: 16,
    marginBottom: 16,
    fontSize: SIZES.body2 
  },
  addButtonEmpty: {
    backgroundColor: COLORS.primary,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: SIZES.body2,
    color: COLORS.text.secondary,
  },
  errorContainer: {
    margin: SPACING.m,
    padding: SPACING.m,
    backgroundColor: 'rgba(255, 0, 0, 0.05)',
    borderRadius: 8,
    alignItems: 'center',
  },
  errorText: {
    color: COLORS.error,
    marginBottom: 8,
  },
  retryButton: {
    backgroundColor: COLORS.primary,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
  retryButtonText: {
    color: COLORS.white,
    fontWeight: 'bold',
  },
  modalContainer: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  modalContent: {
    backgroundColor: COLORS.background,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: SPACING.l,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.l,
  },
  modalTitle: {
    fontSize: SIZES.h3,
    fontWeight: 'bold',
    color: COLORS.text.primary,
  },
  modalCloseButton: {
    padding: 4,
  },
  formGroup: {
    marginBottom: SPACING.m,
  },
  formRow: {
    flexDirection: 'row',
    marginBottom: SPACING.m,
  },
  formLabel: {
    fontSize: SIZES.body3,
    color: COLORS.text.secondary,
    marginBottom: 4,
  },
  formInput: {
    backgroundColor: COLORS.white,
    borderRadius: 8,
    padding: 12,
    fontSize: SIZES.body2,
    color: COLORS.text.primary,
    borderWidth: 1,
    borderColor: COLORS.lightGray,
  },
  pickerContainer: {
    backgroundColor: COLORS.white,
    borderRadius: 8,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: COLORS.lightGray,
  },
  unitButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginHorizontal: 4,
    borderRadius: 4,
    backgroundColor: COLORS.lightGray,
  },
  unitButtonActive: {
    backgroundColor: COLORS.primary,
  },
  unitButtonText: {
    fontSize: SIZES.body3,
    color: COLORS.text.primary,
  },
  unitButtonTextActive: {
    color: COLORS.white,
    fontWeight: 'bold',
  },
  categoryPickerContainer: {
    backgroundColor: COLORS.white,
    borderRadius: 8,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: COLORS.lightGray,
  },
  categoryPickerButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginHorizontal: 4,
    borderRadius: 4,
    backgroundColor: COLORS.lightGray,
  },
  categoryPickerButtonActive: {
    backgroundColor: COLORS.primary,
  },
  categoryPickerButtonText: {
    fontSize: SIZES.body3,
    color: COLORS.text.primary,
  },
  categoryPickerButtonTextActive: {
    color: COLORS.white,
    fontWeight: 'bold',
  },
  saveButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginTop: 16,
  },
  saveButtonText: {
    color: COLORS.white,
    fontWeight: 'bold',
    fontSize: SIZES.body1,
  },
});

export default MyPantryScreen; 