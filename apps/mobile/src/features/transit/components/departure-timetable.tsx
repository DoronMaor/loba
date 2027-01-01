import { message } from '@/i18n/interface-locale';
import { useWindowDimensions, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/app-text';
import { atlasCopy as t } from '@/i18n/interface-locale';
import { themedStyles } from '@/theme/index';
import { typeSize, typeWeight } from '@/theme/typography';
import type { TransitDeparture } from '@/services/transit/transit';

// Status text is supplied by the adapter. Only translate known vocabulary.
function timetableStatus(status: string) {
  if (status === 'Scheduled') return message('scheduled');
  if (status === 'On time') return message('onTime');
  const delay = /^\+(\d+) min$/.exec(status);
  return delay ? t(status, 'איחור של ' + delay[1] + ' דק׳') : status;
}

export function Timetable({ rows, source = 'sample' }: { rows: readonly TransitDeparture[]; source?: 'sample' | 'scheduled' }) {
  const s = useStyles();
  const { width, fontScale } = useWindowDimensions();
  const stacked = width / Math.max(1,fontScale) < 380;
  const headings = [message('line'),message('scheduled'),message('expected'),message('status')];
  return <View style={s.section}>
    {!stacked && <View style={s.between}>{headings.map(label => <Text key={label} style={[s.column,s.caption]}>{label}</Text>)}</View>}
    {rows.map((row,index) => {
      const expected = row.status === 'Scheduled' ? null : row.expected;
      const status = timetableStatus(row.status);
      return <View key={row.line+':'+row.time+':'+index} accessible
      accessibilityLabel={[row.line,headings[1]+' '+row.time,expected ? headings[2]+' '+expected : message('noPrediction'),status,...(source === 'sample' ? [message('simulated')] : [])].join(', ')}
      style={[s.between,s.schedule,stacked && s.stack]}>
      {[row.line,row.time,expected ?? message('noPrediction'),status].map((value,i) => <Text key={i}
        style={[!stacked && s.column,i === 0 || i === 2 ? s.title : s.secondary]}>
        {stacked ? headings[i]+' · ' : ''}{value}</Text>)}
    </View>;})}
  </View>;
}

const useStyles = themedStyles(({ colors, atlas }) => StyleSheet.create({
  section: { gap: 10 },
  title: { color: colors.ink, fontSize: typeSize.body, fontWeight: typeWeight.bold },
  caption: { color: colors.inkSubtle, fontSize: typeSize.tiny },
  secondary: { color: colors.inkSubtle, fontSize: typeSize.hint },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 7 },
  schedule: { paddingVertical: 10, borderBottomWidth:StyleSheet.hairlineWidth, borderColor:atlas.rule },
  stack: {flexDirection:'column',alignItems:'flex-start'}, column:{flex:1,minWidth:0},
}));
