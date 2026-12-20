import { useLocalSearchParams } from 'expo-router';
import { DiscoverPlaces } from '@/features/discovery/DiscoverPlaces';
import { DiscoveryScreen } from '@/features/discovery/DiscoveryScreen';

export default function DiscoverRoute() {
  const { clips } = useLocalSearchParams<{ clips?: string }>();
  if (clips === '1') return <DiscoveryScreen />;
  return <DiscoverPlaces />;
}
