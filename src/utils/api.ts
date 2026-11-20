import { preferredApiOrigin } from '../../shared/search-access';
import { getSessionToken } from '@/lib/session';
import { io, Socket } from 'socket.io-client';
import { Platform } from 'react-native';
import NetInfo from '@react-native-community/netinfo';

// Socket.io configuration
const SOCKET_CONFIG = {
  reconnection: true,
  reconnectionAttempts: 10,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 10000,
  timeout: 60000,
  transports: ['websocket', 'polling'],
  path: '/socket.io',
  forceNew: true,
  autoConnect: false
};

// Get the API URL from .env or use a fallback with local IP detection
export const getApiUrl = () => {
  if(Platform.OS==='web'&&typeof document!=='undefined'){
    const value=document.querySelector('meta[name="cuisine-api-origin"]')?.getAttribute('content');
    if(value){try{const url=new URL(value);if(url.protocol==='https:'||(url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname)))return url.origin;}catch{}}
  }
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const host = window.location.hostname;
    // Deployed pages always talk to their own origin. A local EXPO_PUBLIC_API_URL must not override that.
    if (host && host !== 'localhost' && host !== '127.0.0.1') return window.location.origin;
  }
  if (process.env.EXPO_PUBLIC_API_URL) {
    const configured=process.env.EXPO_PUBLIC_API_URL.replace(/\/$/, '');
    if (Platform.OS === 'android') return configured.replace('://localhost:', '://10.0.2.2:');
    if (Platform.OS === 'web' && typeof window !== 'undefined') return preferredApiOrigin(window.location.hostname, configured);
    return configured;
  }
  if (Platform.OS === 'web') {
    if (process.env.REACT_APP_API_URL) return process.env.REACT_APP_API_URL;
    if (typeof window !== 'undefined' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
      return window.location.origin;
    }
    return 'http://127.0.0.1:5556';
  }
  return Platform.OS === 'android' ? 'http://10.0.2.2:5556' : 'http://localhost:5556';
};

const SOCKET_URL = getApiUrl();
export const BASE_URL = `${getApiUrl()}/api`;
const MAX_RECONNECT_ATTEMPTS = 5;
const INITIAL_RECONNECT_DELAY = 1000;
const MAX_RECONNECT_DELAY = 10000;

export class SocketManager {
  private socket: Socket | null = null;
  private isConnecting: boolean = false;
  private reconnectAttempts: number = 0;
  private reconnectTimeout: NodeJS.Timeout | null = null;
  private heartbeatInterval: NodeJS.Timeout | null = null;
  private connectCallbacks: (() => void)[] = [];
  private disconnectCallbacks: ((reason: string) => void)[] = [];
  private MAX_RECONNECT_ATTEMPTS = 5;

  constructor() {
    // Listen for network state changes for reconnection
    // Only reconnect a socket a feature actually opened; loading the app must not open one, because
    // the hosted site has no socket server and would retry and log errors on every page.
    NetInfo.addEventListener(state => {
      if (state.isConnected && this.socket && !this.socket.connected) {
        console.log('Network available, attempting to reconnect socket...');
        this.connect().catch(err => {
          console.error('Error reconnecting socket:', err);
        });
      }
    });
  }

