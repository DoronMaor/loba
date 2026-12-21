import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform, Share } from 'react-native';
import { FontLabResults } from '../src/features/font-lab/font-lab-results';

const picks = { english: 'Lora', hebrew: 'Heebo' };
const expected = 'Loba font picks\nEnglish: Lora\nHebrew: Heebo';
const os = Platform.OS;
const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
afterEach(() => {
  Platform.OS = os;
  if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard);
  else Reflect.deleteProperty(navigator, 'clipboard');
  jest.restoreAllMocks();
});

test.each([{}, { english: 'Lora' }, { hebrew: 'Heebo' }])('requires both labels: %p', async (partial) => {
  const share = jest.spyOn(Share, 'share');
  await render(<FontLabResults {...partial} />);
  await fireEvent.press(screen.getByRole('button', { disabled: true }));
  expect(share).not.toHaveBeenCalled();
});

test.each([Share.sharedAction, Share.dismissedAction] as const)('native action %s never implies delivery', async action => {
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action });
  await render(<FontLabResults {...picks} />);
  expect(screen.getByText(expected)).toHaveProp('selectable', true);
  expect(share).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Share font picks' }));
  expect(share).toHaveBeenCalledWith({ message: expected });
  expect(screen.getByText('Paste your picks into your chat with Dot.')).toBeTruthy();
});

test.each([true, false])('web reports copy success only when write succeeds: %p', async success => {
  Platform.OS = 'web';
  const writeText = success ? jest.fn().mockResolvedValue(undefined) : jest.fn().mockRejectedValue(new Error('blocked'));
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  await render(<FontLabResults {...picks} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Copy font picks' }));
  expect(writeText).toHaveBeenCalledWith(expected);
  expect(screen.getByText(success ? /^Copied\./ : /^Select the text/)).toBeTruthy();
});
