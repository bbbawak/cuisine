import React, { useState, useRef } from 'react';
import { View, Text, StyleSheet, SafeAreaView, TouchableOpacity, Image, TextInput, ScrollView, Modal, Dimensions, Share, Platform, Linking } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import Ionicons from '@expo/vector-icons/Ionicons';
import { COLORS, SIZES, SPACING } from '../utils/theme';
import { Recipe, Step } from '../types';
import ConfettiCannon from 'react-native-confetti-cannon';
import { showMessage } from 'react-native-flash-message';

const { width } = Dimensions.get('window');

// (Optional) Global timer hook can be added here if needed

type RootStackParamList = {
  CookingMode: { recipe: Recipe };
};

type Props = NativeStackScreenProps<RootStackParamList, 'CookingMode'>;

const formatTimer = (seconds?: number) => {
  if (!seconds || isNaN(seconds)) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
};

const CookingModeScreen: React.FC<Props> = ({ navigation, route }) => {
  const { recipe } = route.params;
  const [notes, setNotes] = useState<{ [stepId: string]: string }>({});
  const [currentStep, setCurrentStep] = useState(0);
  const [showAllSteps, setShowAllSteps] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showIngredients, setShowIngredients] = useState(false);
  const [showPantry, setShowPantry] = useState(false);
  const [showTips, setShowTips] = useState(false);
  const [showRating, setShowRating] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);
  const [showShareOptions, setShowShareOptions] = useState(false);
  const [showCommunityPost, setShowCommunityPost] = useState(false);
  const [postText, setPostText] = useState('');
  const [selectedStoryStyle, setSelectedStoryStyle] = useState<'journey' | 'finale' | 'timelapse' | 'tips'>('finale');
  // Timer state per step
  const initialTimers = (recipe.steps || []).map((step: any, idx: number) =>
    typeof step === 'string'
      ? 0
      : typeof step.timer === 'number' ? step.timer : 0
  );
  const [timers, setTimers] = useState<number[]>(initialTimers);
  const [timerRunning, setTimerRunning] = useState<{ [idx: number]: boolean }>({});
  const timerRefs = useRef<{ [idx: number]: NodeJS.Timeout | null }>({});

  if (!recipe) return <Text>Recipe not found</Text>;

  // Robust step mapping
  const steps = (recipe.steps || []).map((step, idx) =>
    typeof step === 'string'
      ? { id: String(idx), order: idx + 1, description: step }
      : step
  );

  // Timer effect for current step
  React.useEffect(() => {
    if (timerRunning[currentStep] && timers[currentStep] > 0) {
      timerRefs.current[currentStep] = setTimeout(() => {
        setTimers(prev => {
          const updated = [...prev];
          updated[currentStep] = Math.max(0, updated[currentStep] - 1);
          return updated;
        });
      }, 1000);
    } else if (timers[currentStep] === 0 && timerRunning[currentStep]) {
      setTimerRunning(r => ({ ...r, [currentStep]: false }));
    }
    return () => {
      if (timerRefs.current[currentStep]) clearTimeout(timerRefs.current[currentStep]!);
    };
  }, [timerRunning, timers, currentStep]);

  const step = steps[currentStep];
  const prevStep = steps[currentStep - 1];
  const nextStep = steps[currentStep + 1];
  const noteValue = notes[step.id] || '';

  const handlePrev = () => setCurrentStep(s => Math.max(0, s - 1));
  const handleNext = () => setCurrentStep(s => Math.min(steps.length - 1, s + 1));
  const handleJumpToStep = (idx: number) => setCurrentStep(idx);

  // Timer controls
  const handleTimerStartPause = () => {
    if (timers[currentStep] > 0) {
      setTimerRunning(r => ({ ...r, [currentStep]: !r[currentStep] }));
    }
  };
  const handleTimerAdd = () => setTimers(prev => { const updated = [...prev]; updated[currentStep] += 30; return updated; });
  const handleTimerSubtract = () => setTimers(prev => { const updated = [...prev]; updated[currentStep] = Math.max(0, updated[currentStep] - 30); return updated; });
  const handleTimerReset = () => setTimers(prev => { const updated = [...prev]; updated[currentStep] = steps[currentStep].timer || 0; return updated; });

  const generateStoryContent = () => {
    switch (selectedStoryStyle) {
      case 'journey':
        // Cooking journey with progress photos and notes
        const stepsWithNotes = steps.map((step, idx) => ({
          description: step.description,
          note: notes[step.id],
          image: step.image,
          timer: timers[idx]
        })).filter(s => s.note || s.image);

        return {
          title: "My Cooking Journey 👨‍🍳",
          content: `Cooked ${recipe.title} step by step!\n\n${
            stepsWithNotes.map((s, i) => 
              `Step ${i + 1}: ${s.note ? `\n"${s.note}"` : ''}`
            ).join('\n\n')
          }`,
          images: stepsWithNotes.map(s => s.image).filter(Boolean),
          hashtags: ['CookingJourney', 'StepByStep', 'ChefBuddy']
        };

      case 'finale':
        // Beautiful final result with quick stats
        return {
          title: "Just Cooked This! 🎉",
          content: `Proud to present my ${recipe.title}!\n\n${
            recipe.cookTime ? `⏱ Cook time: ${recipe.cookTime} mins\n` : ''
          }${
            recipe.difficulty ? `📊 Difficulty: ${recipe.difficulty}\n` : ''
          }\nMade with love using ChefBuddy 👨‍🍳`,
          images: [recipe.image].filter(Boolean),
          hashtags: ['FoodPorn', 'Homemade', 'ChefBuddy']
        };

      case 'timelapse':
        // Focus on the transformation
        return {
          title: "Watch The Magic Happen ✨",
          content: `From ingredients to ${recipe.title}!\n\nSwipe to see the transformation!\n\nKey moments:\n${
            steps.filter((_, i) => i === 0 || i === steps.length - 1)
              .map(s => `• ${s.description}`)
              .join('\n')
          }`,
          images: steps.map(s => s.image).filter(Boolean),
          hashtags: ['CookingTransformation', 'BeforeAndAfter', 'ChefBuddy']
        };

      case 'tips':
        // Share cooking tips and learnings
        const userTips = Object.values(notes).filter(note => note.includes('tip') || note.includes('learn') || note.includes('trick'));
        return {
          title: "Cooking Tips & Tricks 💡",
          content: `Made ${recipe.title} and learned these great tips:\n\n${
            userTips.length > 0 
              ? userTips.map(tip => `• ${tip}`).join('\n')
              : '• Prep all ingredients before starting\n• Follow timing precisely\n• Trust the process!'
          }`,
          images: [recipe.image].filter(Boolean),
          hashtags: ['CookingTips', 'KitchenHacks', 'ChefBuddy']
        };
    }
  };

  const handleSocialShare = async (platform: 'instagram' | 'facebook' | 'twitter') => {
    const story = generateStoryContent();
    const message = `${story.title}\n\n${story.content}\n\n${story.hashtags.map(tag => '#' + tag).join(' ')}`;
    
    switch (platform) {
      case 'instagram':
        // Use the first image for Instagram
        const instagramUrl = story.images?.[0] 
          ? `instagram://library?AssetPath=${story.images[0]}&InstagramCaption=${encodeURIComponent(message)}`
          : `instagram://share?caption=${encodeURIComponent(message)}`;
        try {
          const canOpen = await Linking.canOpenURL(instagramUrl);
          if (canOpen) {
            await Linking.openURL(instagramUrl);
          } else {
            showMessage({
              message: "Instagram Not Found",
              description: "Please make sure Instagram is installed.",
              type: "warning"
            });
          }
        } catch (error) {
          console.error('Error opening Instagram:', error);
        }
        break;

      case 'facebook':
        // Open Facebook share dialog
        const fbUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent('https://chefbuddy.app')}&quote=${encodeURIComponent(message)}`;
        try {
          await Linking.openURL(fbUrl);
        } catch (error) {
          console.error('Error opening Facebook:', error);
        }
        break;

      case 'twitter':
        // Open Twitter compose
        const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(message)}&hashtags=${story.hashtags.map(tag => encodeURIComponent(tag)).join(',')}`;
        try {
          await Linking.openURL(twitterUrl);
        } catch (error) {
          console.error('Error opening Twitter:', error);
        }
        break;
    }
  };

  const handleCommunityPost = () => {
    showMessage({
      message: "Community post is not available in this cooking screen",
      description: "Open Community from the main Cuisine tabs to publish a real post. Nothing was uploaded from here.",
      type: "warning"
    });
    setShowCommunityPost(false);
  };

  const handleFinishCooking = () => {
    // Show confetti
    setShowConfetti(true);
    
    // Show congratulatory message
    showMessage({
      message: "Congratulations! 🎉",
      description: "You've completed the recipe! Would you like to share or rate it?",
      type: "success",
      duration: 4000,
    });

    // Show share options modal
    setShowShareOptions(true);
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Top Navigation Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={28} color={COLORS.primary} />
        </TouchableOpacity>
        <Text style={styles.title} numberOfLines={1}>{recipe.title || 'Cooking Mode'}</Text>
        <Text style={styles.stepCounter}>Step {currentStep + 1} of {steps.length}</Text>
        <View style={styles.topBarIcons}>
          <TouchableOpacity style={styles.iconBtn} onPress={() => { setShowIngredients(true); setShowHelp(false); setShowPantry(false); setShowTips(false); }}>
            <Ionicons name="restaurant-outline" size={24} color={COLORS.primary} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconBtn} onPress={() => { setShowPantry(true); setShowHelp(false); setShowIngredients(false); setShowTips(false); }}>
            <Ionicons name="basket-outline" size={24} color={COLORS.primary} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconBtn} onPress={() => { setShowTips(true); setShowHelp(false); setShowIngredients(false); setShowPantry(false); }}>
            <Ionicons name="bulb-outline" size={24} color={COLORS.primary} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconBtn} onPress={() => { setShowHelp(true); setShowIngredients(false); setShowPantry(false); setShowTips(false); }}>
            <Ionicons name="help-circle-outline" size={26} color={COLORS.primary} />
          </TouchableOpacity>
        </View>
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 100 }}>
        {/* Previous Step */}
        {prevStep && (
          <View style={styles.prevNextStepBox}>
            <Text style={styles.prevNextStepLabel}>Previous Step</Text>
            <Text style={styles.prevNextStepText}>{prevStep.description}</Text>
          </View>
        )}
        {/* Current Step */}
        <View style={[styles.stepBox, styles.currentStepBox]}>
          <Text style={styles.stepLabel}>Current Step</Text>
          <Text style={styles.currentInstructionText}>{step.description || 'No instruction provided for this step.'}</Text>
          <View style={styles.timerRow}>
            <Ionicons name="timer-outline" size={20} color={COLORS.primary} style={{ marginRight: 4 }} />
            <Text style={[styles.timerValue, timerRunning[currentStep] && styles.timerValueRunning]}>{formatTimer(timers[currentStep])}</Text>
            <TouchableOpacity
              style={[styles.timerBtn, timers[currentStep] === 0 && styles.timerBtnDisabled]}
              onPress={handleTimerStartPause}
              disabled={timers[currentStep] === 0}
            >
              <Ionicons name={timerRunning[currentStep] ? 'pause' : 'play'} size={20} color={COLORS.white} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.timerBtn} onPress={handleTimerAdd}>
              <Ionicons name="add" size={20} color={COLORS.white} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.timerBtn} onPress={handleTimerSubtract}>
              <Ionicons name="remove" size={20} color={COLORS.white} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.timerBtn} onPress={handleTimerReset}>
              <Ionicons name="refresh" size={20} color={COLORS.white} />
            </TouchableOpacity>
          </View>
          {step.image && (
            <Image source={{ uri: step.image }} style={styles.stepImage} resizeMode="cover" />
          )}
          <View style={{ marginTop: 12 }}>
            <Text style={styles.stepLabel}>Your Notes:</Text>
            <TextInput
              style={styles.notesInput}
              value={noteValue}
              onChangeText={text => setNotes({ ...notes, [step.id]: text })}
              placeholder="Add your notes for this step..."
              multiline
            />
          </View>
        </View>
        {/* Next Step */}
        {nextStep && (
          <View style={styles.prevNextStepBox}>
            <Text style={styles.prevNextStepLabel}>Next Step</Text>
            <Text style={styles.prevNextStepText}>{nextStep.description}</Text>
          </View>
        )}
        <View style={styles.navRow}>
          <TouchableOpacity style={[styles.navBtn, currentStep === 0 && styles.navBtnDisabled]} onPress={handlePrev} disabled={currentStep === 0}>
            <Ionicons name="arrow-back" size={20} color={currentStep === 0 ? COLORS.gray : COLORS.primary} />
            <Text style={[styles.navBtnText, currentStep === 0 && { color: COLORS.gray }]}>Previous</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.navBtn, currentStep === steps.length - 1 && styles.navBtnDisabled]} onPress={handleNext} disabled={currentStep === steps.length - 1}>
            <Text style={[styles.navBtnText, currentStep === steps.length - 1 && { color: COLORS.gray }]}>Next</Text>
            <Ionicons name="arrow-forward" size={20} color={currentStep === steps.length - 1 ? COLORS.gray : COLORS.primary} />
          </TouchableOpacity>
        </View>
        {/* Collapsible All Steps */}
        <TouchableOpacity style={styles.collapseBtn} onPress={() => setShowAllSteps(s => !s)}>
          <Ionicons name={showAllSteps ? 'chevron-up' : 'chevron-down'} size={20} color={COLORS.primary} />
          <Text style={styles.collapseBtnText}>{showAllSteps ? 'Hide All Steps' : 'Show All Steps'}</Text>
        </TouchableOpacity>
        {showAllSteps && (
          <View style={styles.allStepsBox}>
            {steps.map((s, idx) => (
              <TouchableOpacity key={s.id} style={[styles.allStepRow, idx === currentStep && styles.currentAllStepRow]} onPress={() => handleJumpToStep(idx)}>
                <Text style={[styles.allStepNum, idx === currentStep && styles.currentAllStepNum]}>Step {idx + 1}</Text>
                <Text style={[styles.allStepDesc, idx === currentStep && styles.currentAllStepDesc]} numberOfLines={1}>{s.description}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </ScrollView>
      {/* Sticky Bottom Bar */}
      <View style={styles.bottomBar}>
        <TouchableOpacity style={styles.finishBtn} onPress={handleFinishCooking}>
          <Ionicons name="checkmark-circle-outline" size={22} color={COLORS.white} style={{ marginRight: 8 }} />
          <Text style={styles.finishBtnText}>Finish Cooking</Text>
        </TouchableOpacity>
      </View>
      {/* Ingredients Modal */}
      <Modal visible={showIngredients} animationType="slide" transparent onRequestClose={() => setShowIngredients(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Ingredients</Text>
            <ScrollView style={{ maxHeight: 350 }}>
              {recipe.ingredients && recipe.ingredients.length > 0 ? (
                recipe.ingredients.map((ing, idx) => (
                  <View key={ing.id || idx} style={styles.ingredientRow}>
                    <Text style={styles.ingredientQty}>{ing.quantity} {ing.unit}</Text>
                    <Text style={styles.ingredientName}>{ing.name}</Text>
                  </View>
                ))
              ) : (
                <Text style={styles.modalStepDesc}>No ingredients found.</Text>
              )}
            </ScrollView>
            <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setShowIngredients(false)}>
              <Ionicons name="close" size={24} color={COLORS.primary} />
              <Text style={styles.modalCloseText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      {/* Pantry Modal */}
      <Modal visible={showPantry} animationType="slide" transparent onRequestClose={() => setShowPantry(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>My Pantry</Text>
            <ScrollView style={{ maxHeight: 350 }}>
              {/* Replace with real pantry data if available */}
              <Text style={styles.modalStepDesc}>Open You → Pantry in Cuisine for your saved ingredients. This legacy cooking screen does not write pantry data.</Text>
            </ScrollView>
            <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setShowPantry(false)}>
              <Ionicons name="close" size={24} color={COLORS.primary} />
              <Text style={styles.modalCloseText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      {/* Tips Modal */}
      <Modal visible={showTips} animationType="slide" transparent onRequestClose={() => setShowTips(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Cooking Tips</Text>
            <ScrollView style={{ maxHeight: 350 }}>
              {/* Replace with real tips if available */}
              <Text style={styles.modalStepDesc}>• Read the entire recipe before starting.
• Prep all your ingredients before you cook.
• Taste as you go!
• Clean as you cook to save time.
• Use timers for precise results.
• Have fun and experiment!</Text>
            </ScrollView>
            <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setShowTips(false)}>
              <Ionicons name="close" size={24} color={COLORS.primary} />
              <Text style={styles.modalCloseText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      {/* Help/Info Modal */}
      <Modal visible={showHelp} animationType="slide" transparent onRequestClose={() => setShowHelp(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>All Steps</Text>
            <ScrollView style={{ maxHeight: 350 }}>
              {steps.map((s, idx) => (
                <View key={s.id} style={styles.modalStepRow}>
                  <Text style={styles.modalStepNum}>Step {idx + 1}</Text>
                  <Text style={styles.modalStepDesc}>{s.description}</Text>
                </View>
              ))}
            </ScrollView>
            <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setShowHelp(false)}>
              <Ionicons name="close" size={24} color={COLORS.primary} />
              <Text style={styles.modalCloseText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      {/* Share Options Modal */}
      <Modal visible={showCommunityPost} animationType="slide" transparent onRequestClose={() => setShowCommunityPost(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Create Your Story</Text>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.storyStylesContainer}>
              <TouchableOpacity 
                style={[styles.storyStyleButton, selectedStoryStyle === 'journey' && styles.selectedStoryStyle]}
                onPress={() => setSelectedStoryStyle('journey')}
              >
                <Ionicons name="journal-outline" size={24} color={selectedStoryStyle === 'journey' ? COLORS.white : COLORS.primary} />
                <Text style={[styles.storyStyleText, selectedStoryStyle === 'journey' && styles.selectedStoryStyleText]}>Cooking Journey</Text>
              </TouchableOpacity>

              <TouchableOpacity 
                style={[styles.storyStyleButton, selectedStoryStyle === 'finale' && styles.selectedStoryStyle]}
                onPress={() => setSelectedStoryStyle('finale')}
              >
                <Ionicons name="camera-outline" size={24} color={selectedStoryStyle === 'finale' ? COLORS.white : COLORS.primary} />
                <Text style={[styles.storyStyleText, selectedStoryStyle === 'finale' && styles.selectedStoryStyleText]}>Final Result</Text>
              </TouchableOpacity>

              <TouchableOpacity 
                style={[styles.storyStyleButton, selectedStoryStyle === 'timelapse' && styles.selectedStoryStyle]}
                onPress={() => setSelectedStoryStyle('timelapse')}
              >
                <Ionicons name="time-outline" size={24} color={selectedStoryStyle === 'timelapse' ? COLORS.white : COLORS.primary} />
                <Text style={[styles.storyStyleText, selectedStoryStyle === 'timelapse' && styles.selectedStoryStyleText]}>Transformation</Text>
              </TouchableOpacity>

              <TouchableOpacity 
                style={[styles.storyStyleButton, selectedStoryStyle === 'tips' && styles.selectedStoryStyle]}
                onPress={() => setSelectedStoryStyle('tips')}
              >
                <Ionicons name="bulb-outline" size={24} color={selectedStoryStyle === 'tips' ? COLORS.white : COLORS.primary} />
                <Text style={[styles.storyStyleText, selectedStoryStyle === 'tips' && styles.selectedStoryStyleText]}>Tips & Tricks</Text>
              </TouchableOpacity>
            </ScrollView>

            <View style={styles.storyPreview}>
              {selectedStoryStyle === 'journey' && (
                <ScrollView horizontal pagingEnabled style={styles.journeyPreview}>
                  {steps.map((step, idx) => (
                    step.image && (
                      <View key={step.id} style={styles.journeyStep}>
                        <Image source={{ uri: step.image }} style={styles.journeyStepImage} />
                        <Text style={styles.journeyStepNote}>{notes[step.id] || `Step ${idx + 1}`}</Text>
                      </View>
                    )
                  ))}
                </ScrollView>
              )}

              {selectedStoryStyle === 'finale' && recipe.image && (
                <View style={styles.finalePreview}>
                  <Image source={{ uri: recipe.image }} style={styles.finaleImage} />
                  <View style={styles.finaleStats}>
                    {recipe.cookTime && (
                      <View style={styles.statItem}>
                        <Ionicons name="time-outline" size={20} color={COLORS.primary} />
                        <Text style={styles.statText}>{recipe.cookTime} mins</Text>
                      </View>
                    )}
                    {recipe.difficulty && (
                      <View style={styles.statItem}>
                        <Ionicons name="stats-chart-outline" size={20} color={COLORS.primary} />
                        <Text style={styles.statText}>{recipe.difficulty}</Text>
                      </View>
                    )}
                  </View>
                </View>
              )}

              {selectedStoryStyle === 'timelapse' && (
                <ScrollView horizontal pagingEnabled style={styles.timelapsePreview}>
                  {steps.filter(step => step.image).map((step, idx) => (
                    <View key={step.id} style={styles.timelapseStep}>
                      <Image source={{ uri: step.image }} style={styles.timelapseImage} />
                      <Text style={styles.timelapseCaption}>{`Step ${idx + 1}`}</Text>
                    </View>
                  ))}
                </ScrollView>
              )}

              {selectedStoryStyle === 'tips' && (
                <View style={styles.tipsPreview}>
                  {recipe.image && <Image source={{ uri: recipe.image }} style={styles.tipsImage} />}
                  <ScrollView style={styles.tipsContainer}>
                    {Object.values(notes)
                      .filter(note => note.includes('tip') || note.includes('learn') || note.includes('trick'))
                      .map((tip, idx) => (
                        <View key={idx} style={styles.tipItem}>
                          <Ionicons name="bulb-outline" size={20} color={COLORS.primary} />
                          <Text style={styles.tipText}>{tip}</Text>
                        </View>
                      ))
                    }
                  </ScrollView>
                </View>
              )}
            </View>

            <TextInput
              style={styles.postInput}
              placeholder="Add a personal message..."
              value={postText}
              onChangeText={setPostText}
              multiline
              numberOfLines={3}
            />

            <View style={styles.shareButtonsContainer}>
              <TouchableOpacity 
                style={styles.shareButton}
                onPress={() => handleSocialShare('instagram')}
              >
                <Ionicons name="logo-instagram" size={24} color={COLORS.white} />
                <Text style={styles.shareButtonText}>Share to Instagram</Text>
              </TouchableOpacity>

              <TouchableOpacity 
                style={styles.shareButton}
                onPress={() => handleSocialShare('facebook')}
              >
                <Ionicons name="logo-facebook" size={24} color={COLORS.white} />
                <Text style={styles.shareButtonText}>Share to Facebook</Text>
              </TouchableOpacity>

              <TouchableOpacity 
                style={styles.shareButton}
                onPress={() => handleCommunityPost()}
              >
                <Ionicons name="people-outline" size={24} color={COLORS.white} />
                <Text style={styles.shareButtonText}>Post to Community</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity 
              style={styles.skipButton} 
              onPress={() => setShowCommunityPost(false)}
            >
              <Text style={styles.skipButtonText}>Maybe Later</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      {/* Confetti */}
      {showConfetti && (
        <ConfettiCannon
          count={200}
          origin={{ x: width / 2, y: -10 }}
          autoStart={true}
          fadeOut={true}
          onAnimationEnd={() => setShowConfetti(false)}
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  // Top bar
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: COLORS.white, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: COLORS.lightGray, shadowColor: COLORS.black, shadowOpacity: 0.08, shadowOffset: { width: 0, height: 2 }, shadowRadius: 4, zIndex: 20 },
  backBtn: { padding: 4 },
  topBarIcons: { flexDirection: 'row', alignItems: 'center' },
  iconBtn: { padding: 4, marginLeft: 2 },
  title: { flex: 1, fontSize: SIZES.h2, fontWeight: 'bold', color: COLORS.primary, marginHorizontal: 8 },
  stepCounter: { fontSize: SIZES.body2, color: COLORS.text.secondary, marginLeft: 8 },
  // Step boxes
  stepBox: { backgroundColor: COLORS.white, borderRadius: 12, padding: 16, marginBottom: 24, ...COLORS.shadow?.small },
  currentStepBox: { borderWidth: 2, borderColor: COLORS.primary, shadowColor: COLORS.primary, shadowOpacity: 0.15 },
  currentInstructionText: { fontSize: SIZES.h2, color: COLORS.primary, fontWeight: 'bold', marginBottom: 8 },
  stepLabel: { fontWeight: 'bold', color: COLORS.primary, marginBottom: 8 },
  notesInput: { fontSize: SIZES.body2, color: COLORS.text.primary, minHeight: 40, backgroundColor: COLORS.lightGray, borderRadius: 8, padding: 8, marginTop: 4 },
  stepImage: { width: '100%', height: 180, borderRadius: 10, marginBottom: 8 },
  // Previous/Next step preview
  prevNextStepBox: { backgroundColor: COLORS.lightGray, borderRadius: 8, padding: 12, marginBottom: 12 },
  prevNextStepLabel: { color: COLORS.text.secondary, fontWeight: 'bold', marginBottom: 2 },
  prevNextStepText: { color: COLORS.text.secondary, fontSize: SIZES.body2 },
  // Timer
  timerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12, marginTop: 4 },
  timerValue: { fontSize: SIZES.h2, color: COLORS.primary, marginRight: 16, fontWeight: 'bold' },
  timerValueRunning: { color: 'green' },
  timerBtn: { backgroundColor: COLORS.primary, borderRadius: 20, padding: 8, marginHorizontal: 4 },
  timerBtnDisabled: { opacity: 0.5 },
  // Navigation
  navRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16 },
  navBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.lightGray, borderRadius: 8, paddingVertical: 10, paddingHorizontal: 20 },
  navBtnDisabled: { opacity: 0.5 },
  navBtnText: { color: COLORS.primary, fontWeight: 'bold', fontSize: SIZES.body2, marginHorizontal: 6 },
  // Collapsible all steps
  collapseBtn: { flexDirection: 'row', alignItems: 'center', alignSelf: 'center', marginVertical: 12 },
  collapseBtnText: { color: COLORS.primary, fontWeight: 'bold', marginLeft: 6 },
  allStepsBox: { backgroundColor: COLORS.white, borderRadius: 12, padding: 8, marginTop: 4, ...COLORS.shadow?.small },
  allStepRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: COLORS.lightGray },
  currentAllStepRow: { backgroundColor: COLORS.lightGray },
  allStepNum: { color: COLORS.primary, fontWeight: 'bold', marginRight: 8 },
  currentAllStepNum: { color: COLORS.secondary },
  allStepDesc: { color: COLORS.text.primary, flex: 1 },
  currentAllStepDesc: { color: COLORS.secondary, fontWeight: 'bold' },
  // Sticky bottom bar
  bottomBar: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: COLORS.white, borderTopWidth: 1, borderTopColor: COLORS.lightGray, padding: 12, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', zIndex: 30, shadowColor: COLORS.black, shadowOpacity: 0.08, shadowOffset: { width: 0, height: -2 }, shadowRadius: 4 },
  finishBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 14, paddingHorizontal: 32 },
  finishBtnText: { color: COLORS.white, fontSize: SIZES.body1, fontWeight: 'bold' },
  // Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.25)', justifyContent: 'center', alignItems: 'center' },
  modalContent: { backgroundColor: COLORS.white, borderRadius: 16, padding: 24, width: '85%', maxWidth: 400, alignItems: 'center' },
  modalTitle: { fontSize: SIZES.h2, fontWeight: 'bold', color: COLORS.primary, marginBottom: 16 },
  modalStepRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 10 },
  modalStepNum: { color: COLORS.primary, fontWeight: 'bold', marginRight: 8 },
  modalStepDesc: { color: COLORS.text.primary, flex: 1 },
  modalCloseBtn: { flexDirection: 'row', alignItems: 'center', marginTop: 18 },
  modalCloseText: { color: COLORS.primary, fontWeight: 'bold', marginLeft: 6, fontSize: SIZES.body2 },
  ingredientRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  ingredientQty: { color: COLORS.primary, fontWeight: 'bold', marginRight: 8 },
  ingredientName: { color: COLORS.text.primary, fontSize: SIZES.body2 },
  ratingContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: SPACING.l,
  },
  starIcon: {
    marginHorizontal: SPACING.xs,
  },
  skipButton: {
    marginTop: SPACING.m,
    padding: SPACING.s,
  },
  skipButtonText: {
    color: COLORS.text.secondary,
    fontSize: SIZES.body3,
  },
  shareGroupTitle: {
    fontSize: SIZES.body2,
    fontWeight: 'bold',
    color: COLORS.text.primary,
    alignSelf: 'flex-start',
    marginTop: SPACING.l,
    marginBottom: SPACING.s,
  },
  socialButtonsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%',
    marginBottom: SPACING.m,
  },
  socialButton: {
    alignItems: 'center',
    padding: SPACING.m,
    borderRadius: 12,
    backgroundColor: COLORS.lightGray,
    width: '30%',
  },
  socialButtonText: {
    marginTop: SPACING.xs,
    color: COLORS.primary,
    fontSize: SIZES.body3,
    fontWeight: 'bold',
  },
  communityButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
    padding: SPACING.m,
    borderRadius: 12,
    width: '100%',
  },
  communityButtonText: {
    color: COLORS.white,
    fontSize: SIZES.body2,
    fontWeight: 'bold',
    marginLeft: SPACING.s,
  },
  ratingButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.lightGray,
    padding: SPACING.m,
    borderRadius: 12,
    marginTop: SPACING.m,
    width: '100%',
  },
  ratingButtonText: {
    color: COLORS.primary,
    fontSize: SIZES.body2,
    fontWeight: 'bold',
    marginLeft: SPACING.s,
  },
  postPreview: {
    width: '100%',
    marginVertical: SPACING.m,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: COLORS.lightGray,
  },
  postImage: {
    width: '100%',
    height: 200,
  },
  postRecipeTitle: {
    fontSize: SIZES.body1,
    fontWeight: 'bold',
    color: COLORS.text.primary,
    padding: SPACING.m,
  },
  postInput: {
    width: '100%',
    minHeight: 100,
    backgroundColor: COLORS.lightGray,
    borderRadius: 12,
    padding: SPACING.m,
    marginBottom: SPACING.m,
    fontSize: SIZES.body2,
    color: COLORS.text.primary,
  },
  postButton: {
    backgroundColor: COLORS.primary,
    padding: SPACING.m,
    borderRadius: 12,
    width: '100%',
    alignItems: 'center',
  },
  postButtonText: {
    color: COLORS.white,
    fontSize: SIZES.body2,
    fontWeight: 'bold',
  },
  storyStylesContainer: {
    flexDirection: 'row',
    marginBottom: SPACING.m,
  },
  storyStyleButton: {
    alignItems: 'center',
    padding: SPACING.m,
    borderRadius: 12,
    backgroundColor: COLORS.lightGray,
    marginRight: SPACING.s,
    width: 120,
  },
  selectedStoryStyle: {
    backgroundColor: COLORS.primary,
  },
  storyStyleText: {
    marginTop: SPACING.xs,
    color: COLORS.primary,
    fontSize: SIZES.body3,
    fontWeight: 'bold',
  },
  selectedStoryStyleText: {
    color: COLORS.white,
  },
  storyPreview: {
    width: '100%',
    height: 300,
    backgroundColor: COLORS.lightGray,
    borderRadius: 12,
    overflow: 'hidden',
    marginBottom: SPACING.m,
  },
  journeyPreview: {
    flex: 1,
  },
  journeyStep: {
    width: width * 0.7,
    height: '100%',
    padding: SPACING.s,
  },
  journeyStepImage: {
    flex: 1,
    borderRadius: 8,
  },
  journeyStepNote: {
    padding: SPACING.s,
    color: COLORS.text.primary,
    fontSize: SIZES.body3,
    textAlign: 'center',
  },
  finalePreview: {
    flex: 1,
  },
  finaleImage: {
    width: '100%',
    height: '80%',
  },
  finaleStats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    padding: SPACING.m,
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statText: {
    marginLeft: SPACING.xs,
    color: COLORS.text.primary,
    fontSize: SIZES.body3,
  },
  timelapsePreview: {
    flex: 1,
  },
  timelapseStep: {
    width: width * 0.7,
    height: '100%',
  },
  timelapseImage: {
    flex: 1,
  },
  timelapseCaption: {
    position: 'absolute',
    bottom: SPACING.s,
    left: SPACING.s,
    color: COLORS.white,
    fontSize: SIZES.body3,
    fontWeight: 'bold',
    backgroundColor: 'rgba(0,0,0,0.5)',
    padding: SPACING.xs,
    borderRadius: 4,
  },
  tipsPreview: {
    flex: 1,
  },
  tipsImage: {
    width: '100%',
    height: '50%',
  },
  tipsContainer: {
    flex: 1,
    padding: SPACING.m,
  },
  tipItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.s,
  },
  tipText: {
    marginLeft: SPACING.xs,
    color: COLORS.text.primary,
    fontSize: SIZES.body3,
    flex: 1,
  },
  shareButtonsContainer: {
    width: '100%',
  },
  shareButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
    padding: SPACING.m,
    borderRadius: 12,
    marginBottom: SPACING.s,
  },
  shareButtonText: {
    color: COLORS.white,
    fontSize: SIZES.body2,
    fontWeight: 'bold',
    marginLeft: SPACING.s,
  },
});

export default CookingModeScreen; 