import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Image, TextInput, Share, Alert, Dimensions, Platform, Modal, Linking } from 'react-native';
import { io, Socket } from 'socket.io-client';
import { COLORS, SIZES, SPACING } from '../../utils/theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Camera } from 'expo-camera';
import * as MediaLibrary from 'expo-media-library';
import * as Audio from 'expo-av';
import * as ImagePicker from 'expo-image-picker';
import { Room, VideoPresets, VideoTrack, Track, TrackPublication, LocalParticipant, RemoteParticipant, RoomEvent, ConnectionState, createLocalTracks } from 'livekit-client';
import { Video } from 'expo-av';
import { VideoView } from '@livekit/react-native';
import NetInfo from '@react-native-community/netinfo';
import { connectToRoom } from '../../utils/livekit';
import { registerGlobals } from '@livekit/react-native-webrtc';
import { roomOptions } from '../../utils/livekit';
import { socketManager } from '../../utils/api';
import { getApiUrl } from '../../utils/api';

// Initialize WebRTC globals
registerGlobals();

interface Comment {
  userId: string;
  userName: string;
  message: string;
  timestamp: Date;
}

interface Reaction {
  type: '❤️' | '🔥' | '😂' | '👏' | '👍';
  userId: string;
  timestamp: Date;
}

interface Recipe {
  id?: string;
  title: string;
  description: string;
  ingredients: Array<{
    name: string;
    amount: string;
    unit: string;
    optional: boolean;
    substitution?: string;
  }>;
  steps: string[];
  prep_time: string;
  cook_time: string;
  total_time: string;
  servings: string;
  tips: string[];
  image?: string;
}

interface User {
  id: string;
  name: string;
  role: 'host' | 'participant' | 'viewer';
  isActive: boolean;
}

interface Timer {
  id: string;
  startTime: number;
  duration: number;
  status: 'running' | 'stopped' | 'completed';
}

interface LiveCookingSessionProps {
  route: {
    params: {
      sessionId: string;
      recipe: Recipe;
      isHost: boolean;
      userRole?: 'host' | 'participant' | 'viewer';
    };
  };
  navigation: any;
}

