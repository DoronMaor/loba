import { StyleSheet, View } from 'react-native';
import { interfaceIsRTL } from '@/i18n/interface-locale';
import { themedStyles, useTheme } from '@/theme';
import { Wordmark } from '../brand/wordmark';
import { Icon } from '../icons/icon';
import { AppText as Text } from './app-text';

export function CompactBrand() {
  const styles = useStyles();
  return <View style={styles.brand}><Wordmark size={18} /></View>;
}

export function Section({title}: {title: string}) {
  const styles = useStyles();
  return <Text accessibilityRole="header" variant="atlasKicker" style={styles.section}>{title}</Text>;
}

export function Disclosure() {
  const { atlas } = useTheme();
  return <View style={{transform: [{rotate: interfaceIsRTL() ? '90deg' : '-90deg'}]}}>
    <Icon name="chevronDown" size={19} strokeWidth={3} color={atlas.muted} />
  </View>;
}

const useStyles = themedStyles(({ colors }) => StyleSheet.create({
  brand: {backgroundColor: colors.dark, borderRadius: 18, paddingHorizontal: 11, paddingVertical: 8},
  section: {marginTop: 16, marginStart: 12, fontSize: 15},
}));