  public async connect(): Promise<void> {
    // Avoid multiple simultaneous connection attempts
    if (this.isConnecting) {
      console.log('Connection already in progress, skipping');
      return;
    }

    // If already connected, do nothing
    if (this.socket?.connected) {
      console.log('Socket already connected, skipping connect call');
      return;
    }

    this.isConnecting = true;
    console.log('Creating new socket connection to:', SOCKET_URL);
    console.log('Socket created, connecting...');

    try {
      // Clean up any existing socket
      if (this.socket) {
        console.log('Cleaning up existing socket');
        this.cleanupSocketHandlers();
        this.socket.disconnect();
        this.socket = null;
      }

      // Wait for network check
      const networkState = await NetInfo.fetch();
      if (!networkState.isConnected) {
        throw new Error('No network connection available');
      }

      // Create new socket
      this.socket = io(SOCKET_URL, {
        auth: { sessionToken: await getSessionToken(`${SOCKET_URL}/api/`) },
        transports: ['websocket'],
        reconnection: false, // We'll handle reconnection manually
        timeout: 10000,
        forceNew: true
      });

      // Setup socket event handlers
      this.setupSocketHandlers();

      // Wait for socket to connect or timeout
      await new Promise<void>((resolve, reject) => {
        const connectTimeout = setTimeout(() => {
          reject(new Error('Socket connection timeout'));
        }, 10000);

        this.socket?.once('connect', () => {
          clearTimeout(connectTimeout);
          resolve();
        });

        this.socket?.once('connect_error', (err) => {
          clearTimeout(connectTimeout);
          reject(err);
        });
      });

      // Start heartbeat
      this.startHeartbeat();
      
      // Reset reconnect attempts on successful connection
      this.reconnectAttempts = 0;
    } catch (error) {
      console.error('Socket connection error:', error);
      this.attemptReconnect();
      throw error;
    } finally {
      this.isConnecting = false;
    }
  }

  private setupSocketHandlers() {
    if (!this.socket) return;

    // Setup basic connection handlers
    this.socket.on('connect', () => {
      console.log('Socket connected successfully');
      console.log('Socket connected:', this.socket?.id);
      this.reconnectAttempts = 0;

      // Start heartbeat on connect
      this.startHeartbeat();
      
      // Notify all connect listeners
      this.connectCallbacks.forEach(callback => callback());
    });

    this.socket.on('disconnect', (reason) => {
      console.log('Socket disconnected:', reason);
      
      // Stop heartbeat on disconnect
      this.stopHeartbeat();

      // Try to reconnect on certain disconnection reasons
      if (reason === 'transport close' || reason === 'ping timeout') {
        console.log('Transport closed, attempting to reconnect...');
        this.attemptReconnect();
      }
      
      // Notify all disconnect listeners
      this.disconnectCallbacks.forEach(callback => callback(reason));
    });

    this.socket.on('connect_error', (error) => {
      console.error('Socket connection error:', error);
      this.attemptReconnect();
    });
    
    // Setup heartbeat acknowledgment
    this.socket.on('heartbeat-ack', () => {
      console.log('Heartbeat acknowledged');
    });
  }

  private startHeartbeat() {
    this.stopHeartbeat(); // Clear any existing interval
    
    this.heartbeatInterval = setInterval(() => {
      if (this.socket && this.socket.connected) {
        this.socket.emit('heartbeat');
      } else {
        this.stopHeartbeat();
      }
    }, 25000); // Send heartbeat every 25 seconds
  }

  private stopHeartbeat() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  }

  private cleanupSocketHandlers() {
    if (!this.socket) return;
    
    this.socket.off('connect');
    this.socket.off('disconnect');
    this.socket.off('connect_error');
    this.socket.off('heartbeat-ack');
  }

  private attemptReconnect(): void {
    if (this.isConnecting || this.socket?.connected) {
      return; // Don't attempt to reconnect if already connecting or connected
    }
    
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
    }
    
    this.reconnectAttempts++;
    
    if (this.reconnectAttempts > this.MAX_RECONNECT_ATTEMPTS) {
      console.log('Maximum reconnection attempts reached');
      return;
    }
    
    const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempts - 1), 30000);
    console.log(`Reconnection attempt ${this.reconnectAttempts}/${this.MAX_RECONNECT_ATTEMPTS} in ${delay}ms`);
    
    this.reconnectTimeout = setTimeout(async () => {
      try {
        // Check network state before attempting reconnection
        const networkState = await NetInfo.fetch();
        if (!networkState.isConnected) {
          console.log('No network connection available, delaying reconnect');
          this.attemptReconnect(); // Try again later
          return;
        }
        
        console.log(`Attempting reconnection #${this.reconnectAttempts}`);
        await this.connect();
      } catch (error) {
        console.error('Reconnection failed:', error);
        this.attemptReconnect(); // Try again with increased delay
      }
    }, delay);
  }

  public onConnect(callback: () => void): () => void {
    this.connectCallbacks.push(callback);
    return () => {
      this.connectCallbacks = this.connectCallbacks.filter(cb => cb !== callback);
    };
  }

  public onDisconnect(callback: (reason: string) => void): () => void {
    this.disconnectCallbacks.push(callback);
    return () => {
      this.disconnectCallbacks = this.disconnectCallbacks.filter(cb => cb !== callback);
    };
  }

  public getSocket(): Socket | null {
    return this.socket;
  }

  public isSocketConnected(): boolean {
    return this.socket?.connected ?? false;
  }
}

