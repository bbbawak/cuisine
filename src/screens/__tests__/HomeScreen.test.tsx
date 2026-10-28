import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import HomeScreen from '../HomeScreen';
import { saveRecentSearch, getRecentSearches } from '../../utils/offline';
import { streamRecipes } from '../../utils/api';

// Mock the dependencies
jest.mock('../../utils/offline');
jest.mock('../../utils/api');
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({
    navigate: jest.fn(),
  }),
}));

describe('HomeScreen', () => {
  beforeEach(() => {
    // Reset all mocks before each test
    jest.clearAllMocks();
    
    // Mock implementation for getRecentSearches
    (getRecentSearches as jest.Mock).mockResolvedValue(['pasta', 'chicken']);
    
    // Mock implementation for streamRecipes
    (streamRecipes as jest.Mock).mockImplementation((query, onRecipe, onComplete, onError) => {
      onRecipe({ id: '1', title: 'Test Recipe' });
      onComplete();
      return () => {}; // Return cleanup function
    });
  });

  it('renders correctly', () => {
    const { getByPlaceholderText } = render(<HomeScreen />);
    expect(getByPlaceholderText('Search recipes, cuisines, diets...')).toBeTruthy();
  });

  it('shows recent searches when input is focused', async () => {
    const { getByPlaceholderText, getByText } = render(<HomeScreen />);
    const searchInput = getByPlaceholderText('Search recipes, cuisines, diets...');
    
    fireEvent.focus(searchInput);
    
    await waitFor(() => {
      expect(getByText('Recent Searches')).toBeTruthy();
      expect(getByText('pasta')).toBeTruthy();
      expect(getByText('chicken')).toBeTruthy();
    });
  });

  it('performs search when submitting search query', async () => {
    const { getByPlaceholderText, getByText } = render(<HomeScreen />);
    const searchInput = getByPlaceholderText('Search recipes, cuisines, diets...');
    
    fireEvent.changeText(searchInput, 'pasta');
    fireEvent(searchInput, 'submitEditing');
    
    await waitFor(() => {
      expect(streamRecipes).toHaveBeenCalledWith(
        'pasta',
        expect.any(Function),
        expect.any(Function),
        expect.any(Function)
      );
    });
  });

  it('saves search query to recent searches', async () => {
    const { getByPlaceholderText } = render(<HomeScreen />);
    const searchInput = getByPlaceholderText('Search recipes, cuisines, diets...');
    
    fireEvent.changeText(searchInput, 'new search');
    fireEvent(searchInput, 'submitEditing');
    
    await waitFor(() => {
      expect(saveRecentSearch).toHaveBeenCalledWith('new search');
    });
  });

  it('shows offline banner when offline', async () => {
    const { getByText } = render(<HomeScreen />);
    
    // Simulate offline state
    const mockNetInfo = require('@react-native-community/netinfo');
    mockNetInfo.addEventListener.mockImplementation((callback) => {
      callback({ isConnected: false });
      return () => {};
    });
    
    await waitFor(() => {
      expect(getByText('You\'re offline. Some features may be limited.')).toBeTruthy();
    });
  });
}); 