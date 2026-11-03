import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, StyleSheet, SafeAreaView, ScrollView, Image, TouchableOpacity, TextInput, useColorScheme, ActivityIndicator } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import Ionicons from '@expo/vector-icons/Ionicons';
import { COLORS, SIZES, SPACING } from '../utils/theme';
import { commentRecipe, BASE_URL } from '../utils/api';
import { useFocusEffect } from '@react-navigation/native';

type Props = NativeStackScreenProps<any>;

// Cache for recipe details to avoid redundant API calls
const recipeCache = new Map();

const RecipeDetailScreen: React.FC<Props> = ({ navigation, route }) => {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const { recipe: initialRecipe, recipeId } = route.params;
  const [recipe, setRecipe] = useState(initialRecipe);
  const [loading, setLoading] = useState(!initialRecipe && !!recipeId);
  const [error, setError] = useState<string | null>(null);
  const [comments, setComments] = useState<{ id: string; text: string; authorName: string; timestamp: string }[]>([]);
  const [commentInput, setCommentInput] = useState('');
  const [commentLoading, setCommentLoading] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [averageRating, setAverageRating] = useState(0);
  const [ratingCount, setRatingCount] = useState(0);
  const [userRating, setUserRating] = useState(0);
  const [ratingLoading, setRatingLoading] = useState(false);
  const [ratingError, setRatingError] = useState<string | null>(null);
  const [imageLoading, setImageLoading] = useState(true);
  const [imageError, setImageError] = useState(false);
  const userId = 'demo-user'; // Replace with real user ID in production

  // Fetch recipe data if not provided
  const fetchRecipe = useCallback(async () => {
    if (initialRecipe || !recipeId) return;
    
    // Check cache first
    if (recipeCache.has(recipeId)) {
      setRecipe(recipeCache.get(recipeId));
      setLoading(false);
      return;
    }
    
    setLoading(true);
    setError(null);
    
    try {
      const response = await fetch(`${BASE_URL}/recipes/${recipeId}`);
      if (!response.ok) throw new Error('Failed to fetch recipe');
      
      const data = await response.json();
      setRecipe(data.recipe);
      
      // Cache the recipe
      recipeCache.set(recipeId, data.recipe);
    } catch (err) {
      console.error('Error fetching recipe:', err);
      setError('Failed to load recipe details');
    } finally {
      setLoading(false);
    }
  }, [recipeId, initialRecipe]);

  // Fetch comments for this recipe
  const fetchComments = useCallback(async () => {
    if (!recipe) return;
    
    try {
      const response = await fetch(`${BASE_URL}/recipes/${recipe.id}/comments`);
      if (!response.ok) return; // Silently fail, comments are non-critical
      
      const data = await response.json();
      setComments(data.comments || []);
    } catch (err) {
      console.error('Error fetching comments:', err);
      // Don't show error to user, comments are non-critical
    }
  }, [recipe]);

  const handleAddComment = async () => {
    if (!commentInput.trim() || !recipe) return;
    
    setCommentLoading(true);
    setCommentError(null);
    
    try {
      const res = await commentRecipe(recipe.id, commentInput.trim());
      
      // Optimistically add comment to UI
      const newComment = { 
        id: res.commentId || Date.now().toString(), 
        text: commentInput.trim(), 
        authorName: 'You',
        timestamp: new Date().toISOString()
      };
      
      setComments(prev => [newComment, ...prev]);
      setCommentInput('');
    } catch (err) {
      setCommentError('Failed to post comment. Please try again.');
    } finally {
      setCommentLoading(false);
    }
  };

  const fetchRatings = useCallback(async () => {
    if (!recipe) return;
    
    try {
      const res = await fetch(`${BASE_URL}/recipes/${recipe.id}/ratings`);
      if (!res.ok) return; // Silently fail
      
      const data = await res.json();
      setAverageRating(data.average || 0);
      setRatingCount(data.count || 0);
      
      // Find user's rating if it exists
      const userRatingData = data.ratings?.find(r => r.userId === userId);
      setUserRating(userRatingData ? userRatingData.rating : 0);
    } catch (e) {
      console.error('Error fetching ratings:', e);
      // Don't show error to user, ratings are non-critical
    }
  }, [recipe]);

  const handleRate = async (value) => {
    if (!recipe) return;
    
    // Optimistically update UI
    setUserRating(value);
    
    setRatingLoading(true);
    setRatingError(null);
    
    try {
      await fetch(`${BASE_URL}/recipes/${recipe.id}/rate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, rating: value }),
      });
      
      // Refresh ratings after successful submission
      fetchRatings();
    } catch (e) {
      console.error('Error submitting rating:', e);
      setRatingError('Failed to submit rating. Please try again.');
      
      // Rollback optimistic update on error
      fetchRatings();
    } finally {
      setRatingLoading(false);
    }
  };

  // Load data when screen is focused
  useFocusEffect(
    useCallback(() => {
      fetchRecipe();
    fetchRatings();
      fetchComments();
    }, [fetchRecipe, fetchRatings, fetchComments])
  );

  const startCookAlong = () => {
    const sessionId = `cook-along-${Date.now()}`;
    navigation.navigate('LiveCookingSession', {
      sessionId,
      recipe,
      isHost: true
    });
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, isDark && styles.containerDark]}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={[styles.loadingText, isDark && styles.loadingTextDark]}>
            Loading recipe...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (error || !recipe) {
    return (
      <SafeAreaView style={[styles.container, isDark && styles.containerDark]}>
        <View style={styles.errorContainer}>
          <Text style={[styles.errorText, isDark && styles.errorTextDark]}>
            {error || 'No recipe found.'}
          </Text>
          <TouchableOpacity 
            style={styles.retryButton} 
            onPress={fetchRecipe}
          >
            <Text style={styles.retryButtonText}>Try Again</Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={styles.backButton} 
            onPress={() => navigation.goBack()}
          >
            <Ionicons name="arrow-back" size={24} color={isDark ? COLORS.white : COLORS.text.primary} />
        </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, isDark && styles.containerDark]}>
      <ScrollView showsVerticalScrollIndicator={false}>
        <TouchableOpacity 
          style={styles.backButton} 
          onPress={() => navigation.goBack()}
        >
          <Ionicons name="arrow-back" size={24} color={isDark ? COLORS.white : COLORS.text.primary} />
        </TouchableOpacity>
        
        <View style={styles.imageContainer}>
          {imageLoading && (
            <View style={styles.imagePlaceholder}>
              <ActivityIndicator size="large" color={COLORS.primary} />
            </View>
          )}
          {imageError ? (
            <View style={styles.imagePlaceholder}>
              <Ionicons name="image-outline" size={48} color={COLORS.gray} />
              <Text style={styles.imageErrorText}>Image unavailable</Text>
            </View>
          ) : (
            <Image 
              source={{ 
                uri: recipe.coverImage || recipe.image,
                cache: 'force-cache' 
              }} 
              style={styles.image}
              onLoad={() => setImageLoading(false)}
              onError={() => {
                setImageLoading(false);
                setImageError(true);
              }}
            />
        )}
        </View>
        
        <View style={styles.content}>
          <Text style={[styles.title, isDark && styles.titleDark]}>{recipe.title}</Text>
          <Text style={[styles.author, isDark && styles.authorDark]}>By {recipe.authorName}</Text>
          <Text style={[styles.description, isDark && styles.descriptionDark]}>{recipe.description}</Text>
          
          {/* Rating Section */}
          <View style={styles.ratingContainer}>
            {[1,2,3,4,5].map(star => (
              <TouchableOpacity 
                key={star} 
                onPress={() => handleRate(star)} 
                disabled={ratingLoading}
                style={styles.starButton}
              >
                <Ionicons
                  name={userRating >= star ? 'star' : 'star-outline'}
                  size={24}
                  color={userRating >= star ? COLORS.primary : COLORS.gray}
                />
              </TouchableOpacity>
            ))}
            <Text style={styles.ratingText}>
              {averageRating.toFixed(1)} ({ratingCount})
            </Text>
          </View>
          {ratingError && <Text style={styles.errorMessage}>{ratingError}</Text>}
          
          {/* Recipe Info Section */}
          <View style={styles.metaRow}>
            {recipe.prep_time && (
              <View style={styles.metaBadge}>
                <Ionicons name="time-outline" size={16} color={COLORS.primary} />
                <Text style={styles.meta}>Prep: {recipe.prep_time}</Text>
              </View>
            )}
            {recipe.cook_time && (
              <View style={styles.metaBadge}>
                <Ionicons name="flame-outline" size={16} color={COLORS.primary} />
                <Text style={styles.meta}>Cook: {recipe.cook_time}</Text>
              </View>
            )}
            {recipe.total_time && (
              <View style={styles.metaBadge}>
                <Ionicons name="hourglass-outline" size={16} color={COLORS.primary} />
                <Text style={styles.meta}>Total: {recipe.total_time}</Text>
              </View>
            )}
            {recipe.servings && (
              <View style={styles.metaBadge}>
                <Ionicons name="people-outline" size={16} color={COLORS.primary} />
                <Text style={styles.meta}>{recipe.servings}</Text>
              </View>
            )}
            <TouchableOpacity 
              style={styles.metaBadge}
              onPress={() => navigation.navigate('Nutrition', { recipe })}
            >
              <Ionicons name="nutrition-outline" size={16} color={COLORS.primary} />
              <Text style={styles.meta}>Nutrition</Text>
            </TouchableOpacity>
          </View>
          
          {/* Ingredients Section */}
          <Text style={[styles.sectionTitle, isDark && styles.sectionTitleDark]}>Ingredients</Text>
          {recipe.ingredients && recipe.ingredients.map((ing, idx) => (
            <View key={idx} style={styles.ingredientRow}>
              <Ionicons name="checkmark-circle-outline" size={20} color={COLORS.primary} />
              <Text style={[styles.ingredient, isDark && styles.ingredientDark]}>
                {ing.quantity || ing.amount} {ing.unit} {ing.name}
              {ing.optional ? ' (optional)' : ''}
              {ing.substitution ? ` (sub: ${ing.substitution})` : ''}
            </Text>
            </View>
          ))}
          
          {/* Steps Section */}
          <Text style={[styles.sectionTitle, isDark && styles.sectionTitleDark]}>Steps</Text>
          {recipe.steps && recipe.steps.map((step, idx) => (
            <View key={idx} style={styles.stepContainer}>
              <View style={styles.stepNumber}>
                <Text style={styles.stepNumberText}>{idx + 1}</Text>
              </View>
              <Text style={[styles.step, isDark && styles.stepDark]}>
                {typeof step === 'string' ? step : step.description}
              </Text>
            </View>
          ))}
          
          {/* Tips Section */}
          {recipe.tips && recipe.tips.length > 0 && (
            <>
              <Text style={[styles.sectionTitle, isDark && styles.sectionTitleDark]}>Tips</Text>
              {recipe.tips.map((tip, idx) => (
                <View key={idx} style={styles.tipContainer}>
                  <Ionicons name="bulb-outline" size={20} color={COLORS.primary} />
                  <Text style={[styles.tip, isDark && styles.tipDark]}>{tip}</Text>
                </View>
              ))}
            </>
          )}
          
          {/* Comments Section */}
          <Text style={[styles.sectionTitle, isDark && styles.sectionTitleDark]}>Comments</Text>
          {comments.length === 0 ? (
            <Text style={[styles.noComments, isDark && styles.noCommentsDark]}>
              No comments yet. Be the first!
            </Text>
          ) : (
            comments.map((c) => (
              <View key={c.id} style={styles.commentContainer}>
                <Text style={[styles.comment, isDark && styles.commentDark]}>
                  <Text style={[styles.authorName, isDark && styles.authorNameDark]}>
                    {c.authorName}:
                  </Text> {c.text}
                </Text>
                {c.timestamp && (
                  <Text style={styles.commentTime}>
                    {new Date(c.timestamp).toLocaleDateString()}
                  </Text>
                )}
              </View>
            ))
          )}
          
          {/* Add Comment */}
          <View style={styles.addCommentContainer}>
            <TextInput
              style={[styles.commentInput, isDark && styles.commentInputDark]}
              placeholder="Add a comment..."
              placeholderTextColor={isDark ? '#888' : '#aaa'}
              value={commentInput}
              onChangeText={setCommentInput}
              editable={!commentLoading}
              multiline
            />
            <TouchableOpacity 
              style={[
                styles.postButton, 
                isDark && styles.postButtonDark,
                (!commentInput.trim() || commentLoading) && styles.postButtonDisabled
              ]} 
              onPress={handleAddComment} 
              disabled={commentLoading || !commentInput.trim()}
            >
              {commentLoading ? (
                <ActivityIndicator size="small" color={COLORS.white} />
              ) : (
                <Text style={[styles.postButtonText, isDark && styles.postButtonTextDark]}>
                  Post
                </Text>
              )}
            </TouchableOpacity>
          </View>
          
          {commentError && (
            <Text style={styles.errorMessage}>{commentError}</Text>
          )}
          
          {/* Action Buttons Section */}
          <View style={styles.actionButtonsContainer}>
            {/* Cooking Mode Button */}
            <TouchableOpacity 
              style={[styles.cookingModeBtn, isDark && styles.cookingModeBtnDark]} 
              onPress={() => navigation.navigate('CookingMode', { recipe })}
            >
              <Ionicons name="timer-outline" size={20} color={COLORS.white} style={styles.cookingModeIcon} />
              <Text style={[styles.cookingModeBtnText, isDark && styles.cookingModeBtnTextDark]}>
                Start Cooking Mode
              </Text>
            </TouchableOpacity>
            
            {/* Live Cooking Session Button */}
            <TouchableOpacity 
              style={[styles.liveCookingBtn, isDark && styles.liveCookingBtnDark]} 
              onPress={() => navigation.navigate('LiveCookingSession', { 
                sessionId: `recipe-${recipe.id}-${Date.now()}`,
                recipe 
              })}
            >
              <Ionicons name="people-outline" size={20} color={COLORS.white} style={styles.cookingModeIcon} />
              <Text style={[styles.cookingModeBtnText, isDark && styles.cookingModeBtnTextDark]}>
                Cook Together
              </Text>
            </TouchableOpacity>
            
            {/* Nutrition Facts Button */}
            <TouchableOpacity 
              style={[styles.nutritionBtn, isDark && styles.nutritionBtnDark]} 
              onPress={() => navigation.navigate('Nutrition', { recipe })}
            >
              <Ionicons name="nutrition-outline" size={20} color={COLORS.white} style={styles.cookingModeIcon} />
              <Text style={[styles.cookingModeBtnText, isDark && styles.cookingModeBtnTextDark]}>
                Nutrition Facts
              </Text>
            </TouchableOpacity>
          </View>
          
          {/* Cook-Along Button */}
          <TouchableOpacity 
            style={styles.cookAlongButton}
            onPress={startCookAlong}
          >
            <Ionicons name="videocam" size={24} color={COLORS.white} />
            <Text style={styles.cookAlongText}>Start Cook-Along</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { 
    flex: 1, 
    backgroundColor: COLORS.background 
  },
  containerDark: { 
    backgroundColor: '#111' 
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
  loadingTextDark: {
    color: COLORS.text.light,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.l,
  },
  errorText: {
    fontSize: SIZES.body1,
    color: COLORS.text.secondary,
    textAlign: 'center',
    marginBottom: 20,
  },
  errorTextDark: {
    color: COLORS.text.light,
  },
  retryButton: {
    backgroundColor: COLORS.primary,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
    marginBottom: 16,
  },
  retryButtonText: {
    color: COLORS.white,
    fontWeight: 'bold',
  },
  content: { 
    padding: SPACING.l 
  },
  imageContainer: {
    width: '100%',
    height: 240,
    position: 'relative',
  },
  image: { 
    width: '100%', 
    height: 240, 
    resizeMode: 'cover',
  },
  imagePlaceholder: {
    width: '100%',
    height: 240,
    backgroundColor: COLORS.lightGray,
    justifyContent: 'center',
    alignItems: 'center',
  },
  imageErrorText: {
    marginTop: 8,
    color: COLORS.text.secondary,
  },
  title: { 
    fontSize: SIZES.h2, 
    fontWeight: 'bold', 
    color: COLORS.text.primary, 
    marginBottom: 8, 
    textAlign: 'center' 
  },
  titleDark: { 
    color: COLORS.white 
  },
  author: { 
    fontSize: SIZES.body3, 
    color: COLORS.text.secondary, 
    marginBottom: 16, 
    textAlign: 'center' 
  },
  authorDark: { 
    color: COLORS.text.light 
  },
  description: { 
    fontSize: SIZES.body2, 
    color: COLORS.text.secondary, 
    marginBottom: 16, 
    textAlign: 'center' 
  },
  descriptionDark: { 
    color: COLORS.text.light 
  },
  ratingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  starButton: {
    padding: 4,
  },
  ratingText: {
    marginLeft: 8,
    color: COLORS.text.secondary,
    fontSize: SIZES.body3,
  },
  metaRow: { 
    flexDirection: 'row', 
    flexWrap: 'wrap', 
    justifyContent: 'center', 
    marginBottom: 16 
  },
  metaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.lightGray,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    margin: 4,
  },
  meta: { 
    color: COLORS.primary, 
    fontSize: SIZES.body3,
    marginLeft: 4,
  },
  sectionTitle: { 
    fontSize: SIZES.h3, 
    fontWeight: 'bold', 
    marginTop: 20, 
    marginBottom: 12, 
    color: COLORS.text.primary 
  },
  sectionTitleDark: { 
    color: COLORS.white 
  },
  ingredientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  ingredient: { 
    fontSize: SIZES.body3, 
    color: COLORS.text.primary, 
    marginLeft: 8,
    flex: 1,
  },
  ingredientDark: { 
    color: COLORS.text.light 
  },
  stepContainer: {
    flexDirection: 'row',
    marginBottom: 12,
  },
  stepNumber: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
    marginTop: 2,
  },
  stepNumberText: {
    color: COLORS.white,
    fontSize: SIZES.body3,
    fontWeight: 'bold',
  },
  step: { 
    fontSize: SIZES.body3, 
    color: COLORS.text.secondary,
    flex: 1,
    lineHeight: 22,
  },
  stepDark: { 
    color: COLORS.text.light 
  },
  tipContainer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  tip: { 
    fontSize: SIZES.body3, 
    color: COLORS.text.secondary,
    marginLeft: 8,
    flex: 1,
  },
  tipDark: { 
    color: COLORS.secondary 
  },
  commentContainer: {
    marginBottom: 12,
    padding: 12,
    backgroundColor: isDark => isDark ? '#222' : '#f8f8f8',
    borderRadius: 8,
  },
  noComments: { 
    color: COLORS.text.secondary, 
    marginBottom: 16,
    fontStyle: 'italic',
  },
  noCommentsDark: { 
    color: COLORS.text.light 
  },
  comment: { 
    color: COLORS.text.primary, 
    marginBottom: 4,
    fontSize: SIZES.body3,
  },
  commentDark: { 
    color: COLORS.text.light 
  },
  commentTime: {
    fontSize: SIZES.caption,
    color: COLORS.text.tertiary,
    marginTop: 4,
  },
  authorName: { 
    fontWeight: 'bold' 
  },
  authorNameDark: { 
    color: COLORS.text.light 
  },
  addCommentContainer: {
    flexDirection: 'row',
    marginTop: 8,
    alignItems: 'flex-start',
  },
  commentInput: { 
    flex: 1, 
    backgroundColor: COLORS.white, 
    borderRadius: 8, 
    padding: 12, 
    borderWidth: 1, 
    borderColor: COLORS.lightGray,
    minHeight: 48,
  },
  commentInputDark: { 
    backgroundColor: '#333', 
    borderColor: '#555' 
  },
  postButton: { 
    marginLeft: 8, 
    backgroundColor: COLORS.primary, 
    borderRadius: 8, 
    padding: 12, 
    justifyContent: 'center', 
    alignItems: 'center',
    height: 48,
  },
  postButtonDark: { 
    backgroundColor: '#555' 
  },
  postButtonDisabled: {
    backgroundColor: COLORS.gray,
  },
  postButtonText: { 
    color: COLORS.white, 
    fontWeight: 'bold' 
  },
  postButtonTextDark: { 
    color: COLORS.text.light 
  },
  errorMessage: { 
    color: 'red', 
    marginTop: 4,
    fontSize: SIZES.body3,
  },
  actionButtonsContainer: {
    marginTop: 24,
    gap: 12,
  },
  cookingModeBtn: { 
    flexDirection: 'row',
    backgroundColor: COLORS.primary, 
    borderRadius: 12, 
    padding: 16, 
    alignItems: 'center',
    justifyContent: 'center',
  },
  cookingModeBtnDark: { 
    backgroundColor: '#555' 
  },
  nutritionBtn: {
    flexDirection: 'row',
    backgroundColor: COLORS.tertiary,
    borderRadius: 12, 
    padding: 16, 
    alignItems: 'center',
    justifyContent: 'center',
  },
  nutritionBtnDark: {
    backgroundColor: '#444',
  },
  cookingModeIcon: {
    marginRight: 8,
  },
  cookingModeBtnText: { 
    color: COLORS.white, 
    fontWeight: 'bold', 
    fontSize: SIZES.body1 
  },
  cookingModeBtnTextDark: { 
    color: COLORS.text.light 
  },
  backButton: { 
    position: 'absolute', 
    top: 16, 
    left: 16, 
    zIndex: 10,
    backgroundColor: 'rgba(255,255,255,0.8)', 
    borderRadius: 20, 
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  liveCookingBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.secondary,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    marginVertical: 8,
  },
  liveCookingBtnDark: {
    backgroundColor: COLORS.secondaryDark,
  },
  cookAlongButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
    padding: SPACING.m,
    borderRadius: 12,
    marginHorizontal: SPACING.m,
    marginVertical: SPACING.s,
  },
  cookAlongText: {
    color: COLORS.white,
    fontSize: SIZES.body2,
    fontWeight: 'bold',
    marginLeft: SPACING.s,
  },
});

export default RecipeDetailScreen; 