// Export singleton instance
export const socketManager = new SocketManager();

// Global socket status tracking to avoid duplicate listeners
let activeRecipeSearch = false;

/**
 * Stream recipes in real time using socket.io
 * @param {string} query - The search query
 * @param {(recipe: any) => void} onRecipe - Called for each recipe as it arrives
 * @param {() => void} onDone - Called when all recipes are sent
 * @param {(error: string) => void} onError - Called on error
 * @param {(message: string) => void} onStatus - Called on status update
 * @returns {() => void} - Function to cancel the search
 */
export function streamRecipes(
  query: string,
  onRecipe: (recipe: any) => void,
  onDone: () => void,
  onError?: (error: string) => void,
  onStatus?: (message: string) => void
): () => void {
  let currentSocket = socketManager.getSocket();
  let listenersAttached = false;
  let cancelRequested = false;
  let searchTimeout: NodeJS.Timeout | null = null;
  let searchComplete = false;

  // Increase timeout to give server more time to respond
  const SEARCH_TIMEOUT = 120000; // 120 seconds - doubled from previous value

  // Cleanup function for listeners
  const cleanupListeners = () => {
    if (currentSocket && listenersAttached) {
      console.log('streamRecipes: Cleaning up listeners');
      currentSocket.off('recipe', handleRecipe);
      currentSocket.off('searchResults', handleSearchResults);
      currentSocket.off('done', handleDone);
      currentSocket.off('status', handleStatus);
      currentSocket.off('error', handleError);
      listenersAttached = false;
    }
    
    if (searchTimeout) {
      clearTimeout(searchTimeout);
      searchTimeout = null;
    }
  };

  // Handle individual recipe
  const handleRecipe = (recipe: any) => {
    if (!cancelRequested) {
      onRecipe(recipe);
    }
  };

  // Handle searchResults (legacy/backward compatibility)
  const handleSearchResults = (data: { recipes: any[] }) => {
    console.log('Received searchResults event (legacy format)');
    if (cancelRequested) return;
    
    if (data && data.recipes && Array.isArray(data.recipes)) {
      data.recipes.forEach(recipe => {
        onRecipe(recipe);
      });
      handleDone();
    } else {
      handleError("Invalid search results format");
    }
  };

  // Handle done event
  const handleDone = () => {
    if (cancelRequested) return;
    
    searchComplete = true;
    console.log('streamRecipes: Search complete');
    
    if (searchTimeout) {
      clearTimeout(searchTimeout);
      searchTimeout = null;
    }
    
    onDone();
  };

  // Handle status messages
  const handleStatus = (message: string) => {
    if (cancelRequested) return;
    
    console.log('Recipe search status:', message);
    if (onStatus) {
      onStatus(message);
    }
  };

  // Handle errors
  const handleError = (error: string) => {
    if (cancelRequested) return;
    
    console.error('Recipe search error:', error);
    if (onError) {
      onError(error);
    }
  };

  // Set up listeners and send query
  const setupListenersAndSendQuery = () => {
    currentSocket = socketManager.getSocket();
    
    // Double-check socket is connected
    if (!currentSocket?.connected) {
      console.error('Socket not connected for search.');
      if (onError) onError('Socket not connected for search.');
      return;
    }
    
    // Clean up existing listeners to avoid duplicates
    cleanupListeners();

    // Attach new listeners
    console.log('streamRecipes: Attaching listeners and sending query.');
    
    currentSocket.on('recipe', handleRecipe);
    currentSocket.on('searchResults', handleSearchResults);
    currentSocket.on('done', handleDone);
    currentSocket.on('status', handleStatus);
    currentSocket.on('error', handleError);
    listenersAttached = true;

    // Set timeout for search
    searchTimeout = setTimeout(() => {
      if (!searchComplete) {
        console.log('Search timeout reached after', SEARCH_TIMEOUT/1000, 'seconds');
        handleError('Search timeout');
        cleanupListeners();
        onDone();
      }
    }, SEARCH_TIMEOUT);

    // Send the search query
    currentSocket.emit('searchRecipes', { query });
  };

  // Set up socket connection status handling
  const handleConnect = () => {
    if (!cancelRequested) {
      setupListenersAndSendQuery();
    }
  };

  const handleDisconnect = (reason: string) => {
    console.log('Socket disconnected during search:', reason);
    cleanupListeners();
    
    // If search hasn't completed and we're not cancelling, notify about the disconnection
    if (!searchComplete && !cancelRequested) {
      if (onError) onError(`Connection lost: ${reason}`);
      
      // We'll try to reconnect and resume search
      socketManager.onConnect(handleConnect);
    }
  };

  // Start the search now if socket is connected
  if (socketManager.isSocketConnected()) {
    setupListenersAndSendQuery();
  } else {
    // Try to connect and set up a listener for when connection is established
    console.log('Socket not connected, attempting to connect...');
    socketManager.connect()
      .then(() => {
        if (!cancelRequested) {
          setupListenersAndSendQuery();
        }
      })
      .catch(err => {
        console.error('Error connecting socket for search:', err);
        if (onError) onError(`Connection error: ${err.message}`);
        onDone();
      });
  }

  // Attach disconnect listener
  const removeDisconnectListener = socketManager.onDisconnect(handleDisconnect);

  // Return a function that can be called to cancel the search
  return () => {
    console.log('streamRecipes: Cancelling search / cleaning up listeners.');
    cancelRequested = true;
    cleanupListeners();
    removeDisconnectListener();
  };
}

