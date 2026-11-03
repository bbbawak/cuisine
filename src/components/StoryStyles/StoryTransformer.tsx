import React from 'react';
import { View, Text, Image, StyleSheet, Dimensions, ScrollView } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { COLORS, SIZES, SPACING } from '../../utils/theme';

const { width } = Dimensions.get('window');

interface StoryTransformerProps {
  style: 'journey' | 'finale' | 'timelapse' | 'tips' | 'story' | 'challenge';
  recipe: {
    title: string;
    steps: Array<{
      id: string;
      description: string;
      image?: string;
    }>;
    cookTime?: number;
    difficulty?: string;
  };
  notes: { [key: string]: string };
  userPhotos?: string[];  // User's own photos taken during cooking
  challenges?: string[];  // Any challenges faced
  modifications?: string[];  // Personal recipe modifications
  cookingTime?: number;  // Actual time taken by user
}

export const StoryTransformer: React.FC<StoryTransformerProps> = ({ 
  style, 
  recipe, 
  notes,
  userPhotos = [],
  challenges = [],
  modifications = [],
  cookingTime
}) => {
  const renderJourneyStyle = () => (
    <View style={styles.journeyContainer}>
      <Text style={styles.journeyTitle}>My Cooking Journey 👨‍🍳</Text>
      <View style={styles.timelineContainer}>
        {recipe.steps.map((step, index) => (
          <View key={step.id} style={styles.timelineStep}>
            <View style={styles.timelineDot} />
            <View style={styles.timelineContent}>
              {step.image && (
                <Image source={{ uri: step.image }} style={styles.stepImage} />
              )}
              <Text style={styles.stepNumber}>Step {index + 1}</Text>
              <Text style={styles.stepDescription}>{step.description}</Text>
              {notes[step.id] && (
                <View style={styles.noteBox}>
                  <Ionicons name="chatbox-outline" size={16} color={COLORS.primary} />
                  <Text style={styles.noteText}>{notes[step.id]}</Text>
                </View>
              )}
            </View>
          </View>
        ))}
      </View>
    </View>
  );

  const renderFinaleStyle = () => (
    <View style={styles.finaleContainer}>
      <View style={styles.finaleHeader}>
        <Text style={styles.finaleTitle}>Just Cooked This! 🎉</Text>
        <Text style={styles.recipeTitle}>{recipe.title}</Text>
      </View>
      {recipe.steps[recipe.steps.length - 1]?.image && (
        <Image 
          source={{ uri: recipe.steps[recipe.steps.length - 1].image }} 
          style={styles.finaleImage}
        />
      )}
      <View style={styles.statsContainer}>
        {recipe.cookTime && (
          <View style={styles.statItem}>
            <Ionicons name="time-outline" size={24} color={COLORS.primary} />
            <Text style={styles.statText}>{recipe.cookTime} mins</Text>
          </View>
        )}
        {recipe.difficulty && (
          <View style={styles.statItem}>
            <Ionicons name="stats-chart-outline" size={24} color={COLORS.primary} />
            <Text style={styles.statText}>{recipe.difficulty}</Text>
          </View>
        )}
      </View>
    </View>
  );

  const renderTimelapseStyle = () => (
    <View style={styles.timelapseContainer}>
      <Text style={styles.timelapseTitle}>Watch The Magic Happen ✨</Text>
      <View style={styles.transformationContainer}>
        {/* First and last step for dramatic before/after */}
        <View style={styles.beforeAfterContainer}>
          {recipe.steps[0]?.image && (
            <View style={styles.beforeContainer}>
              <Image source={{ uri: recipe.steps[0].image }} style={styles.beforeImage} />
              <Text style={styles.beforeAfterLabel}>Before</Text>
            </View>
          )}
          {recipe.steps[recipe.steps.length - 1]?.image && (
            <View style={styles.afterContainer}>
              <Image 
                source={{ uri: recipe.steps[recipe.steps.length - 1].image }} 
                style={styles.afterImage}
              />
              <Text style={styles.beforeAfterLabel}>After</Text>
            </View>
          )}
        </View>
        <View style={styles.transformationArrow}>
          <Ionicons name="arrow-forward" size={32} color={COLORS.primary} />
        </View>
      </View>
    </View>
  );

  const renderTipsStyle = () => {
    const tips = Object.values(notes).filter(
      note => note.toLowerCase().includes('tip') || 
              note.toLowerCase().includes('trick') || 
              note.toLowerCase().includes('hint')
    );

    return (
      <View style={styles.tipsContainer}>
        <Text style={styles.tipsTitle}>Cooking Tips & Tricks 💡</Text>
        {recipe.steps[recipe.steps.length - 1]?.image && (
          <Image 
            source={{ uri: recipe.steps[recipe.steps.length - 1].image }} 
            style={styles.tipsImage}
          />
        )}
        <View style={styles.tipsContent}>
          {tips.length > 0 ? (
            tips.map((tip, index) => (
              <View key={index} style={styles.tipItem}>
                <Ionicons name="bulb-outline" size={20} color={COLORS.primary} />
                <Text style={styles.tipText}>{tip}</Text>
              </View>
            ))
          ) : (
            <Text style={styles.noTipsText}>
              No specific tips recorded. Remember to add notes with "tip" or "trick" to share your insights!
            </Text>
          )}
        </View>
      </View>
    );
  };

  const renderStoryStyle = () => (
    <View style={styles.storyContainer}>
      <Text style={styles.storyTitle}>My Cooking Story 📖</Text>
      
      {/* Personal Touch Section */}
      <View style={styles.personalSection}>
        <Text style={styles.sectionTitle}>My Personal Touch</Text>
        {modifications.length > 0 ? (
          modifications.map((mod, idx) => (
            <View key={idx} style={styles.modificationItem}>
              <Ionicons name="color-wand-outline" size={20} color={COLORS.primary} />
              <Text style={styles.modificationText}>{mod}</Text>
            </View>
          ))
        ) : (
          <Text style={styles.encouragementText}>
            Next time, try adding your own twist to make this recipe uniquely yours!
          </Text>
        )}
      </View>

      {/* Real Experience Section */}
      <View style={styles.experienceSection}>
        <Text style={styles.sectionTitle}>Real Experience</Text>
        {challenges.length > 0 && (
          <View style={styles.challengesBox}>
            <Text style={styles.challengeTitle}>Challenges I Overcame:</Text>
            {challenges.map((challenge, idx) => (
              <View key={idx} style={styles.challengeItem}>
                <Ionicons name="trophy-outline" size={20} color={COLORS.primary} />
                <Text style={styles.challengeText}>{challenge}</Text>
              </View>
            ))}
          </View>
        )}
        
        {/* Time Comparison */}
        {cookingTime && recipe.cookTime && (
          <View style={styles.timeComparisonBox}>
            <Text style={styles.timeTitle}>My Cooking Journey:</Text>
            <View style={styles.timeRow}>
              <View style={styles.timeItem}>
                <Ionicons name="time-outline" size={24} color={COLORS.primary} />
                <Text style={styles.timeLabel}>Recipe Time</Text>
                <Text style={styles.timeValue}>{recipe.cookTime} mins</Text>
              </View>
              <View style={styles.timeVs}>
                <Text style={styles.vsText}>vs</Text>
              </View>
              <View style={styles.timeItem}>
                <Ionicons name="stopwatch-outline" size={24} color={COLORS.primary} />
                <Text style={styles.timeLabel}>My Time</Text>
                <Text style={styles.timeValue}>{cookingTime} mins</Text>
              </View>
            </View>
            <Text style={styles.timeInsight}>
              {cookingTime > recipe.cookTime 
                ? "Took my time to get it right! 🙌" 
                : "Nailed it faster than expected! 🚀"}
            </Text>
          </View>
        )}
      </View>

      {/* Personal Photos Gallery */}
      {userPhotos.length > 0 && (
        <View style={styles.photoGallery}>
          <Text style={styles.sectionTitle}>My Kitchen Moments 📸</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {userPhotos.map((photo, idx) => (
              <View key={idx} style={styles.photoContainer}>
                <Image source={{ uri: photo }} style={styles.userPhoto} />
              </View>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );

  const renderChallengeStyle = () => (
    <View style={styles.challengeContainer}>
      <Text style={styles.challengeTitle}>Kitchen Challenge Completed! 🏆</Text>
      
      {/* Challenge Stats */}
      <View style={styles.challengeStats}>
        <View style={styles.statBadge}>
          <Ionicons name="flame" size={24} color={COLORS.primary} />
          <Text style={styles.badgeTitle}>Difficulty</Text>
          <Text style={styles.badgeValue}>{recipe.difficulty || 'Beginner'}</Text>
        </View>
        {cookingTime && (
          <View style={styles.statBadge}>
            <Ionicons name="timer" size={24} color={COLORS.primary} />
            <Text style={styles.badgeTitle}>Time</Text>
            <Text style={styles.badgeValue}>{cookingTime} mins</Text>
          </View>
        )}
        <View style={styles.statBadge}>
          <Ionicons name="star" size={24} color={COLORS.primary} />
          <Text style={styles.badgeTitle}>Achievement</Text>
          <Text style={styles.badgeValue}>
            {challenges.length > 2 ? 'Master Chef' : 'Rising Star'}
          </Text>
        </View>
      </View>

      {/* Challenge Completion */}
      <View style={styles.completionBox}>
        <Text style={styles.completionTitle}>Challenge Complete!</Text>
        <Text style={styles.completionDesc}>
          I tackled {recipe.title} and learned something new! 
          {challenges.length > 0 ? ' Overcame some challenges too! 💪' : ''}
        </Text>
      </View>
    </View>
  );

  switch (style) {
    case 'journey':
      return renderJourneyStyle();
    case 'finale':
      return renderFinaleStyle();
    case 'timelapse':
      return renderTimelapseStyle();
    case 'tips':
      return renderTipsStyle();
    case 'story':
      return renderStoryStyle();
    case 'challenge':
      return renderChallengeStyle();
    default:
      return null;
  }
};

const styles = StyleSheet.create({
  // Journey Style
  journeyContainer: {
    padding: SPACING.m,
  },
  journeyTitle: {
    fontSize: SIZES.h1,
    fontWeight: 'bold',
    color: COLORS.primary,
    marginBottom: SPACING.l,
  },
  timelineContainer: {
    paddingLeft: SPACING.m,
  },
  timelineStep: {
    flexDirection: 'row',
    marginBottom: SPACING.l,
  },
  timelineDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: COLORS.primary,
    marginRight: SPACING.m,
    marginTop: 8,
  },
  timelineContent: {
    flex: 1,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: SPACING.m,
    ...COLORS.shadow?.small,
  },
  stepImage: {
    width: '100%',
    height: 150,
    borderRadius: 8,
    marginBottom: SPACING.s,
  },
  stepNumber: {
    fontSize: SIZES.body2,
    fontWeight: 'bold',
    color: COLORS.primary,
  },
  stepDescription: {
    fontSize: SIZES.body3,
    color: COLORS.text.primary,
    marginTop: SPACING.xs,
  },
  noteBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: COLORS.lightGray,
    padding: SPACING.s,
    borderRadius: 8,
    marginTop: SPACING.s,
  },
  noteText: {
    flex: 1,
    marginLeft: SPACING.xs,
    fontSize: SIZES.body3,
    color: COLORS.text.secondary,
    fontStyle: 'italic',
  },

  // Finale Style
  finaleContainer: {
    padding: SPACING.m,
  },
  finaleHeader: {
    alignItems: 'center',
    marginBottom: SPACING.m,
  },
  finaleTitle: {
    fontSize: SIZES.h1,
    fontWeight: 'bold',
    color: COLORS.primary,
  },
  recipeTitle: {
    fontSize: SIZES.h2,
    color: COLORS.text.primary,
    marginTop: SPACING.xs,
  },
  finaleImage: {
    width: '100%',
    height: 300,
    borderRadius: 12,
    marginBottom: SPACING.m,
  },
  statsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: SPACING.m,
    ...COLORS.shadow?.small,
  },
  statItem: {
    alignItems: 'center',
  },
  statText: {
    fontSize: SIZES.body2,
    color: COLORS.text.primary,
    marginTop: SPACING.xs,
  },

  // Timelapse Style
  timelapseContainer: {
    padding: SPACING.m,
  },
  timelapseTitle: {
    fontSize: SIZES.h1,
    fontWeight: 'bold',
    color: COLORS.primary,
    marginBottom: SPACING.l,
    textAlign: 'center',
  },
  transformationContainer: {
    alignItems: 'center',
  },
  beforeAfterContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
  },
  beforeContainer: {
    flex: 1,
    marginRight: SPACING.s,
  },
  afterContainer: {
    flex: 1,
    marginLeft: SPACING.s,
  },
  beforeImage: {
    width: '100%',
    height: 200,
    borderRadius: 12,
  },
  afterImage: {
    width: '100%',
    height: 200,
    borderRadius: 12,
  },
  beforeAfterLabel: {
    fontSize: SIZES.body2,
    fontWeight: 'bold',
    color: COLORS.primary,
    textAlign: 'center',
    marginTop: SPACING.s,
  },
  transformationArrow: {
    marginVertical: SPACING.m,
  },

  // Tips Style
  tipsContainer: {
    padding: SPACING.m,
  },
  tipsTitle: {
    fontSize: SIZES.h1,
    fontWeight: 'bold',
    color: COLORS.primary,
    marginBottom: SPACING.l,
    textAlign: 'center',
  },
  tipsImage: {
    width: '100%',
    height: 200,
    borderRadius: 12,
    marginBottom: SPACING.m,
  },
  tipsContent: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: SPACING.m,
    ...COLORS.shadow?.small,
  },
  tipItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: SPACING.m,
  },
  tipText: {
    flex: 1,
    marginLeft: SPACING.s,
    fontSize: SIZES.body3,
    color: COLORS.text.primary,
  },
  noTipsText: {
    fontSize: SIZES.body3,
    color: COLORS.text.secondary,
    fontStyle: 'italic',
    textAlign: 'center',
  },

  // Story Style
  storyContainer: {
    padding: SPACING.m,
  },
  storyTitle: {
    fontSize: SIZES.h1,
    fontWeight: 'bold',
    color: COLORS.primary,
    marginBottom: SPACING.l,
    textAlign: 'center',
  },
  personalSection: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: SPACING.m,
    marginBottom: SPACING.m,
    ...COLORS.shadow?.small,
  },
  sectionTitle: {
    fontSize: SIZES.h2,
    fontWeight: 'bold',
    color: COLORS.primary,
    marginBottom: SPACING.m,
  },
  modificationItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.s,
  },
  modificationText: {
    marginLeft: SPACING.s,
    fontSize: SIZES.body2,
    color: COLORS.text.primary,
  },
  encouragementText: {
    fontSize: SIZES.body3,
    color: COLORS.text.secondary,
    fontStyle: 'italic',
    textAlign: 'center',
  },
  experienceSection: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: SPACING.m,
    marginBottom: SPACING.m,
    ...COLORS.shadow?.small,
  },
  challengesBox: {
    marginBottom: SPACING.m,
  },
  challengeTitle: {
    fontSize: SIZES.body1,
    fontWeight: 'bold',
    color: COLORS.primary,
    marginBottom: SPACING.s,
  },
  challengeItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.s,
    backgroundColor: COLORS.lightGray,
    padding: SPACING.s,
    borderRadius: 8,
  },
  challengeText: {
    marginLeft: SPACING.s,
    fontSize: SIZES.body3,
    color: COLORS.text.primary,
  },
  timeComparisonBox: {
    alignItems: 'center',
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    marginVertical: SPACING.m,
  },
  timeItem: {
    alignItems: 'center',
    flex: 1,
  },
  timeVs: {
    marginHorizontal: SPACING.m,
  },
  vsText: {
    fontSize: SIZES.h2,
    fontWeight: 'bold',
    color: COLORS.primary,
  },
  timeLabel: {
    fontSize: SIZES.body3,
    color: COLORS.text.secondary,
    marginTop: SPACING.xs,
  },
  timeValue: {
    fontSize: SIZES.h2,
    fontWeight: 'bold',
    color: COLORS.primary,
  },
  timeInsight: {
    fontSize: SIZES.body2,
    color: COLORS.text.primary,
    fontStyle: 'italic',
    marginTop: SPACING.s,
  },
  photoGallery: {
    marginTop: SPACING.m,
  },
  photoContainer: {
    marginRight: SPACING.s,
  },
  userPhoto: {
    width: width * 0.4,
    height: width * 0.4,
    borderRadius: 12,
  },

  // Challenge Style
  challengeContainer: {
    padding: SPACING.m,
  },
  challengeStats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginVertical: SPACING.l,
  },
  statBadge: {
    alignItems: 'center',
    backgroundColor: COLORS.white,
    padding: SPACING.m,
    borderRadius: 12,
    ...COLORS.shadow?.small,
  },
  badgeTitle: {
    fontSize: SIZES.body3,
    color: COLORS.text.secondary,
    marginTop: SPACING.xs,
  },
  badgeValue: {
    fontSize: SIZES.body2,
    fontWeight: 'bold',
    color: COLORS.primary,
    marginTop: SPACING.xs,
  },
  completionBox: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: SPACING.m,
    alignItems: 'center',
    ...COLORS.shadow?.small,
  },
  completionTitle: {
    fontSize: SIZES.h1,
    fontWeight: 'bold',
    color: COLORS.primary,
    marginBottom: SPACING.s,
  },
  completionDesc: {
    fontSize: SIZES.body2,
    color: COLORS.text.primary,
    textAlign: 'center',
  },
}); 