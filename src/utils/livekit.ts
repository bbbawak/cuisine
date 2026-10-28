import { Room, RoomOptions, RoomEvent, ConnectionState, VideoPresets } from 'livekit-client';
import { registerGlobals } from '@livekit/react-native-webrtc';
import { Platform } from 'react-native';

// Initialize WebRTC globals
registerGlobals();

// Configuration and constants
const MAX_RECONNECT_ATTEMPTS = 3;
const CONNECT_TIMEOUT_MS = 15000;
const isDevelopment = process.env.NODE_ENV === 'development' || __DEV__;

export const roomOptions: RoomOptions = {
  adaptiveStream: true,
  dynacast: true,
  audioCaptureDefaults: {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true
  },
  videoCaptureDefaults: {
    resolution: {
      width: 640,
      height: 480,
      frameRate: 24
    }
  },
  // More resilient connection options
  disconnectOnPageLeave: false
};

/**
 * Connect to a LiveKit room with retry logic
 */
export async function connectToRoom(url: string, token: string): Promise<Room> {
  console.log('Connecting to LiveKit with URL:', url);
  
  let attempts = 0;
  let lastError: Error | null = null;
  
  // Try connecting multiple times if needed
  while (attempts < MAX_RECONNECT_ATTEMPTS) {
    attempts++;
    
    try {
      // Create a new room
      const room = new Room(roomOptions);
            
      // Set up timeout for connection
      const connectPromise = room.connect(url, token, {
        autoSubscribe: true
      });
      
      // Use a timeout promise to avoid hanging forever
      const timeoutPromise = new Promise<Room>((_, reject) => {
        setTimeout(() => {
          reject(new Error(`Connection timeout after ${CONNECT_TIMEOUT_MS}ms`));
        }, CONNECT_TIMEOUT_MS);
      });
      
      // Wait for either connection or timeout
      await Promise.race([connectPromise, timeoutPromise]);
      
      // Set up connection state change handler
      room.on(RoomEvent.ConnectionStateChanged, (state: ConnectionState) => {
        console.log('LiveKit Connection state changed:', state);
      });
      
      console.log('Successfully connected to LiveKit room');
      return room;
    } catch (error) {
      lastError = error as Error;
      console.error(`LiveKit connection attempt ${attempts} failed:`, error);
      
      // If not on the last attempt, wait before retrying
      if (attempts < MAX_RECONNECT_ATTEMPTS) {
        console.log(`Retrying LiveKit connection in ${2000 * attempts}ms...`);
        await new Promise(resolve => setTimeout(resolve, 2000 * attempts));
      }
    }
  }
  
  // If we get here, all attempts failed
  if (isDevelopment) {
    console.warn('DEV MODE: Using fallback dummy room for development');
    return createDummyRoomForDevelopment();
  }
  
  throw new Error(`Failed to connect to LiveKit after ${MAX_RECONNECT_ATTEMPTS} attempts: ${lastError?.message}`);
}

/**
 * Creates a dummy room object for development purposes
 * This allows testing the UI without an actual LiveKit server
 */
function createDummyRoomForDevelopment(): Room {
  const room = new Room(roomOptions);
  
  // Mock successful connection
  Object.defineProperty(room, 'state', {
    get: () => ConnectionState.Connected
  });
  
  // Mock methods to prevent errors
  room.localParticipant = {
    setCameraEnabled: async () => true,
    setMicrophoneEnabled: async () => true,
  } as any;
  
  return room;
}

const setupRoomHandlers = (room: Room) => {
  // Connection state monitoring
  room.on(RoomEvent.ConnectionStateChanged, (state: ConnectionState) => {
    console.log('LiveKit Connection state changed:', state);
    
    if (state === ConnectionState.Disconnected) {
      console.log('Disconnected from room');
    } else if (state === ConnectionState.Connected) {
      console.log('Connected to room');
    }
  });

  room.on(RoomEvent.Disconnected, () => {
    console.log('Disconnected from room');
  });

  room.on(RoomEvent.Reconnecting, () => {
    console.log('Reconnecting to room...');
  });

  room.on(RoomEvent.Reconnected, () => {
    console.log('Reconnected to room');
  });
};

const handleTokenRefresh = async () => {
  // Implementation needed
};

const handleReconnection = () => {
  // Implementation needed
};

const handleDisconnection = async () => {
  // Implementation needed
}; 