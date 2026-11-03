import React, { useState, memo } from 'react';
import { 
  View, 
  Text, 
  Image, 
  StyleSheet, 
  TouchableOpacity, 
  ImageBackground,
  Dimensions,
  ActivityIndicator
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Recipe } from '../../types';
import { COLORS, SIZES, SHADOWS, SPACING } from '../../utils/theme';
import { LinearGradient } from 'expo-linear-gradient';
import { likeRecipe } from '../../utils/api';
import SkeletonPlaceholder from 'react-native-skeleton-placeholder';

const { width } = Dimensions.get('window');

interface RecipeCardProps {
  recipe: Recipe;
  variant?: 'default' | 'horizontal' | 'featured' | 'compact';
  onPress: () => void;
  onLike?: () => void;
  onSave?: () => void;
}

const RecipeCard = memo(({ recipe, variant = 'default', onPress, onLike, onSave }: RecipeCardProps) => {
  if (!recipe) return null;

  const isHorizontal = variant === 'horizontal';
  const isFeatured = variant === 'featured';
  const isCompact = variant === 'compact';

  const [liked, setLiked] = React.useState(recipe.likes > 0);
  const [likesCount, setLikesCount] = React.useState(recipe.likes);
  const [saved, setSaved] = React.useState(recipe.saved);
  const [imageLoading, setImageLoading] = useState(true);
  const [imageError, setImageError] = useState(false);

  const handleLike = async () => {
    setLiked(!liked);
    setLikesCount(liked ? likesCount - 1 : likesCount + 1);
    if (onLike) onLike();
  };

  const handleSave = async () => {
    setSaved(!saved);
    if (onSave) onSave();
  };

  const renderRecipeMeta = () => (
    <View style={styles.metaContainer}>
      <View style={styles.metaItem}>
        <Ionicons name="time-outline" size={16} color={isFeatured ? COLORS.white : COLORS.gray} />
        <Text style={[styles.metaText, isFeatured && styles.metaTextFeatured]}>
          {recipe.duration} min
        </Text>
      </View>
      <View style={styles.metaDot} />
      <View style={styles.metaItem}>
        <Ionicons name="flame-outline" size={16} color={isFeatured ? COLORS.white : COLORS.gray} />
        <Text style={[styles.metaText, isFeatured && styles.metaTextFeatured]}>
          {recipe.calories} cal
        </Text>
      </View>
      <View style={styles.metaDot} />
      <View style={styles.metaItem}>
        <Text 
          style={[
            styles.difficultyText, 
            isFeatured ? styles.difficultyTextFeatured : getDifficultyColor(recipe.difficulty)
          ]}
        >
          {recipe.difficulty}
        </Text>
      </View>
    </View>
  );

  const getDifficultyColor = (difficulty: 'easy' | 'medium' | 'hard') => {
    switch (difficulty) {
      case 'easy':
        return { color: COLORS.tertiary };
      case 'medium':
        return { color: COLORS.accent };
      case 'hard':
        return { color: COLORS.error };
      default:
        return { color: COLORS.gray };
    }
  };

  // Default card layout
  if (variant === 'default') {
    return (
      <TouchableOpacity 
        style={[styles.container, styles.defaultCard]} 
        onPress={onPress}
        activeOpacity={0.8}
      >
        <View style={styles.imageContainer}>
          {imageLoading && (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="small" color={COLORS.primary} />
            </View>
          )}
          
          <Image 
            source={{ 
              uri: imageError ? 'https://picsum.photos/600/400' : (recipe.coverImage || 'https://picsum.photos/600/400'),
              cache: 'force-cache', // Cache images for better performance
            }}
            style={styles.defaultImage}
            onLoad={() => setImageLoading(false)}
            onError={() => {
              setImageLoading(false);
              setImageError(true);
            }}
          />
          
          <LinearGradient
            colors={['transparent', 'rgba(0,0,0,0.7)']}
            style={styles.gradient}
          />
        </View>
        <View style={styles.defaultContent}>
          {/* Author info */}
          <View style={styles.authorContainer}>
            <Image 
              source={{ uri: recipe.authorAvatar }} 
              style={styles.authorAvatar} 
            />
            <Text style={styles.authorName}>{recipe.authorName}</Text>
          </View>
          
          {/* Title */}
          <Text style={styles.title} numberOfLines={2}>
            {recipe.title}
          </Text>
          
          {/* Meta info */}
          {renderRecipeMeta()}
          
          {/* Actions */}
          <View style={styles.actionsContainer}>
            <TouchableOpacity 
              style={styles.actionButton} 
              onPress={handleLike}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons 
                name={liked ? "heart" : "heart-outline"} 
                size={22} 
                color={liked ? COLORS.primary : COLORS.gray} 
              />
              <Text style={styles.actionText}>{likesCount}</Text>
            </TouchableOpacity>
            
            <TouchableOpacity 
              style={styles.actionButton} 
              onPress={handleSave}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons 
                name={saved ? "bookmark" : "bookmark-outline"} 
                size={22} 
                color={saved ? COLORS.primary : COLORS.gray} 
              />
            </TouchableOpacity>
          </View>
        </View>
      </TouchableOpacity>
    );
  }
  
  // Horizontal card layout
  if (variant === 'horizontal') {
    return (
      <TouchableOpacity 
        style={[styles.container, styles.horizontalCard]} 
        onPress={onPress}
        activeOpacity={0.8}
      >
        <Image 
          source={{ uri: recipe.coverImage }} 
          style={styles.horizontalImage} 
          resizeMode="cover"
        />
        <View style={styles.horizontalContent}>
          <Text style={styles.horizontalTitle} numberOfLines={2}>
            {recipe.title}
          </Text>
          
          <Text style={styles.authorName} numberOfLines={1}>
            by {recipe.authorName}
          </Text>
          
          {renderRecipeMeta()}
          
          <View style={styles.tagsContainer}>
            {recipe.tags.slice(0, 2).map((tag, index) => (
              <View key={index} style={styles.tag}>
                <Text style={styles.tagText}>#{tag}</Text>
              </View>
            ))}
          </View>
        </View>
      </TouchableOpacity>
    );
  }
  
  // Featured card layout
  return (
    <TouchableOpacity 
      style={[styles.container, styles.featuredCard]} 
      onPress={onPress}
      activeOpacity={0.8}
    >
      <ImageBackground 
        source={{ uri: recipe.coverImage }} 
        style={styles.featuredImage}
        resizeMode="cover"
      >
        <LinearGradient
          colors={['transparent', 'rgba(0,0,0,0.8)']}
          style={styles.gradient}
        >
          <View style={styles.featuredContent}>
            <View style={styles.featuredAuthor}>
              <Image 
                source={{ uri: recipe.authorAvatar }} 
                style={styles.featuredAuthorAvatar} 
              />
              <Text style={styles.featuredAuthorName}>{recipe.authorName}</Text>
            </View>
            
            <Text style={styles.featuredTitle}>{recipe.title}</Text>
            
            {renderRecipeMeta()}
            
            <View style={styles.featuredActions}>
              <TouchableOpacity 
                style={styles.featuredActionButton} 
                onPress={handleLike}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons 
                  name={liked ? "heart" : "heart-outline"} 
                  size={24} 
                  color={liked ? COLORS.primary : COLORS.white} 
                />
                <Text style={styles.featuredActionText}>{likesCount}</Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={styles.featuredActionButton} 
                onPress={handleSave}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons 
                  name={saved ? "bookmark" : "bookmark-outline"} 
                  size={24} 
                  color={saved ? COLORS.primary : COLORS.white} 
                />
              </TouchableOpacity>
            </View>
          </View>
        </LinearGradient>
      </ImageBackground>
    </TouchableOpacity>
  );
});

