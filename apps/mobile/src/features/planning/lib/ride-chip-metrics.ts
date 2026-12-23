import { Platform } from 'react-native';
// Paint a compact chip inside a full-size touch target.
export const rideChipHeight = 28;
export const rideChipTouchSize = Platform.OS === 'android' ? 48 : 44;
export const rideChipTopInset = 2;
