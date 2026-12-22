import { fireEvent, render, screen } from '@testing-library/react-native';
import { FontLabScreen } from '@/features/font-lab/font-lab-screen';

let mockReady = true;
let mockError: Error | null = null;
jest.mock('@/components/screen', () => ({
  Screen: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
jest.mock('react-native-reanimated', () => require('./motion-mock'));
jest.mock('@/animations/motion-preferences', () => ({ useReducedMotion: () => true }));
jest.mock('expo-font', () => ({
  useFonts: () => [mockReady, mockError],
}));
jest.mock('@/features/font-lab/font-lab-results', () => ({
  FontLabResults: ({ english, hebrew }: { english?: string; hebrew?: string }) => {
    const { Text } = require('react-native');
    return <Text>{[english ?? '-', hebrew ?? '-'].join(' / ')}</Text>;
  },
}), { virtual: true });

beforeEach(() => { mockReady = true; mockError = null; });

test('separate picks update only the matching direction and face and are passed to the report', async () => {
  await render(<FontLabScreen />);
  expect(screen.getByText('- / -')).toBeTruthy();
  expect(screen.getByLabelText('English: Rubik')).toBeTruthy();
  expect(screen.getByLabelText('Hebrew: Assistant')).toBeTruthy();
  expect(screen.getByLabelText('English: Inter')).toBeTruthy();
  expect(screen.getByLabelText('Hebrew: Heebo')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Hebrew: Rubik'));
  expect(screen.getByText('התחנה הבאה: העירייה')).toHaveStyle({ writingDirection: 'rtl', fontFamily: 'LobaLabRubik' });
  expect(screen.getByText('- / Rubik')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('English: Assistant'));
  expect(screen.getByText('Next stop: City Hall')).toHaveStyle({ writingDirection: 'ltr', fontFamily: 'LobaLabAssistant' });
  expect(screen.getByText('Assistant / Rubik')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('English: System'));
  expect(screen.getByText('System / Rubik')).toBeTruthy();
});

test.each(['loading', 'error'])('only the system face can be picked during %s', async state => {
  mockReady = false;
  if (state === 'error') mockError = new Error('Font read failed');
  await render(<FontLabScreen />);
  expect(screen.getByLabelText('Hebrew: Rubik')).toBeDisabled();
  await fireEvent.press(screen.getByLabelText('English: System'));
  expect(screen.getByText('System / -')).toBeTruthy();
});

test('ten bundled fonts per script plus System, with offline production notices', async () => {
  await render(<FontLabScreen />);
  expect(screen.getAllByLabelText(/^English: /)).toHaveLength(11);
  expect(screen.getAllByLabelText(/^Hebrew: /)).toHaveLength(11);
  await fireEvent.press(screen.getByLabelText('Hebrew: IBM Plex Sans Hebrew'));
  expect(screen.getByText('התחנה הבאה: העירייה')).toHaveStyle({fontFamily: 'LobaLabIBMPlexSansHebrew'});
  await fireEvent.press(screen.getByText('Font licenses'));
  expect(screen.getAllByText(/SIL OPEN FONT LICENSE/i)).toHaveLength(14);
});