export const RecipeCardSkeleton = memo(() => (
  <View style={styles.skeletonContainer}>
    <View style={styles.skeletonImage} />
    <View style={styles.skeletonContent}>
      <View style={styles.skeletonTitle} />
      <View style={styles.skeletonMeta} />
      <View style={styles.skeletonActions} />
    </View>
  </View>
));

const styles = StyleSheet.create({
  container: {
    borderRadius: 16,
    backgroundColor: COLORS.white,
    ...SHADOWS.medium,
  },
  // Default card styles
  defaultCard: {
    width: width * 0.65,
    height: 320,
    marginRight: 16,
  },
  defaultImage: {
    width: '100%',
    height: 180,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  defaultContent: {
    padding: SPACING.m,
  },
  // Horizontal card styles
  horizontalCard: {
    flexDirection: 'row',
    width: '100%',
    height: 120,
    marginBottom: 16,
  },
  horizontalImage: {
    width: 120,
    height: '100%',
    borderTopLeftRadius: 16,
    borderBottomLeftRadius: 16,
  },
  horizontalContent: {
    flex: 1,
    padding: SPACING.m,
    justifyContent: 'space-between',
  },
  horizontalTitle: {
    fontSize: SIZES.body2,
    fontWeight: 'bold',
    color: COLORS.text.primary,
    marginBottom: 4,
  },
  // Featured card styles
  featuredCard: {
    width: '100%',
    height: 300,
    marginBottom: 24,
  },
  featuredImage: {
    width: '100%',
    height: '100%',
    borderRadius: 16,
    overflow: 'hidden',
  },
  gradient: {
    flex: 1,
    justifyContent: 'flex-end',
    borderRadius: 16,
  },
  featuredContent: {
    padding: SPACING.m,
  },
  featuredAuthor: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  featuredAuthorAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    marginRight: 8,
  },
  featuredAuthorName: {
    fontSize: SIZES.body3,
    color: COLORS.white,
    opacity: 0.9,
  },
  featuredTitle: {
    fontSize: SIZES.h2,
    fontWeight: 'bold',
    color: COLORS.white,
    marginBottom: 8,
  },
  featuredActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 16,
  },
  featuredActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  featuredActionText: {
    marginLeft: 6,
    fontSize: SIZES.body3,
    color: COLORS.white,
  },
  // Common styles
  title: {
    fontSize: SIZES.body1,
    fontWeight: 'bold',
    color: COLORS.text.primary,
    marginBottom: 8,
  },
  authorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  authorAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    marginRight: 8,
  },
  authorName: {
    fontSize: SIZES.body3,
    color: COLORS.text.tertiary,
  },
  metaContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 8,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  metaText: {
    fontSize: SIZES.body4,
    color: COLORS.text.tertiary,
    marginLeft: 4,
  },
  metaTextFeatured: {
    color: COLORS.white,
  },
  metaDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.lightGray,
    marginHorizontal: 8,
  },
  difficultyText: {
    fontSize: SIZES.body4,
    fontWeight: 'bold',
    textTransform: 'capitalize',
  },
  difficultyTextFeatured: {
    color: COLORS.white,
  },
  actionsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionText: {
    marginLeft: 6,
    fontSize: SIZES.body3,
    color: COLORS.text.tertiary,
  },
  tagsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  tag: {
    backgroundColor: COLORS.background,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    marginRight: 8,
    marginTop: 4,
  },
  tagText: {
    fontSize: SIZES.body4,
    color: COLORS.text.tertiary,
  },
  imageContainer: {
    width: '100%',
    height: '65%',
    position: 'relative',
  },
  loadingContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 5,
    backgroundColor: COLORS.lightGray,
  },
  image: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  skeletonContainer: {
    width: 220,
    height: 280,
    borderRadius: 16,
    marginRight: SPACING.m,
    marginBottom: SPACING.m,
    overflow: 'hidden',
    backgroundColor: COLORS.white,
    ...SHADOWS.small,
  },
  skeletonImage: {
    width: '100%',
    height: '65%',
    backgroundColor: COLORS.lightGray,
  },
  skeletonContent: {
    padding: SPACING.m,
  },
  skeletonTitle: {
    width: '80%',
    height: 16,
    backgroundColor: COLORS.lightGray,
    marginBottom: 8,
    borderRadius: 4,
  },
  skeletonMeta: {
    width: '60%',
    height: 12,
    backgroundColor: COLORS.lightGray,
    marginBottom: 12,
    borderRadius: 4,
  },
  skeletonActions: {
    width: '30%',
    height: 12,
    backgroundColor: COLORS.lightGray,
    alignSelf: 'flex-end',
    borderRadius: 4,
  },
  statusBadge: {
    fontSize: SIZES.body4,
    fontWeight: 'bold',
    color: COLORS.white,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
});

export default RecipeCard; 