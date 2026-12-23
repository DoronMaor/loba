import React from 'react';
import { act, renderHook } from '@testing-library/react-native';
import { focusManager } from '@tanstack/react-query';
import { usePassages } from '../../src/features/transit/components/line-stops';
import { transitApi } from '../../src/services/transit/transit';
let mockScreenFocused = true;
jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) => require('react').useEffect(
    () => mockScreenFocused ? effect() : undefined, [effect, mockScreenFocused]),
}));
jest.mock('react-native-reanimated', () => require('../helpers/motion-mock'));
test('passage clock stops behind pushed screen and while inactive, then refreshes current time', async () => {
  jest.useFakeTimers();
  const rows = jest.spyOn(transitApi, 'getLinePassages');
  focusManager.setFocused(true);
  const {rerender, unmount} = await renderHook(() => usePassages('51','1',false));
  mockScreenFocused = false;
  await rerender(undefined);
  rows.mockClear();
  await act(() => jest.advanceTimersByTime(91000));
  expect(rows).not.toHaveBeenCalled();
  mockScreenFocused = true;
  await rerender(undefined);
  expect(rows.mock.lastCall?.[3]?.getTime()).toBe(Date.now());
  await act(() => focusManager.setFocused(false));
  rows.mockClear();
  await act(() => jest.advanceTimersByTime(91000));
  expect(rows).not.toHaveBeenCalled();
  await act(() => focusManager.setFocused(true));
  expect(rows.mock.lastCall?.[3]?.getTime()).toBe(Date.now());
  await unmount();
  focusManager.setFocused(undefined);
  rows.mockRestore();
  jest.useRealTimers();
});
