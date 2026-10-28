import NetInfo, { NetInfoState } from '@react-native-community/netinfo';

/**
 * Adds a network status listener and returns an unsubscribe function
 * @param callback Function to call when network status changes
 * @returns Function to unsubscribe from network status updates
 */
export const addNetworkListener = (callback: (connected: boolean) => void) => {
  return NetInfo.addEventListener((state: NetInfoState) => {
    callback(state.isConnected ?? false);
  });
};

/**
 * Checks if the device is currently connected to the internet
 * @returns Promise that resolves to true if connected, false otherwise
 */
export const isNetworkConnected = async (): Promise<boolean> => {
  const state = await NetInfo.fetch();
  return state.isConnected ?? false;
}; 