export async function generateRecipe(ingredients: string[], dietaryPreferences: string, style: string) {
  try {
    const res = await fetch(`${BASE_URL}/recipes/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ingredients, dietaryPreferences, style }),
    });
    
    if (!res.ok) {
      const errorText = await res.text();
      throw new Error(`Failed to generate recipe: ${res.status} ${errorText}`);
    }
    
    return res.json();
  } catch (error) {
    console.error('Error generating recipe:', error);
    throw error;
  }
}

export async function generateMealPlan(goals: string, days: number, preferences: string) {
  try {
    const res = await fetch(`${BASE_URL}/mealplan/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ goals, days, preferences }),
    });
    
    if (!res.ok) {
      const errorText = await res.text();
      throw new Error(`Failed to generate meal plan: ${res.status} ${errorText}`);
    }
    
    return res.json();
  } catch (error) {
    console.error('Error generating meal plan:', error);
    throw error;
  }
}

export async function textToSpeech(text: string) {
  const token = await getSessionToken(getApiUrl());
  const res = await fetch(`${getApiUrl()}/api/voice/tts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ text }),
  });
  if (!res.ok) throw new Error('English voice is unavailable.');
  return res.json() as Promise<{ audioBase64: string }>;
}

export async function speechToText(audioBase64: string) {
  const token = await getSessionToken(getApiUrl());
  const res = await fetch(`${getApiUrl()}/api/voice/stt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ audioBase64 }),
  });
  if (!res.ok) throw new Error('Speech could not be transcribed.');
  return res.json() as Promise<{ transcript: string }>;
}

export async function assistantMessage(messages: { role: string; content: string }[]) {
  const token = await getSessionToken(getApiUrl());
  const res = await fetch(`${getApiUrl()}/api/assistant/message`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ messages }),
  });
  if (!res.ok) throw new Error('The assistant could not answer.');
  return res.json() as Promise<{ reply: string }>;
}

export async function getLeaderboard() {
  try {
    const res = await fetch(`${BASE_URL}/leaderboard`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
    });
    
    if (!res.ok) {
      const errorText = await res.text();
      throw new Error(`Failed to get leaderboard: ${res.status} ${errorText}`);
    }
    
    return res.json();
  } catch (error) {
    console.error('Error getting leaderboard:', error);
    throw error;
  }
}