import { render, screen } from '@testing-library/react-native';
import { AppText, FontAvailability, useInputTypeface } from '@/components/ui/app-text';
import { faceFor } from '@/theme/typography';
import { TextInput } from 'react-native';

test('uses real offline weights, preserving the closest available Hebrew bold', () => {
  expect(faceFor(false, '800').fontFamily).toBe('Inter800');
  expect(faceFor(true, '800').fontFamily).toBe('IBMPlexSansHebrew700');
});

test('one mixed route label retains both scripts and inherits emphasis', async () => {
  await render(<AppText accessibilityLabel="Route 18 תל אביב" style={{fontWeight:'600'}}>Route 18 תל אביב</AppText>);
  expect(screen.getByLabelText('Route 18 תל אביב')).toHaveStyle({fontFamily:'Inter600'});
  expect(screen.getByText('תל אביב')).toHaveStyle({fontFamily:'IBMPlexSansHebrew600'});
});

function Query({ value }: {value: string}) {
  return <TextInput accessibilityLabel="Station search" value={value} style={useInputTypeface(value)} />;
}
test('keeps a single editable field, including mixed search and font load failure', async () => {
  const view = await render(<Query value="תל אביב 18" />);
  expect(screen.getByLabelText('Station search')).toHaveStyle({fontFamily:'IBMPlexSansHebrew400'});
  await view.rerender(<FontAvailability.Provider value={false}><Query value="Station" /></FontAvailability.Provider>);
  expect(screen.getByLabelText('Station search').props.style).toBeUndefined();
});

test('ships both selected families and every registered static weight', () => {
  const {fontSources} = require('@/theme/typography');
  expect(Object.keys(fontSources).sort()).toEqual(
    [...[400,500,600,700,800,900].map(n => 'Inter'+n),
     ...[400,500,600,700].map(n => 'IBMPlexSansHebrew'+n)].sort());
});
