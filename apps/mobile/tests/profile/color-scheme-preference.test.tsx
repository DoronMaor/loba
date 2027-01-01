import React, { useState, type ReactNode } from 'react';
import { Appearance, AppState, Platform, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { setColorSchemePreference, applyColorSchemePreference, useResolvedColorScheme } from '@/theme/color-scheme';
import { AppColorSchemeContext, themes } from '@/theme';
import { ProfileScreen } from '@/features/profile/screens/profile-screen';

jest.unmock('react-native/Libraries/Utilities/useColorScheme');

const mockFile = { exists: false, content: '', create() { this.exists = true; }, write(value: string) { this.content = value; }, textSync() { return this.content; } };
jest.mock('expo-file-system', () => ({
  Paths: { document: '/mock-doc' },
  File: jest.fn(() => mockFile),
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn() },
  useIsFocused: () => true,
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }) }));
jest.mock('react-native-reanimated', () => require('../helpers/motion-mock'));

function wrapper({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } }));
  const scheme = useResolvedColorScheme();
  return <AppColorSchemeContext.Provider value={scheme}>
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  </AppColorSchemeContext.Provider>;
}

afterEach(() => {
  jest.restoreAllMocks();
});

test('applyColorSchemePreference clears the override for System and applies explicit schemes', () => {
  const spy = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
  applyColorSchemePreference('system');
  expect(spy).toHaveBeenLastCalledWith('auto');
  applyColorSchemePreference('dark');
  expect(spy).toHaveBeenLastCalledWith('dark');
  applyColorSchemePreference('light');
  expect(spy).toHaveBeenLastCalledWith('light');
});

test('Profile screen updates and persists light, dark, and system appearance options', async () => {
  const spy = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
  setColorSchemePreference('system');
  const view = await render(<ProfileScreen />, { wrapper });
  try {
    expect(screen.getByRole('radio', { name: 'System' }).props.accessibilityState.checked).toBe(true);
    for (const [index, name] of ['System', 'Light', 'Dark'].entries()) {
      await fireEvent(screen.getByRole('radio', {name}), 'layout', {
        nativeEvent: {layout: {x: 3 + index * 90, y: 3, width: 90, height: 44}},
      });
    }
    const [fill] = screen.getAllByTestId('selection-fill', {includeHiddenElements: true});
    expect(fill).toHaveStyle({start: 3});

    await fireEvent.press(screen.getByRole('radio', { name: 'Dark' }));
    expect(fill).toHaveStyle({start: 183, backgroundColor: themes.dark.atlas.action});
    expect(mockFile.content).toBe('dark');
    expect(spy).toHaveBeenLastCalledWith('dark');
    expect(screen.getByRole('radio', { name: 'Dark' }).props.accessibilityState.checked).toBe(true);
    expect(StyleSheet.flatten(screen.getByText('Appearance').props.style).color).toBe(themes.dark.atlas.ink);

    await fireEvent.press(screen.getByRole('radio', { name: 'Light' }));
    expect(fill).toHaveStyle({start: 93, backgroundColor: themes.light.atlas.action});
    expect(mockFile.content).toBe('light');
    expect(spy).toHaveBeenLastCalledWith('light');
    expect(StyleSheet.flatten(screen.getByText('Appearance').props.style).color).toBe(themes.light.atlas.ink);

    await fireEvent.press(screen.getByRole('radio', { name: 'System' }));
    expect(mockFile.content).toBe('system');
    expect(spy).toHaveBeenLastCalledWith('auto');
  } finally {
    await view.unmount();
  }
});

test('Android foreground refreshes the cached System scheme without changing the saved preference', async () => {
  const platform = Platform.OS;
  Platform.OS = 'android';
  const scheme = jest.spyOn(Appearance, 'getColorScheme').mockReturnValue('light');
  const apply = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
  const events = jest.spyOn(AppState, 'addEventListener');
  try {
    setColorSchemePreference('system');
    const view = await render(<ProfileScreen />, { wrapper });
    const resume = events.mock.calls.find(([event]) => event === 'change')![1];
    apply.mockImplementation(() => { scheme.mockReturnValue('dark'); });
    await act(() => { resume('active'); });
    expect(apply).toHaveBeenLastCalledWith('auto');
    expect(StyleSheet.flatten(screen.getByText('Appearance').props.style).color).toBe(themes.dark.atlas.ink);
    expect(screen.getByRole('radio', { name: 'System' }).props.accessibilityState.checked).toBe(true);
    await view.unmount();
  } finally {
    Platform.OS = platform;
  }
});

test('System updates the mounted Profile when device appearance changes', async () => {
  jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
  const scheme = jest.spyOn(Appearance, 'getColorScheme').mockReturnValue('light');
  let notify: (event: { colorScheme: 'dark' }) => void = () => {};
  jest.spyOn(Appearance, 'addChangeListener').mockImplementation(listener => {
    notify = listener;
    return { remove: jest.fn() };
  });
  setColorSchemePreference('system');
  const view = await render(<ProfileScreen />, { wrapper });
  try {
    expect(StyleSheet.flatten(screen.getByText('Appearance').props.style).color).toBe(themes.light.atlas.ink);
    await act(() => {
      scheme.mockReturnValue('dark');
      notify({ colorScheme: 'dark' });
    });
    expect(StyleSheet.flatten(screen.getByText('Appearance').props.style).color).toBe(themes.dark.atlas.ink);
    expect(screen.getByRole('radio', { name: 'System' }).props.accessibilityState.checked).toBe(true);
  } finally {
    await view.unmount();
  }
});
