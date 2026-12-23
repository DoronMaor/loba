import * as Haptics from 'expo-haptics';
import { AppState, Platform } from 'react-native';

type Feedback = 'selection' | 'light' | 'warning' | 'success';

const androidFeedback = {
  selection: Haptics.AndroidHaptics.Segment_Tick,
  light: Haptics.AndroidHaptics.Virtual_Key,
  warning: Haptics.AndroidHaptics.Context_Click,
  success: Haptics.AndroidHaptics.Confirm,
};

const iosFeedback = {
  selection: () => Haptics.selectionAsync(),
  light: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft),
  warning: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning),
  success: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
};

export function playHaptic(feedback: Feedback) {
  if (AppState.currentState === 'background' || AppState.currentState === 'inactive') return;
  if (Platform.OS === 'android') {
    void Haptics.performAndroidHapticsAsync(androidFeedback[feedback]).catch(() => {});
  } else if (Platform.OS === 'ios') {
    void iosFeedback[feedback]().catch(() => {});
  }
}

export function confirmSelection() {
  playHaptic('selection');
}
