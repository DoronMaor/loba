import { fireEvent, render, screen } from '@testing-library/react-native';
import { getJourneyPreview } from '../src/api/journey';
import { JourneyPlan } from '../src/features/journey/journey-plan';

jest.mock('../src/features/home/home-map', () => ({ HomeMap: () => null }));
jest.mock('../src/components/selection-feedback', () => ({ confirmSelection: jest.fn() }));

test('the pager starts at the active step, permits browsing, and returns to the latest step', async () => {
  const ride = await getJourneyPreview('home', 'recommended');
  const steps = ride!.steps;
  const plan = (index: number) => <JourneyPlan steps={steps} currentStepIndex={index} />;
  const { rerender } = await render(plan(2));
  await fireEvent(screen.getByTestId('journey-step-panel'), 'layout', { nativeEvent: { layout: { width: 360 } } });
  expect(screen.getByText('Step 3 of ' + steps.length)).toBeVisible();
  await fireEvent.press(screen.getByRole('button', { name: 'Previous' }));
  await rerender(plan(3));
  expect(screen.getByText('Step 2 of ' + steps.length)).toBeVisible();
  await fireEvent.press(screen.getByRole('button', { name: 'Back to current step' }));
  expect(screen.getByText('Step 4 of ' + steps.length)).toBeVisible();
  await rerender(plan(4));
  expect(screen.getByText('Step 5 of ' + steps.length)).toBeVisible();
});
