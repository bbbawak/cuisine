import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, SafeAreaView, FlatList, TouchableOpacity, TextInput, Modal, ScrollView, Share, useColorScheme } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS, SIZES, SPACING } from '../utils/theme';
import { getCookbookFolders, createCookbookFolder, getRecipesInFolder, createRecipeInFolder, updateRecipe, deleteRecipe } from '../utils/api';

const DEFAULT_ICONS = [
  { family: 'Ionicons', name: 'fast-food' },
  { family: 'Ionicons', name: 'pizza' },
  { family: 'Ionicons', name: 'cafe' },
  { family: 'Ionicons', name: 'ice-cream' },
  { family: 'Ionicons', name: 'nutrition' },
  { family: 'MaterialCommunityIcons', name: 'chef-hat' },
  { family: 'MaterialCommunityIcons', name: 'pot-mix' },
  { family: 'MaterialCommunityIcons', name: 'silverware-fork-knife' },
  { family: 'MaterialCommunityIcons', name: 'food-apple' },
  { family: 'MaterialCommunityIcons', name: 'food-variant' },
  { family: 'MaterialCommunityIcons', name: 'cupcake' },
  { family: 'MaterialCommunityIcons', name: 'bread-slice' },
  { family: 'MaterialCommunityIcons', name: 'noodles' },
  { family: 'MaterialCommunityIcons', name: 'egg-fried' },
  { family: 'MaterialCommunityIcons', name: 'carrot' },
  { family: 'MaterialCommunityIcons', name: 'fish' },
  { family: 'MaterialCommunityIcons', name: 'food-steak' },
  { family: 'MaterialCommunityIcons', name: 'food-drumstick' },
  { family: 'MaterialCommunityIcons', name: 'food-croissant' },
  { family: 'MaterialCommunityIcons', name: 'food-turkey' },
  { family: 'MaterialCommunityIcons', name: 'bottle-wine' },
  { family: 'MaterialCommunityIcons', name: 'bowl-mix' },
  { family: 'MaterialCommunityIcons', name: 'cookie' },
  { family: 'MaterialCommunityIcons', name: 'rice' },
  { family: 'MaterialCommunityIcons', name: 'food-fork-drink' },
  { family: 'MaterialCommunityIcons', name: 'food-off' },
  { family: 'MaterialCommunityIcons', name: 'hamburger' },
  { family: 'MaterialCommunityIcons', name: 'sausage' },
  { family: 'MaterialCommunityIcons', name: 'ice-pop' },
  { family: 'MaterialCommunityIcons', name: 'food-outline' },
  { family: 'MaterialCommunityIcons', name: 'food-croissant' },
  { family: 'MaterialCommunityIcons', name: 'food-apple-outline' },
  { family: 'MaterialCommunityIcons', name: 'food-variant' },
  { family: 'MaterialCommunityIcons', name: 'food-steak' },
  { family: 'MaterialCommunityIcons', name: 'food-drumstick-outline' },
  { family: 'MaterialCommunityIcons', name: 'food-turkey' },
  { family: 'MaterialCommunityIcons', name: 'bottle-wine-outline' },
  { family: 'MaterialCommunityIcons', name: 'cookie-outline' },
  { family: 'MaterialCommunityIcons', name: 'rice' },
  { family: 'MaterialCommunityIcons', name: 'noodles' },
  { family: 'MaterialCommunityIcons', name: 'egg-fried' },
];
const DEFAULT_COLORS = [
  COLORS.primary,
  COLORS.secondary,
  COLORS.tertiary,
  '#A0E7E5', '#FFAEBC', '#B4F8C8', '#FBE7C6',
  '#FFD6E0', '#B5EAD7', '#C7CEEA', '#FFFACD', '#FFB347', '#B19CD9', '#FF6961', '#77DD77', '#AEC6CF',
  '#FFB6C1', '#E6E6FA', '#F0E68C', '#98FB98', '#AFEEEE', '#FFDAB9', '#E0BBE4', '#957DAD', '#D291BC', '#FEC8D8', '#FFDFD3', '#C1F0F6', '#F9F871', '#F6E2B3', '#B2F7EF', '#F7CAC9', '#92A8D1', '#F7786B', '#034F84', '#F7CAC9', '#92A8D1', '#F7786B', '#034F84', '#222', '#111', '#333', '#444', '#555', '#666', '#888', '#999', '#000', '#1a1a1a', '#232323', '#282828', '#303030', '#383838', '#404040', '#484848', '#505050', '#585858', '#606060', '#686868', '#707070', '#787878', '#808080', '#888888', '#909090', '#989898', '#a0a0a0', '#a8a8a8', '#b0b0b0', '#b8b8b8', '#c0c0c0', '#c8c8c8', '#d0d0d0', '#d8d8d8', '#e0e0e0', '#e8e8e8', '#f0f0f0', '#f8f8f8',
];

