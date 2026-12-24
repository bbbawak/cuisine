import { useLocalSearchParams } from 'expo-router';
import { DiscoverPlaces } from '@/features/discovery/DiscoverPlaces';
import { DiscoveryScreen } from '@/features/discovery/DiscoveryScreen';
import { discoverFeedFormat, shouldShowDiscoverPlaces } from '../../../shared/discover-places';

export default function DiscoverRoute() {
  const params = useLocalSearchParams<{ places?: string; clips?: string; preferences?: string; start?: string }>();
  return shouldShowDiscoverPlaces(params) ? <DiscoverPlaces /> : <DiscoveryScreen format={discoverFeedFormat(params)} />;
}
