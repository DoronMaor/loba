import { AppText as Text } from '@/components/app-text';
import { View } from 'react-native';
import { Screen } from '@/components/screen';
import { typography } from '@/theme';
import notices from '../../../assets/fonts/licenses.json';

export default function FontLicenses() {
  return <Screen title="Font licenses" backFallback="/profile">
    {Object.entries(notices).map(([family,notice]) => <View key={family} style={{gap:8}}><Text accessibilityRole="header" style={typography.cardTitle}>{family}</Text><Text selectable style={typography.description}>{notice}</Text></View>)}
  </Screen>;
}
