import { AtlasHeading, AtlasRule, atlasCopy as t } from '@/components/fold-atlas';
import { AppText as Text } from '@/components/app-text';
import { View } from 'react-native';
import { Screen } from '@/components/screen';
import { atlas,typography } from '@/theme';
import notices from '../../../assets/fonts/licenses.json';

export default function FontLicenses() {
  return <Screen backFallback="/profile" contentStyle={{ backgroundColor:atlas.paper, gap:atlas.rowGap }}>
    <AtlasHeading eyebrow={t('Rider notebook','פנקס הנסיעות')} title={t('Font licenses','רישיונות גופנים')} />
    {Object.entries(notices).map(([family,notice]) => <View key={family} style={{gap:atlas.rowGap}}><AtlasRule /><Text accessibilityRole="header" style={typography.cardTitle}>{family}</Text><Text selectable style={typography.description}>{notice}</Text></View>)}
  </Screen>;
}
