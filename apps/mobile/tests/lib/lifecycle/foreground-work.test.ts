import { focusManager } from '@tanstack/react-query';
import { runWhileForeground } from '../../../src/lib/lifecycle/foreground-work';

afterEach(() => { focusManager.setFocused(undefined); jest.useRealTimers(); });
test('inactive, foreground, blur and cleanup each maintain at most one visible timer', () => {
  jest.useFakeTimers();
  focusManager.setFocused(false);
  const tick = jest.fn();
  const start = jest.fn(() => {
    const timer = setInterval(tick, 5000);
    return () => clearInterval(timer);
  });
  const release = runWhileForeground(start);
  jest.advanceTimersByTime(60_000);
  expect(start).not.toHaveBeenCalled();
  focusManager.setFocused(true);
  focusManager.setFocused(true);
  jest.advanceTimersByTime(5000);
  expect(tick).toHaveBeenCalledTimes(1);
  focusManager.setFocused(false);
  jest.advanceTimersByTime(60_000);
  focusManager.setFocused(true);
  expect(tick).toHaveBeenCalledTimes(1);
  expect(start).toHaveBeenCalledTimes(2);
  jest.advanceTimersByTime(5000);
  release();
  focusManager.setFocused(false);
  focusManager.setFocused(true);
  jest.advanceTimersByTime(60_000);
  expect(tick).toHaveBeenCalledTimes(2);
});
