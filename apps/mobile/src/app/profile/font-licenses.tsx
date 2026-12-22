import { AppText as Text } from '@/components/app-text';
import { Screen } from '@/components/screen';
import { typography } from '@/theme';
import notices from '../../../assets/fonts/licenses.json';

export default function FontLicenses() {
  return <Screen title="Font licenses" backFallback="/profile">
    {Object.values(notices).map(notice => <Text key={notice} selectable style={typography.description}>{notice}</Text>)}
  </Screen>;
}
