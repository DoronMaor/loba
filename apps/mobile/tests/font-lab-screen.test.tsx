import { fireEvent, render, screen } from '@testing-library/react-native';
import { FontLabScreen } from '@/features/font-lab/font-lab-screen';

let mockReady = true;
let mockError: Error | null = null;
jest.mock('@/components/screen', () => ({
  Screen: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
jest.mock('react-native-reanimated', () => require('./motion-mock'));
jest.mock('@/animations/motion-preferences', () => ({ useReducedMotion: () => true }));
jest.mock('@/features/font-lab/font-candidates', () => ({
  englishFonts: [{ id: 'sys', label: 'System' }, { id: 'en', label: 'English Serif', family: 'EnglishSerif' }],
  hebrewFonts: [{ id: 'sys', label: 'System' }, { id: 'he', label: 'Hebrew Serif', family: 'HebrewSerif' }],
  useFontLabFonts: () => ({ ready: mockReady, error: mockError }),
}), { virtual: true });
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
  await fireEvent.press(screen.getByLabelText('Hebrew: Hebrew Serif'));
  expect(screen.getByText('התחנה הבאה: העירייה')).toHaveStyle({ writingDirection: 'rtl', fontFamily: 'HebrewSerif' });
  expect(screen.getByText('- / Hebrew Serif')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('English: English Serif'));
  expect(screen.getByText('Next stop: City Hall')).toHaveStyle({ writingDirection: 'ltr', fontFamily: 'EnglishSerif' });
  expect(screen.getByText('English Serif / Hebrew Serif')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('English: System'));
  expect(screen.getByText('System / Hebrew Serif')).toBeTruthy();
});

test.each(['loading', 'error'])('only the system face can be picked during %s', async state => {
  mockReady = false;
  if (state === 'error') mockError = new Error('Font read failed');
  await render(<FontLabScreen />);
  expect(screen.getByLabelText('Hebrew: Hebrew Serif')).toBeDisabled();
  await fireEvent.press(screen.getByLabelText('English: System'));
  expect(screen.getByText('System / -')).toBeTruthy();
});
