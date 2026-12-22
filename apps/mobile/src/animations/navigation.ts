import { interfaceIsRTL } from '@/theme/interface-locale';
import { Platform } from 'react-native';

// Android's native slide resources use physical X offsets. On iOS the right
// slide resolves to UIKit's default push, which already mirrors for RTL.
export function routeAnimation(
  reduceMotion: boolean | null,
  platform = Platform.OS,
  rtl = interfaceIsRTL(),
) {
  if (reduceMotion !== false) return 'none';
  return platform === 'android' && rtl ? 'slide_from_left' : 'slide_from_right';
}