const MyCookbookScreen = () => {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const [folders, setFolders] = useState([]);
  const [foldersLoading, setFoldersLoading] = useState(true);
  const [recipes, setRecipes] = useState([]);
  const [recipesLoading, setRecipesLoading] = useState(false);
  const [showFolderModal, setShowFolderModal] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderIcon, setNewFolderIcon] = useState(DEFAULT_ICONS[0].name);
  const [newFolderColor, setNewFolderColor] = useState(DEFAULT_COLORS[0]);
  const [selectedFolder, setSelectedFolder] = useState(null);
  const [showRecipeModal, setShowRecipeModal] = useState(false);
  const [recipeStep, setRecipeStep] = useState(0);
  const [recipeData, setRecipeData] = useState({ title: '', description: '', ingredients: [''], steps: [''], tags: '' });
  const [editingRecipe, setEditingRecipe] = useState(null);
  const [editRecipeData, setEditRecipeData] = useState({ title: '', description: '', ingredients: [''], steps: [''], tags: '' });
  const [editingFolder, setEditingFolder] = useState(null);
  const [editFolderName, setEditFolderName] = useState('');
  const [editFolderIcon, setEditFolderIcon] = useState(DEFAULT_ICONS[0].name);
  const [editFolderColor, setEditFolderColor] = useState(DEFAULT_COLORS[0]);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // Fetch folders on mount
  useEffect(() => {
    setFoldersLoading(true);
    getCookbookFolders()
      .then(data => setFolders(data.folders || []))
      .finally(() => setFoldersLoading(false));
  }, []);

  // Folder CRUD
  const addFolder = async () => {
    if (!newFolderName.trim()) return;
    const res = await createCookbookFolder(newFolderName, newFolderIcon, newFolderColor);
    setFolders(prev => [...prev, res.folder]);
    setNewFolderName('');
    setNewFolderIcon(DEFAULT_ICONS[0].name);
    setNewFolderColor(DEFAULT_COLORS[0]);
    setShowFolderModal(false);
  };

  // Recipe CRUD (scaffold)
  const addRecipe = async () => {
    if (!recipeData.title.trim()) return;
    await createRecipeInFolder(selectedFolder.id, recipeData);
    fetchRecipes(selectedFolder.id);
    setRecipeData({ title: '', description: '', ingredients: [''], steps: [''], tags: '' });
    setRecipeStep(0);
    setShowRecipeModal(false);
  };

  // Fetch recipes for selected folder
  const fetchRecipes = async (folderId) => {
    setRecipesLoading(true);
    getRecipesInFolder(folderId)
      .then(data => setRecipes(data.recipes || []))
      .finally(() => setRecipesLoading(false));
  };

  // Edit folder handler
  const startEditFolder = (folder) => {
    setEditingFolder(folder);
    setEditFolderName(folder.name);
    setEditFolderIcon(folder.icon);
    setEditFolderColor(folder.color);
  };

  const saveEditedFolder = () => {
    setFolders(folders.map(f =>
      f.id === editingFolder.id
        ? { ...f, name: editFolderName, icon: editFolderIcon, color: editFolderColor }
        : f
    ));
    setEditingFolder(null);
  };

  const handleDeleteFolder = (folderId) => {
    setFolders(folders.filter(f => f.id !== folderId));
    setShowDeleteConfirm(false);
    setEditingFolder(null);
  };

  // UI
  const renderFolder = ({ item }) => (
    <View style={[styles.folderCard, { backgroundColor: item.color }]}> 
      <TouchableOpacity
        style={{ alignItems: 'center', flex: 1 }}
        onPress={() => {
          setSelectedFolder(item);
          fetchRecipes(item.id);
        }}
      >
        {DEFAULT_ICONS.find(i => i.name === item.icon && i.family === 'Ionicons') ? (
          <Ionicons name={item.icon} size={32} color={COLORS.white} />
        ) : (
          <MaterialCommunityIcons name={item.icon} size={32} color={COLORS.white} />
        )}
        <Text style={styles.folderName}>{item.name}</Text>
      </TouchableOpacity>
      <View style={{ flexDirection: 'row', marginTop: 8, justifyContent: 'center' }}>
        <TouchableOpacity onPress={() => startEditFolder(item)} style={styles.iconBtn}><Ionicons name="create-outline" size={20} color={COLORS.primary} /></TouchableOpacity>
        <TouchableOpacity onPress={() => { setEditingFolder(item); setShowDeleteConfirm(true); }} style={styles.iconBtn}><Ionicons name="trash-outline" size={20} color={COLORS.error} /></TouchableOpacity>
      </View>
    </View>
  );

  const renderRecipe = ({ item }) => (
    <View style={[styles.recipeCard, isDark && { backgroundColor: '#232323', borderColor: '#444' }]}>
      <Text style={[styles.recipeTitle, isDark && { color: COLORS.tertiary }]}>{item.title}</Text>
      <Text style={[styles.recipeDesc, isDark && { color: COLORS.text.light }]}>{item.description}</Text>
      <Text style={[styles.recipeTags, isDark && { color: COLORS.secondary }]}>{item.tags}</Text>
      <View style={{ flexDirection: 'row', marginTop: 8 }}>
        <TouchableOpacity onPress={() => startEditRecipe(item)} style={styles.iconBtn}><Ionicons name="create-outline" size={22} color={COLORS.primary} /></TouchableOpacity>
        <TouchableOpacity onPress={() => handleDeleteRecipe(item.id)} style={styles.iconBtn}><Ionicons name="trash-outline" size={22} color={COLORS.error} /></TouchableOpacity>
        <TouchableOpacity onPress={() => handleShareRecipe(item)} style={styles.iconBtn}><Ionicons name="share-social-outline" size={22} color={COLORS.secondary} /></TouchableOpacity>
      </View>
    </View>
  );

  // Step-by-step recipe creation
  const renderRecipeStep = () => {
    switch (recipeStep) {
      case 0:
        return (
          <View style={styles.stepContainer}>
            <Text style={styles.stepTitle}>Recipe Title</Text>
            <TextInput style={styles.input} placeholder="Title" value={recipeData.title} onChangeText={t => setRecipeData({ ...recipeData, title: t })} />
            <Text style={styles.stepTitle}>Description</Text>
            <TextInput style={styles.input} placeholder="Description" value={recipeData.description} onChangeText={t => setRecipeData({ ...recipeData, description: t })} />
            <TouchableOpacity style={styles.nextBtn} onPress={() => setRecipeStep(1)}><Text style={styles.nextBtnText}>Next</Text></TouchableOpacity>
          </View>
        );
      case 1:
        return (
          <View style={styles.stepContainer}>
            <Text style={styles.stepTitle}>Ingredients</Text>
            <ScrollView style={{ maxHeight: 180 }}>
              {recipeData.ingredients.map((ing, idx) => (
                <View key={idx} style={styles.ingredientRow}>
                  <TextInput
                    style={styles.input}
                    placeholder={`Ingredient ${idx + 1}`}
                    value={ing}
                    onChangeText={t => {
                      const newIngs = [...recipeData.ingredients];
                      newIngs[idx] = t;
                      setRecipeData({ ...recipeData, ingredients: newIngs });
                    }}
                  />
                  <TouchableOpacity onPress={() => setRecipeData({ ...recipeData, ingredients: recipeData.ingredients.filter((_, i) => i !== idx) })}>
                    <Ionicons name="close-circle" size={24} color={COLORS.error} />
                  </TouchableOpacity>
                </View>
              ))}
            </ScrollView>
            <TouchableOpacity style={styles.addBtn} onPress={() => setRecipeData({ ...recipeData, ingredients: [...recipeData.ingredients, ''] })}>
              <Ionicons name="add-circle" size={24} color={COLORS.primary} />
              <Text style={styles.addBtnText}>Add Ingredient</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.nextBtn} onPress={() => setRecipeStep(2)}><Text style={styles.nextBtnText}>Next</Text></TouchableOpacity>
          </View>
        );
      case 2:
        return (
          <View style={styles.stepContainer}>
            <Text style={styles.stepTitle}>Steps</Text>
            <ScrollView style={{ maxHeight: 180 }}>
              {recipeData.steps.map((step, idx) => (
                <View key={idx} style={styles.ingredientRow}>
                  <TextInput
                    style={styles.input}
                    placeholder={`Step ${idx + 1}`}
                    value={step}
                    onChangeText={t => {
                      const newSteps = [...recipeData.steps];
                      newSteps[idx] = t;
                      setRecipeData({ ...recipeData, steps: newSteps });
                    }}
                  />
                  <TouchableOpacity onPress={() => setRecipeData({ ...recipeData, steps: recipeData.steps.filter((_, i) => i !== idx) })}>
                    <Ionicons name="close-circle" size={24} color={COLORS.error} />
                  </TouchableOpacity>
                </View>
              ))}
            </ScrollView>
            <TouchableOpacity style={styles.addBtn} onPress={() => setRecipeData({ ...recipeData, steps: [...recipeData.steps, ''] })}>
              <Ionicons name="add-circle" size={24} color={COLORS.primary} />
              <Text style={styles.addBtnText}>Add Step</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.nextBtn} onPress={() => setRecipeStep(3)}><Text style={styles.nextBtnText}>Next</Text></TouchableOpacity>
          </View>
        );
      case 3:
        return (
          <View style={styles.stepContainer}>
            <Text style={styles.stepTitle}>Tags</Text>
            <TextInput style={styles.input} placeholder="#vegan, #quick, #spicy" value={recipeData.tags} onChangeText={t => setRecipeData({ ...recipeData, tags: t })} />
            <TouchableOpacity style={styles.nextBtn} onPress={addRecipe}><Text style={styles.nextBtnText}>Save Recipe</Text></TouchableOpacity>
          </View>
        );
      default:
        return null;
    }
  };

  // Edit recipe handler
  const startEditRecipe = (recipe) => {
    setEditingRecipe(recipe);
    setEditRecipeData({
      title: recipe.title,
      description: recipe.description,
      ingredients: recipe.ingredients || [''],
      steps: recipe.steps || [''],
      tags: recipe.tags || '',
    });
    setShowRecipeModal(false);
  };

  const saveEditedRecipe = async () => {
    await updateRecipe(editingRecipe.id, editRecipeData);
    fetchRecipes(selectedFolder.id);
    setEditingRecipe(null);
    setEditRecipeData({ title: '', description: '', ingredients: [''], steps: [''], tags: '' });
  };

  const handleDeleteRecipe = async (recipeId) => {
    await deleteRecipe(recipeId);
    fetchRecipes(selectedFolder.id);
  };

  const handleShareRecipe = async (recipe) => {
    try {
      await Share.share({
        message: `${recipe.title}\n\n${recipe.description}\n\nIngredients: ${Array.isArray(recipe.ingredients) ? recipe.ingredients.join(', ') : ''}\n\nSteps: ${Array.isArray(recipe.steps) ? recipe.steps.join(', ') : ''}`,
      });
    } catch (e) {}
  };

  return (
    <SafeAreaView style={[styles.container, isDark && { backgroundColor: '#000' }]}>
      <View style={styles.header}>
        <Text style={styles.title}>My Cookbook</Text>
        <TouchableOpacity style={styles.addFolderBtn} onPress={() => setShowFolderModal(true)}>
          <Ionicons name="add-circle" size={28} color={COLORS.primary} />
          <Text style={styles.addFolderText}>New Folder</Text>
        </TouchableOpacity>
      </View>
      {foldersLoading ? (
        <Text style={{ textAlign: 'center', marginTop: 40 }}>Loading folders...</Text>
      ) : (
        <FlatList
          data={folders}
          keyExtractor={item => item.id}
          renderItem={renderFolder}
          numColumns={2}
          contentContainerStyle={styles.folderList}
        />
      )}
      {/* Folder Modal */}
      <Modal visible={showFolderModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>New Folder</Text>
            <TextInput style={styles.input} placeholder="Folder Name" value={newFolderName} onChangeText={setNewFolderName} />
            <Text style={styles.modalLabel}>Icon</Text>
            <ScrollView contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 12 }}>
              {DEFAULT_ICONS.map(iconObj => (
                <TouchableOpacity
                  key={iconObj.family + '-' + iconObj.name}
                  style={[styles.iconOption, newFolderIcon === iconObj.name && styles.selectedIcon]}
                  onPress={() => setNewFolderIcon(iconObj.name)}
                >
                  {iconObj.family === 'Ionicons' ? (
                    <Ionicons name={iconObj.name} size={28} color={COLORS.primary} />
                  ) : (
                    <MaterialCommunityIcons name={iconObj.name} size={28} color={COLORS.primary} />
                  )}
                </TouchableOpacity>
              ))}
            </ScrollView>
            <Text style={styles.modalLabel}>Color</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginVertical: 8 }}>
              {DEFAULT_COLORS.map(color => (
                <TouchableOpacity
                  key={color}
                  style={[
                    styles.colorOption,
                    { backgroundColor: color },
                    newFolderColor === color && styles.selectedColor,
                  ]}
                  onPress={() => setNewFolderColor(color)}
                />
              ))}
            </View>
            <TouchableOpacity style={styles.saveBtn} onPress={addFolder}><Text style={styles.saveBtnText}>Create Folder</Text></TouchableOpacity>
            <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowFolderModal(false)}><Text style={styles.cancelBtnText}>Cancel</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>
      {/* Folder Recipes Modal */}
      <Modal visible={!!selectedFolder} animationType="slide">
        <SafeAreaView style={styles.container}>
          <View style={styles.folderHeader}>
            <TouchableOpacity onPress={() => { setSelectedFolder(null); setShowRecipeModal(false); setRecipeStep(0); setRecipes([]); }}>
              <Ionicons name="arrow-back" size={28} color={COLORS.primary} />
            </TouchableOpacity>
            <Text style={styles.folderTitle}>{selectedFolder?.name}</Text>
            <TouchableOpacity onPress={() => setShowRecipeModal(true)}><Ionicons name="add-circle" size={28} color={COLORS.primary} /></TouchableOpacity>
          </View>
          {recipesLoading ? (
            <Text style={{ textAlign: 'center', marginTop: 40 }}>Loading recipes...</Text>
          ) : (
            <FlatList
              data={recipes}
              keyExtractor={item => item.id}
              renderItem={renderRecipe}
              contentContainerStyle={styles.recipeList}
              ListEmptyComponent={<Text style={styles.empty}>No recipes yet!</Text>}
            />
          )}
        </SafeAreaView>
      </Modal>
      {/* Add/Edit Recipe Modal */}
      <Modal visible={showRecipeModal || !!editingRecipe} animationType="slide">
        <SafeAreaView style={[styles.container, isDark && { backgroundColor: '#000' }]}>
          <TouchableOpacity style={styles.closeBtn} onPress={() => { setShowRecipeModal(false); setRecipeStep(0); setEditingRecipe(null); }}><Ionicons name="close" size={28} color={COLORS.primary} /></TouchableOpacity>
          <ScrollView contentContainerStyle={styles.recipeModalContent}>
            {editingRecipe ? (
              // Edit flow
              <>
                <Text style={styles.stepTitle}>Edit Recipe</Text>
                <TextInput style={styles.input} placeholder="Title" value={editRecipeData.title} onChangeText={t => setEditRecipeData({ ...editRecipeData, title: t })} />
                <TextInput style={styles.input} placeholder="Description" value={editRecipeData.description} onChangeText={t => setEditRecipeData({ ...editRecipeData, description: t })} />
                {/* Ingredients and steps editing can be added here as well */}
                <TouchableOpacity style={styles.nextBtn} onPress={saveEditedRecipe}><Text style={styles.nextBtnText}>Save</Text></TouchableOpacity>
              </>
            ) : (
              renderRecipeStep()
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>
      {/* Edit Folder Modal */}
      <Modal visible={!!editingFolder && !showDeleteConfirm} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Edit Folder</Text>
            <TextInput style={styles.input} placeholder="Folder Name" value={editFolderName} onChangeText={setEditFolderName} />
            <Text style={styles.modalLabel}>Icon</Text>
            <ScrollView contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 12 }}>
              {DEFAULT_ICONS.map(iconObj => (
                <TouchableOpacity
                  key={iconObj.family + '-' + iconObj.name}
                  style={[styles.iconOption, editFolderIcon === iconObj.name && styles.selectedIcon]}
                  onPress={() => setEditFolderIcon(iconObj.name)}
                >
                  {iconObj.family === 'Ionicons' ? (
                    <Ionicons name={iconObj.name} size={28} color={COLORS.primary} />
                  ) : (
                    <MaterialCommunityIcons name={iconObj.name} size={28} color={COLORS.primary} />
                  )}
                </TouchableOpacity>
              ))}
            </ScrollView>
            <Text style={styles.modalLabel}>Color</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginVertical: 8 }}>
              {DEFAULT_COLORS.map(color => (
                <TouchableOpacity
                  key={color}
                  style={[
                    styles.colorOption,
                    { backgroundColor: color },
                    editFolderColor === color && styles.selectedColor,
                  ]}
                  onPress={() => setEditFolderColor(color)}
                />
              ))}
            </View>
            <TouchableOpacity style={styles.saveBtn} onPress={saveEditedFolder}><Text style={styles.saveBtnText}>Save</Text></TouchableOpacity>
            <TouchableOpacity style={styles.cancelBtn} onPress={() => setEditingFolder(null)}><Text style={styles.cancelBtnText}>Cancel</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>
      {/* Delete Confirm Modal */}
      <Modal visible={showDeleteConfirm} animationType="fade" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Delete Folder?</Text>
            <Text style={{ marginBottom: 16 }}>Are you sure you want to delete this folder? This cannot be undone.</Text>
            <TouchableOpacity style={styles.saveBtn} onPress={() => handleDeleteFolder(editingFolder.id)}><Text style={styles.saveBtnText}>Delete</Text></TouchableOpacity>
            <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowDeleteConfirm(false)}><Text style={styles.cancelBtnText}>Cancel</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: SPACING.m },
  title: { fontSize: SIZES.h2, fontWeight: 'bold', color: COLORS.primary },
  addFolderBtn: { flexDirection: 'row', alignItems: 'center' },
  addFolderText: { color: COLORS.primary, fontWeight: 'bold', marginLeft: 6, fontSize: SIZES.body2 },
  folderList: { padding: SPACING.m },
  folderCard: { flex: 1, margin: 8, borderRadius: 16, padding: 20, alignItems: 'center', justifyContent: 'center', minHeight: 120, ...COLORS.SHADOWS?.medium },
  folderName: { fontSize: SIZES.body1, fontWeight: 'bold', color: COLORS.white, marginTop: 8 },
  folderCount: { fontSize: SIZES.body3, color: COLORS.white, marginTop: 2 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.3)', justifyContent: 'center', alignItems: 'center' },
  modalContent: { backgroundColor: COLORS.white, borderRadius: 16, padding: 24, width: '85%' },
  modalTitle: { fontSize: SIZES.h2, fontWeight: 'bold', color: COLORS.primary, marginBottom: 12 },
  modalLabel: { fontSize: SIZES.body2, color: COLORS.text.secondary, marginTop: 8, marginBottom: 4 },
  iconOption: { marginRight: 12, padding: 6, borderRadius: 8 },
  selectedIcon: { backgroundColor: COLORS.background },
  colorRow: { flexDirection: 'row', marginVertical: 8 },
  colorOption: { width: 28, height: 28, borderRadius: 14, marginRight: 10, borderWidth: 2, borderColor: COLORS.white },
  selectedColor: { borderColor: COLORS.primary, borderWidth: 3 },
  saveBtn: { backgroundColor: COLORS.primary, borderRadius: 12, padding: 14, alignItems: 'center', marginTop: 16 },
  saveBtnText: { color: COLORS.white, fontWeight: 'bold', fontSize: SIZES.body1 },
  cancelBtn: { alignItems: 'center', marginTop: 12 },
  cancelBtnText: { color: COLORS.error, fontWeight: 'bold', fontSize: SIZES.body2 },
  folderHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: SPACING.m },
  folderTitle: { fontSize: SIZES.h2, fontWeight: 'bold', color: COLORS.primary },
  recipeList: { padding: SPACING.m },
  recipeCard: { backgroundColor: COLORS.white, borderRadius: 12, padding: 16, marginBottom: 12, ...COLORS.SHADOWS?.small },
  recipeTitle: { fontSize: SIZES.body1, fontWeight: 'bold', color: COLORS.primary },
  recipeDesc: { fontSize: SIZES.body3, color: COLORS.text.secondary, marginTop: 4 },
  recipeTags: { fontSize: SIZES.body3, color: COLORS.secondary, marginTop: 4 },
  closeBtn: { alignSelf: 'flex-end', margin: SPACING.m },
  recipeModalContent: { padding: SPACING.m },
  stepContainer: { marginBottom: 24 },
  stepTitle: { fontSize: SIZES.body1, fontWeight: 'bold', color: COLORS.primary, marginBottom: 8 },
  input: { backgroundColor: COLORS.white, borderRadius: 8, padding: 12, marginBottom: 12, fontSize: SIZES.body2, borderWidth: 1, borderColor: COLORS.lightGray },
  nextBtn: { backgroundColor: COLORS.primary, borderRadius: 12, padding: 14, alignItems: 'center', marginTop: 8 },
  nextBtnText: { color: COLORS.white, fontWeight: 'bold', fontSize: SIZES.body1 },
  addBtn: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  addBtnText: { color: COLORS.primary, fontWeight: 'bold', marginLeft: 6 },
  ingredientRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  empty: { textAlign: 'center', color: COLORS.text.secondary, marginTop: 40, fontSize: SIZES.body2 },
  iconBtn: { padding: 6 },
});

export default MyCookbookScreen; 