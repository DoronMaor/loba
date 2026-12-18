import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

export function confirmSelection() {
  if (Platform.OS === 'web') return;
  void Haptics.selectionAsync().catch(() => {});
}