const LiveCookingSession: React.FC<LiveCookingSessionProps> = ({ route, navigation }) => {
  const { sessionId, recipe, isHost, userRole = 'viewer' } = route.params;
  
  // ALL HOOKS MUST BE DECLARED HERE IN THE SAME ORDER EVERY RENDER
  // --------------------------------------------------------------
  // State hooks
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [currentStep, setCurrentStep] = useState(0);
  const [completedSteps, setCompletedSteps] = useState<number[]>([]);
  const [activeTimers, setActiveTimers] = useState<Record<string, Timer>>({});
  const [participants, setParticipants] = useState<User[]>([]);
  const [sharedImages, setSharedImages] = useState<Array<{url: string; userId: string}>>([]);
  const [isImagePickerVisible, setIsImagePickerVisible] = useState(false);
  const [isShareModalVisible, setIsShareModalVisible] = useState(false);
  const [isVideoEnabled, setIsVideoEnabled] = useState(true);
  const [isAudioEnabled, setIsAudioEnabled] = useState(true);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [livekitUrl, setLivekitUrl] = useState<string | null>(null);
  const [room, setRoom] = useState<Room | null>(null);
  const [localParticipant, setLocalParticipant] = useState<LocalParticipant | null>(null);
  const [remoteParticipants, setRemoteParticipants] = useState<RemoteParticipant[]>([]);
  const [canComment, setCanComment] = useState(true); // For premium feature control
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [showIngredients, setShowIngredients] = useState(false);
  const [showParticipants, setShowParticipants] = useState(false);
  const [showTips, setShowTips] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [notes, setNotes] = useState<string>('');
  const [livekitError, setLivekitError] = useState<string | null>(null);
  const [isConnectedToLiveKit, setIsConnectedToLiveKit] = useState(false);
  
  // Ref hooks - all refs must be here
  const isUnmountedRef = useRef(false);
  const roomRef = useRef<Room | null>(null);
  const commentsRef = useRef<ScrollView | null>(null);
  const currentSocket = socketManager.getSocket();
  
  // Calculate derived values
  const canControl = isHost || userRole === 'participant';
  
  // Function definitions
  const getVideoTrack = (participant: LocalParticipant | RemoteParticipant | null): VideoTrack | undefined => {
    if (!participant) return undefined;
    
    // Find the first enabled video track
    let videoTrack: VideoTrack | undefined;
    
    participant.getTrackPublications().forEach(publication => {
      if (
        publication.kind === Track.Kind.Video &&
        publication.track &&
        !videoTrack
      ) {
        videoTrack = publication.track as VideoTrack;
      }
    });
    
    return videoTrack;
  };
  
  const updateStep = useCallback((step: number) => {
    if (currentSocket?.connected && (isHost || userRole === 'participant')) {
      currentSocket.emit('update-step', { sessionId, step });
      setCurrentStep(step);
    }
  }, [currentSocket, isHost, userRole, sessionId]);
  
  const markStepCompleted = useCallback((stepIndex: number) => {
    if (!completedSteps.includes(stepIndex)) {
      setCompletedSteps(prev => [...prev, stepIndex]);
      if (currentSocket?.connected) {
        currentSocket.emit('step-completed', { sessionId, stepIndex });
      }
    }
  }, [completedSteps, currentSocket, sessionId]);
  
  const toggleCamera = async () => {
    if (!hasPermission) {
      Alert.alert(
        "Permission Required",
        "Camera permission is needed to toggle video.",
        [
          { 
            text: "Settings", 
            onPress: () => Linking.openSettings() 
          },
          { 
            text: "Cancel",
            style: "cancel"
          }
        ]
      );
      return;
    }
    
    try {
      // Update local state
      const newState = !isVideoEnabled;
      setIsVideoEnabled(newState);
      
      // If connected to LiveKit, update the camera state
      if (room && room.localParticipant) {
        await room.localParticipant.setCameraEnabled(newState);
      }
    } catch (error) {
      console.error('Failed to toggle camera:', error);
      // Revert state change on error
      setIsVideoEnabled(prev => !prev);
      Alert.alert('Camera Error', 'Could not toggle camera. Please check your permissions.');
    }
  };
  
  const toggleMic = async () => {
    if (!hasPermission) {
      Alert.alert(
        "Permission Required",
        "Microphone permission is needed to toggle audio.",
        [
          { 
            text: "Settings", 
            onPress: () => Linking.openSettings() 
          },
          { 
            text: "Cancel",
            style: "cancel"
          }
        ]
      );
      return;
    }
    
    try {
      // Update local state
      const newState = !isAudioEnabled;
      setIsAudioEnabled(newState);
      
      // If connected to LiveKit, update the microphone state
      if (room && room.localParticipant) {
        await room.localParticipant.setMicrophoneEnabled(newState);
      }
    } catch (error) {
      console.error('Failed to toggle microphone:', error);
      // Revert state change on error
      setIsAudioEnabled(prev => !prev);
      Alert.alert('Microphone Error', 'Could not toggle microphone. Please check your permissions.');
    }
  };
  
  const sendReaction = useCallback((type: Reaction['type']) => {
    if (currentSocket?.connected) {
      const reaction = {
        sessionId,
        type,
        userId: 'user-123', // Replace with actual user ID
        timestamp: new Date()
      };
      
      currentSocket.emit('send-reaction', reaction);
      
      // Optimistically add reaction to local state
      setReactions(prev => [...prev, reaction]);
    } else {
      console.log('Socket not connected, attempting to connect via manager...');
      socketManager.connect();
      Alert.alert(
        'Connection Error',
        'Unable to send reaction. Please check your connection and try again.'
      );
    }
  }, [currentSocket, sessionId]);
  
  const sendMessage = useCallback(() => {
    if (newComment.trim() && currentSocket?.connected) {
      const messagePayload = {
        sessionId,
        message: newComment.trim(),
        userId: 'user-123', // Replace with actual user ID
        userName: 'User', // Replace with actual username
        timestamp: new Date()
      };
      currentSocket.emit('send-message', messagePayload);
      setNewComment('');
      
      const optimisticComment: Comment = {
        message: messagePayload.message,
        userId: messagePayload.userId,
        userName: messagePayload.userName,
        timestamp: messagePayload.timestamp
      };
      setComments(prev => [...prev, optimisticComment]);
      commentsRef.current?.scrollToEnd({ animated: true });
    } else if (!currentSocket?.connected) {
      console.log('Socket not connected, attempting to connect via manager...');
      socketManager.connect();
      Alert.alert(
        'Connection Error',
        'Unable to send message. Please check your connection and try again.'
      );
    }
  }, [currentSocket, newComment, sessionId, commentsRef]);
  
  const shareSession = useCallback(async () => {
    try {
      const shareUrl = `https://cookwithme.app/live/${recipe.id}-${sessionId}`;
      await Share.share({
        message: `Join me cooking ${recipe.title}! 👨‍🍳\n\nClick here to cook together in real-time: ${shareUrl}\n\n#CookTogether #ChefBuddy`,
        title: 'Join My Cook-Along Session',
        url: shareUrl
      });
    } catch (error) {
      console.error('Error sharing session:', error);
    }
  }, [recipe, sessionId]);

  // All effects must be in the same order every render
  // 1. Unmount ref effect
  useEffect(() => {
    isUnmountedRef.current = false;
    return () => {
      isUnmountedRef.current = true;
    };
  }, []);
  
  // 2. Permission request effect
  useEffect(() => {
    // Request camera and microphone permissions on component mount
    const requestPermissions = async () => {
      try {
        // Request both camera and microphone permissions
        const { status: cameraStatus } = await Camera.requestCameraPermissionsAsync();
        const { status: micStatus } = await Camera.requestMicrophonePermissionsAsync();
        
        setHasPermission(cameraStatus === 'granted' && micStatus === 'granted');
        
        if (cameraStatus !== 'granted' || micStatus !== 'granted') {
          Alert.alert(
            "Permission Required",
            "Camera and microphone access are needed for the cook-along feature.",
            [
              { 
                text: "Settings", 
                onPress: () => Linking.openSettings() 
              },
              { 
                text: "Cancel",
                style: "cancel"
              }
            ]
          );
        }
      } catch (err) {
        console.error("Error requesting permissions:", err);
        setHasPermission(false);
        
        Alert.alert(
          "Permission Error",
          "There was a problem requesting camera and microphone permissions. Please try again."
        );
      }
    };

    requestPermissions();
  }, []);

  // 3. Socket connection effect
  useEffect(() => {
    const handleConnect = () => {
      if (isUnmountedRef.current) return;
      console.log('LiveCookingSession: SocketManager connected', socketManager.getSocket()?.id);
      if (socketManager.getSocket()) {
        socketManager.getSocket()?.emit('join-session', { sessionId, userId: 'user-123', userName: 'User', role: userRole });
      }
    };
    
    const handleDisconnect = (reason?: Socket.DisconnectReason) => {
      if (isUnmountedRef.current) return;
      console.log('LiveCookingSession: SocketManager disconnected', reason);
      
      // Try to reconnect if disconnected for network reasons
      if (reason === 'transport close' || reason === 'ping timeout') {
        console.log('LiveCookingSession: Transport closed, attempting to reconnect...');
        socketManager.connect(); // Use connect method
      }
    };
    
    const unsubscribeConnect = socketManager.onConnect(handleConnect);
    const unsubscribeDisconnect = socketManager.onDisconnect(handleDisconnect);
    
    // Initialize connection if needed
    if (socketManager.getSocket()?.connected) {
      handleConnect();
    } else {
      socketManager.connect();
    }
    
    return () => {
      unsubscribeConnect();
      unsubscribeDisconnect();
    };
  }, [sessionId, userRole]);
  
  // 4. Network status effect
  useEffect(() => {
    const netInfoUnsubscribe = NetInfo.addEventListener(state => {
      if (isUnmountedRef.current) return;
      console.log('LiveCookingSession: Network state changed:', state);
      if (state.isConnected && !socketManager.getSocket()?.connected) {
        console.log('LiveCookingSession: Network available, ensuring socket connection via manager.');
        socketManager.connect();
      }
    });
    return () => {
      netInfoUnsubscribe();
    };
  }, []);
  
  // 5. Socket event listeners effect
  useEffect(() => {
    if (!currentSocket || !currentSocket.connected) return;
    console.log('LiveCookingSession: Attaching event listeners to socket', currentSocket.id);
    const handleNewComment = (comment: Comment) => {
      if (isUnmountedRef.current) return;
      setComments(prev => [...prev, comment]);
      commentsRef.current?.scrollToEnd({ animated: true });
    };
    currentSocket.on('new-comment', handleNewComment);
    // Add other event listeners for reactions, step updates, timers etc. here
    return () => {
      console.log('LiveCookingSession: Removing event listeners from socket', currentSocket.id);
      currentSocket.off('new-comment', handleNewComment);
      // Remove other event listeners here
    };
  }, [currentSocket]);
  
  // 6. LiveKit setup effect which depends on hasPermission
  useEffect(() => {
    if (!room || !hasPermission) return;
    
    // Update the room's camera and microphone state when toggles change
    const updateDeviceState = async () => {
      try {
        // Only attempt to change camera state if permissions are granted
        if (hasPermission) {
          // Enable/disable camera based on isVideoEnabled state
          await room.localParticipant.setCameraEnabled(isVideoEnabled);
          
          // Enable/disable microphone based on isAudioEnabled state
          await room.localParticipant.setMicrophoneEnabled(isAudioEnabled);
        }
      } catch (error) {
        console.error('Error updating device state:', error);
      }
    };
    
    updateDeviceState();
  }, [room, isVideoEnabled, isAudioEnabled, hasPermission]);

  // Define connectToLiveKit outside the useEffect
  const connectToLiveKit = async () => {
    if (!hasPermission) {
      console.log('Cannot connect to LiveKit without permissions');
      return;
    }

    try {
      // Reset any previous errors
      setLivekitError(null);
      console.log('Fetching LiveKit token from:', `${getApiUrl()}/api/livekit/token`);
      
      const response = await fetch(`${getApiUrl()}/api/livekit/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: 'user-123', // Replace with actual user ID
          roomName: `cook-along-${sessionId}`
        })
      });

      if (!response.ok) {
        throw new Error(`Failed to get token: ${response.status}`);
      }

      const data = await response.json();
      const { token, url: rawLiveKitUrl } = data;
      
      // Log success
      console.log('Got LiveKit token and URL:', { token, rawLiveKitUrl });
      console.log('Connecting to LiveKit with URL:', rawLiveKitUrl);
      
      // Connect to room
      const newRoom = await connectToRoom(rawLiveKitUrl, token);
      setRoom(newRoom);
      
      // Set up local participant
      setLocalParticipant(newRoom.localParticipant);
      
      // Set up remote participants
      const initialRemoteParticipants = Array.from(newRoom.remoteParticipants.values());
      setRemoteParticipants(initialRemoteParticipants);
      
      // Set up event listeners for participants connecting/disconnecting
      newRoom.on(RoomEvent.ParticipantConnected, (participant) => {
        console.log('Participant connected:', participant.identity);
        setRemoteParticipants(prev => [...prev, participant]);
      });
      
      newRoom.on(RoomEvent.ParticipantDisconnected, (participant) => {
        console.log('Participant disconnected:', participant.identity);
        setRemoteParticipants(prev => prev.filter(p => p.sid !== participant.sid));
      });
      
      // Set up connection state change listener
      newRoom.on(RoomEvent.ConnectionStateChanged, (state: ConnectionState) => {
        console.log('LiveKit Connection state changed:', ConnectionState[state]);
        
        if (state === ConnectionState.Connected) {
          setIsConnectedToLiveKit(true);
        } else if (state === ConnectionState.Disconnected) {
          setIsConnectedToLiveKit(false);
        }
      });
      
      // Enable camera/mic based on current state
      if (isVideoEnabled) {
        await newRoom.localParticipant.setCameraEnabled(true);
      }
      
      if (isAudioEnabled) {
        await newRoom.localParticipant.setMicrophoneEnabled(true);
      }
    } catch (error) {
      console.error('Error setting up LiveKit:', error);
      setLivekitError(error instanceof Error ? error.message : 'Unknown error');
      Alert.alert('Connection Error', 'Failed to connect to the live cooking session. Please try again.');
    }
  };

  // Then use it in the useEffect
  useEffect(() => {
    // Only proceed if hasPermission is explicitly true
    if (hasPermission !== true) return;
    
    connectToLiveKit();
    
    return () => {
      // Cleanup LiveKit connection
      if (room) {
        room.disconnect();
        setRoom(null);
        setIsConnectedToLiveKit(false);
      }
    };
  }, [hasPermission, sessionId]);

  // Define renderContent function to return JSX based on permissions
  const renderContent = useCallback(() => {
    if (!recipe || !recipe.steps || recipe.steps.length === 0) {
      return (
        <View style={styles.container}>
          <Text style={styles.errorText}>Recipe data is invalid or missing steps.</Text>
          <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
            <Text style={styles.backButtonText}>Go Back</Text>
          </TouchableOpacity>
        </View>
      );
    }
  
    if (hasPermission === null) {
      return (
        <View style={styles.container}><Text>Requesting permissions...</Text></View>
      );
    }
  
    if (hasPermission === false) {
      return (
        <View style={styles.container}>
          <Text style={styles.errorText}>Permissions denied. Please enable camera, microphone, and media library access in your device settings.</Text>
          <TouchableOpacity onPress={() => Linking.openSettings()} style={styles.settingsButton}>
            <Text style={styles.settingsButtonText}>Open Settings</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
            <Text style={styles.backButtonText}>Go Back</Text>
          </TouchableOpacity>
        </View>
      );
    }
    
    // Return the main content when permissions are granted
    return (
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity 
            style={styles.backButton}
            onPress={() => navigation.goBack()}
          >
            <Ionicons name="arrow-back" size={24} color={COLORS.primary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{recipe.title}</Text>
          <View style={styles.headerRight}>
            {isHost && (
              <TouchableOpacity 
                style={styles.shareButton}
                onPress={shareSession}
              >
                <Ionicons name="share-outline" size={24} color={COLORS.primary} />
              </TouchableOpacity>
            )}
            <TouchableOpacity 
              style={styles.participantsButton}
              onPress={() => setShowParticipants(true)}
            >
              <Text style={styles.viewerCount}>👥 {participants.length}</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Video Section - Conditionally render based on room and participant status */}
        {isHost && room && localParticipant && (
          <View style={styles.videoSection}>
            <View style={styles.localVideo}>
              <VideoView
                style={styles.videoView}
                videoTrack={getVideoTrack(localParticipant)}
                objectFit="cover"
              />
            </View>
            <View style={styles.videoControls}>
              <TouchableOpacity style={styles.videoControlButton} onPress={toggleCamera}>
                <Ionicons name={(isVideoEnabled ? "videocam" : "videocam-off") as any} size={24} color={COLORS.white} />
              </TouchableOpacity>
              <TouchableOpacity style={styles.videoControlButton} onPress={toggleMic}>
                <Ionicons name={(isAudioEnabled ? "mic" : "mic-off") as any} size={24} color={COLORS.white} />
              </TouchableOpacity>
            </View>
          </View>
        )}
        
        {/* LiveKit connection error notice */}
        {livekitError && (
          <View style={styles.errorBanner}>
            <Ionicons name="warning" size={20} color={COLORS.white} />
            <Text style={styles.errorBannerText}>
              Video streaming unavailable. Audio-only mode active.
            </Text>
          </View>
        )}
        
        {/* Remote Participants Videos - Example */}
        <ScrollView horizontal style={styles.remoteParticipantsScroll}>
          {remoteParticipants.map(participant => (
            getVideoTrack(participant) ? (
              <View key={participant.sid} style={styles.participantVideo}>
                <VideoView 
                  style={styles.videoView} 
                  videoTrack={getVideoTrack(participant)} 
                  objectFit="cover" 
                />
                <Text style={styles.participantName}>{participant.identity}</Text>
              </View>
            ) : null
          ))}
        </ScrollView>

        {/* Recipe Progress */}
        <View style={styles.progressBar}>
          <View style={[styles.progressFill, { width: `${((currentStep +1) / recipe.steps.length) * 100}%` }]} />
        </View>
        <View style={styles.progressInfo}>
          <Text style={styles.progressText}>
            Step {currentStep + 1} of {recipe.steps.length}
          </Text>
          {/* <Text style={styles.estimatedTime}>Est. {recipe.total_time} remaining</Text> */}
        </View>

        {/* Main Content */}
        <View style={styles.mainContent}>
          {/* Left Side: Recipe Steps */}
          <View style={styles.stepsSection}>
            <View style={styles.stepHeader}>
              <Text style={styles.sectionTitle}>Recipe Steps</Text>
              <TouchableOpacity 
                style={styles.ingredientsButton}
                onPress={() => setShowIngredients(true)}
              >
                <Ionicons name="ios-list" size={20} color={COLORS.primary} />
                <Text style={styles.viewIngredientsText}>Ingredients</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.stepsList}>
              {recipe.steps.map((step, index) => (
                <TouchableOpacity 
                  key={index}
                  style={[
                    styles.stepCard,
                    currentStep === index && styles.activeStep
                  ]}
                  onPress={() => canControl && updateStep(index)}
                  disabled={!canControl}
                >
                  <View style={styles.stepContent}>
                    <View style={styles.stepHeader}>
                      <Text style={styles.stepNumber}>Step {index + 1}</Text>
                      <View style={styles.stepControls}>
                        {completedSteps.includes(index) && (
                          <Ionicons name="ios-checkmark-circle" size={24} color={COLORS.success} style={styles.completedStepIndicator}/>
                        )}
                        {!completedSteps.includes(index) && canControl && (
                           <TouchableOpacity 
                              style={styles.completeStepButton}
                              onPress={() => markStepCompleted(index)}
                            >
                              <Text style={styles.completeButtonText}>Mark Done</Text>
                            </TouchableOpacity>
                        )}
                      </View>
                    </View>
                    <Text style={styles.stepText}>{step}</Text>
                    {/* Timer functionality can be added back here if needed */}
                  </View>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          {/* Right Side: Live Chat and Reactions */}
          <View style={styles.interactionSection}>
            <ScrollView 
              ref={commentsRef}
              style={styles.commentsList}
              onContentSizeChange={() => commentsRef.current?.scrollToEnd({ animated: true })}
            >
              {comments.map((comment, index) => (
                <View key={index} style={styles.commentCard}>
                  <View style={styles.commentHeader}>
                    <Text style={styles.commentAuthor}>{comment.userName}</Text>
                    <Text style={styles.commentTime}>
                      {new Date(comment.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </Text>
                  </View>
                  <Text style={styles.commentText}>{comment.message}</Text>
                </View>
              ))}
            </ScrollView>
            <View style={styles.reactionsBar}>
              {['❤️', '🔥', '😂', '👏', '👍'].map((reaction) => (
                <TouchableOpacity key={reaction} style={styles.reactionButton} onPress={() => sendReaction(reaction as Reaction['type'])}>
                  <Text style={styles.reactionEmoji}>{reaction}</Text>
                </TouchableOpacity>
              ))}
            </View>
            {canComment && (
              <View style={styles.commentInput}>
                <TextInput
                  style={styles.input}
                  value={newComment}
                  onChangeText={setNewComment}
                  placeholder="Add a comment..."
                  placeholderTextColor={COLORS.text.secondary}
                  onSubmitEditing={sendMessage}
                  multiline
                />
                <TouchableOpacity style={styles.sendButton} onPress={sendMessage}>
                  <Ionicons name="ios-send" size={24} color={COLORS.primary} />
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>

        {!canComment && ( 
          <TouchableOpacity style={styles.upgradeButton} onPress={() => { /* TODO: Handle upgrade action */ Alert.alert("Upgrade", "Upgrade functionality to be implemented."); }}>
            <Text style={styles.upgradeText}>Upgrade to Participate</Text>
          </TouchableOpacity>
        )}
        <View style={styles.quickActionsBar}>
          {/* ... quick actions ... */}
        </View>
        <Modal visible={showTips} /* ... tips modal ... */ ></Modal>
        <Modal visible={showNotes} /* ... notes modal ... */ ></Modal>
      </View>
    );
  }, [
    recipe, hasPermission, isHost, room, localParticipant, livekitError, remoteParticipants,
    currentStep, completedSteps, participants, comments, canComment, newComment,
    showTips, showNotes, showIngredients, showParticipants,
    navigation, shareSession, getVideoTrack, toggleCamera, toggleMic, updateStep, 
    markStepCompleted, sendReaction, sendMessage, canControl
  ]);
  
  // Main render return
  return renderContent();
};

// Update styles to include new elements
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.m,
    paddingVertical: SPACING.s,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.lightGray,
    backgroundColor: COLORS.white,
  },
  backButton: {
    padding: SPACING.s,
    marginRight: SPACING.s,
  },
  headerTitle: {
    flex: 1,
    fontSize: SIZES.h3,
    fontWeight: 'bold',
    color: COLORS.text.primary,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  shareButton: { padding: SPACING.s, marginRight: SPACING.s, },
  participantsButton: { padding: SPACING.s, },
  viewerCount: { fontSize: SIZES.body2, color: COLORS.text.secondary, },
  errorText: { fontSize: SIZES.body1, color: COLORS.error, textAlign: 'center', margin: SPACING.l, },
  settingsButton: { backgroundColor: COLORS.primary, padding: SPACING.m, marginHorizontal: SPACING.l, borderRadius: 8, alignItems: 'center', marginTop: SPACING.m, },
  settingsButtonText: { color: COLORS.white, fontWeight: 'bold', },
  backButtonText: { color: COLORS.primary, fontSize: SIZES.body1, },
  videoSection: { backgroundColor: COLORS.black, height: 200, justifyContent: 'center', alignItems: 'center', },
  localVideo: { width: '100%', height: '100%', },
  videoControls: { position: 'absolute', bottom: SPACING.s, flexDirection: 'row', justifyContent: 'center', width: '100%', },
  videoControlButton: { backgroundColor: 'rgba(0,0,0,0.5)', padding: SPACING.s, borderRadius: 30, marginHorizontal: SPACING.s, },
  progressBar: { height: 5, backgroundColor: COLORS.lightGray, marginHorizontal: SPACING.m, borderRadius: 2.5, overflow: 'hidden', marginTop: SPACING.s, },
  progressFill: { height: '100%', backgroundColor: COLORS.primary, },
  progressInfo: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: SPACING.m, marginTop: SPACING.xs, marginBottom: SPACING.s, },
  progressText: { fontSize: SIZES.body4, color: COLORS.text.secondary, },
  mainContent: { flex: 1, flexDirection: Platform.OS === 'web' ? 'row' : 'column' /* Adjust for web if necessary */, },
  stepsSection: { flex: 2, padding: SPACING.m, borderRightWidth: Platform.OS === 'web' ? 1 : 0, borderBottomWidth: Platform.OS === 'web' ? 0 : 1, borderColor: COLORS.lightGray, },
  stepHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACING.m, },
  sectionTitle: { fontSize: SIZES.h4, fontWeight: 'bold', color: COLORS.text.primary, },
  ingredientsButton: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.primary + '20', paddingVertical: SPACING.xs, paddingHorizontal: SPACING.s, borderRadius: 20, },
  viewIngredientsText: { color: COLORS.primary, marginLeft: SPACING.xs, },
  stepsList: { flex: 1, },
  stepCard: { backgroundColor: COLORS.white, padding: SPACING.m, borderRadius: 8, marginBottom: SPACING.m, borderWidth: 1, borderColor: COLORS.lightGray, },
  activeStep: { borderColor: COLORS.primary, borderWidth: 2, backgroundColor: COLORS.primary + '10', },
  stepContent: { },
  stepNumber: { fontSize: SIZES.body3, fontWeight: 'bold', color: COLORS.primary, marginBottom: SPACING.xs, },
  stepControls: { flexDirection: 'row', alignItems: 'center', },
  completedStepIndicator: { marginRight: SPACING.s, },
  completeStepButton: { backgroundColor: COLORS.primary, paddingVertical: SPACING.xs, paddingHorizontal: SPACING.s, borderRadius: 5, },
  completeButtonText: { color: COLORS.white, fontSize: SIZES.caption, fontWeight: 'bold', },
  stepText: { fontSize: SIZES.body3, color: COLORS.text.primary, lineHeight: SIZES.body3 * 1.5, },
  interactionSection: { flex: 1, padding: SPACING.m, backgroundColor: COLORS.background, },
  commentsList: { flex: 1, marginBottom: SPACING.s, },
  commentCard: { backgroundColor: COLORS.white, padding: SPACING.s, borderRadius: 8, marginBottom: SPACING.s, borderWidth: 1, borderColor: COLORS.lightGray, },
  commentHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACING.xs, },
  commentAuthor: { fontWeight: 'bold', color: COLORS.text.primary, },
  commentTime: { fontSize: SIZES.caption, color: COLORS.text.secondary, },
  commentText: { fontSize: SIZES.body3, color: COLORS.text.primary, },
  reactionsBar: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: SPACING.s, borderTopWidth: 1, borderColor: COLORS.lightGray, marginBottom: SPACING.s, },
  reactionButton: { padding: SPACING.xs, },
  reactionEmoji: { fontSize: SIZES.h3, },
  commentInput: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderColor: COLORS.lightGray, paddingTop: SPACING.s, },
  input: { flex: 1, backgroundColor: COLORS.white, borderRadius: 20, paddingHorizontal: SPACING.m, paddingVertical: SPACING.s, marginRight: SPACING.s, borderWidth: 1, borderColor: COLORS.lightGray, },
  sendButton: { backgroundColor: COLORS.primary, borderRadius: 20, padding: SPACING.s, },
  upgradeButton: { backgroundColor: COLORS.primary, padding: SPACING.m, margin: SPACING.m, borderRadius: 12, alignItems: 'center', },
  upgradeText: { color: COLORS.white, fontSize: SIZES.body2, fontWeight: 'bold', },
  quickActionsBar: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: SPACING.s, borderTopWidth: 1, borderColor: COLORS.lightGray, backgroundColor: COLORS.white, },
  actionButton: { alignItems: 'center', padding: SPACING.xs, },
  actionText: { fontSize: SIZES.caption, color: COLORS.primary, marginTop: 2, },
  modalContainer: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)', },
  modalContent: { backgroundColor: COLORS.white, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: SPACING.l, maxHeight: '70%', },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACING.m, },
  modalTitle: { fontSize: SIZES.h3, fontWeight: 'bold', },
  tipsList: { },
  tipItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: SPACING.s, },
  tipText: { marginLeft: SPACING.s, fontSize: SIZES.body2, },
  notesInput: { height: 150, borderColor: COLORS.lightGray, borderWidth: 1, borderRadius: 8, padding: SPACING.m, textAlignVertical: 'top', fontSize: SIZES.body2, },
  remoteParticipantsScroll: {
    maxHeight: 100, // Example height
    paddingVertical: SPACING.xs,
  },
  participantVideo: {
    width: 100,
    height: 80,
    backgroundColor: COLORS.lightGray, // Placeholder bg
    borderRadius: 8,
    overflow: 'hidden',
    marginHorizontal: SPACING.xs,
    justifyContent: 'center',
    alignItems: 'center',
    borderColor: COLORS.primary,
    borderWidth: 1,
  },
  videoView: {
    width: '100%',
    height: '100%',
  },
  participantName: {
    position: 'absolute',
    bottom: 5,
    left: 5,
    color: COLORS.white,
    fontSize: SIZES.caption,
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 4,
    borderRadius: 3,
  },
  errorBanner: {
    flexDirection: 'row',
    backgroundColor: COLORS.error,
    padding: SPACING.s,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBannerText: {
    color: COLORS.white,
    marginLeft: SPACING.xs,
    fontSize: SIZES.body3,
  }
});

export default LiveCookingSession; 