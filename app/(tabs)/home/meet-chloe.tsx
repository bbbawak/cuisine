import { router } from 'expo-router';
import { View } from 'react-native';
import { MeetChloe } from '@/features/assistant/MeetChloe';
import { openChloeMode } from '@/features/assistant/openAssistant';

export default function MeetChloeScreen() {
  return (
    <View style={{ flex: 1, minHeight: '100%' }}>
      <MeetChloe
        onClose={() => router.back()}
        onTry={() => openChloeMode({ returnTo: { pathname: '/home/meet-chloe' } })}
      />
    </View>
  );
}
