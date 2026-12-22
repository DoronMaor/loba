import { AccessibilityInfo, Platform, type HostInstance } from 'react-native';

// Restore only the opener that launched this surface. Never focus during a push.
export function restoreMapFocus(getTarget: () => HostInstance | number | null | undefined) {
  requestAnimationFrame(() => {
    if (Platform.OS === 'web') {
      const target = getTarget();
      if (target && typeof target !== 'number') target.focus?.();
      return;
    }
    void AccessibilityInfo.isScreenReaderEnabled().then(enabled => {
      const target = getTarget();
      if (!enabled || !target) return;
      if (typeof target === 'number') AccessibilityInfo.setAccessibilityFocus(target);
      else AccessibilityInfo.sendAccessibilityEvent(target, 'focus');
    }).catch(() => {});
  });
}
