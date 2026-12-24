import { setLanguage } from '@/i18n/interface-locale';
import { ScrollView } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { exitGuidance, getJourneyPreview } from '../../src/services/journey/journey';
import { JourneyPlan } from '../../src/features/journey/components/journey-plan';

jest.mock('react-native-reanimated', () => require('../helpers/motion-mock'));
jest.mock('../../src/components/ui/selection-feedback', () => ({ confirmSelection: jest.fn() }));

test('the pager starts at the active step, permits browsing, and returns to the latest step', async () => {
  const ride = await getJourneyPreview('home', 'recommended');
  const steps = ride!.steps;
  const plan = (index: number, recenterKey = 0) => <JourneyPlan recenterKey={recenterKey} steps={steps} currentStepIndex={index} remainingMinutes={18} />;
  const { rerender } = await render(plan(2));
  await fireEvent(screen.getByTestId('journey-pager-viewport'), 'layout', { nativeEvent: { layout: { width: 360 } } });
  expect(screen.getByText('Now · 3/' + steps.length)).toBeVisible();
  await fireEvent.press(screen.getByRole('button', { name: 'Previous' }));
  await rerender(plan(3));
  expect(screen.getByText('Past · 2/' + steps.length)).toBeVisible();
  expect(screen.queryByText('Back to current step')).toBeNull();
  const pager = screen.getByTestId('journey-pager');
  await rerender(plan(3, 1));
  expect(screen.getByTestId('journey-pager')).toBe(pager);
  expect(screen.getByText('Now · 4/' + steps.length)).toBeVisible();
  await rerender(plan(4, 1));
  expect(screen.getByText('Now · 5/' + steps.length)).toBeVisible();
});

test('swiping previews a step and the banner expands into a selectable itinerary', async () => {
  const { steps } = (await getJourneyPreview('home', 'recommended'))!;
  const onBrowse = jest.fn();
  await render(<JourneyPlan steps={steps} currentStepIndex={0} onBrowse={onBrowse} />);
  await fireEvent(screen.getByTestId('journey-pager-viewport'), 'layout', { nativeEvent: { layout: { width: 360 } } });
  await fireEvent(screen.getByTestId('journey-pager'), 'momentumScrollEnd', { nativeEvent: { contentOffset: { x: 360, y: 0 } } });
  expect(onBrowse).toHaveBeenLastCalledWith(1);
  const disclosure = screen.getByRole('button', { name: 'Itinerary', expanded: false });
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  expect(onBrowse).toHaveBeenLastCalledWith(2);
  expect(screen.getByRole('button', { name: 'Itinerary' })).toBeVisible();
  await fireEvent.press(disclosure);
  expect(screen.getByRole('header', {name: 'Itinerary'})).toBeVisible();
  await fireEvent.press(screen.getByText('Now'));
  expect(onBrowse).toHaveBeenLastCalledWith(0);
  expect(screen.queryByRole('header', {name: 'Itinerary'})).toBeNull();
});

test('Next and Previous ignore old page offsets during a button animation', async () => {
  const { steps } = (await getJourneyPreview('home', 'recommended'))!;
  const onBrowse = jest.fn();
  await render(<JourneyPlan steps={steps} currentStepIndex={1} onBrowse={onBrowse} />);
  await fireEvent(screen.getByTestId('journey-pager-viewport'), 'layout', { nativeEvent: { layout: { width: 360 } } });
  const offset = (x: number) => fireEvent(screen.getByTestId('journey-pager'), 'momentumScrollEnd', {
    nativeEvent: { contentOffset: { x, y: 0 } },
  });
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  await fireEvent.scroll(screen.getByTestId('journey-pager'), {nativeEvent:{contentOffset:{x:390,y:0}}});
  await offset(720);
  await fireEvent.press(screen.getByRole('button', { name: 'Previous' }));
  await fireEvent.scroll(screen.getByTestId('journey-pager'), {nativeEvent:{contentOffset:{x:680,y:0}}});
  await offset(360);
  expect(onBrowse.mock.calls).toEqual([[2], [1]]);
  await offset(0);
  expect(onBrowse).toHaveBeenLastCalledWith(0);
});

test('the itinerary centers the preview using measured row and viewport heights', async () => {
  const { steps } = (await getJourneyPreview('home', 'recommended'))!;
  await render(<JourneyPlan steps={steps} currentStepIndex={2} />);
  const layout = (id: string, height: number, y = 0) => fireEvent(screen.getByTestId(id), 'layout', {
    nativeEvent: { layout: { width: 360, height, y } },
  });
  await layout('journey-step-panel', 83);
  await layout('journey-pager-viewport', 83);
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  const scroll = jest.spyOn(ScrollView.prototype, 'scrollTo');
  try {
    await fireEvent.press(screen.getByRole('button', { name: 'Itinerary' }));
    await layout('journey-row-3', 80, 240);
    await layout('journey-itinerary', 300);
    expect(scroll).toHaveBeenCalledWith({ y: 130, animated: false });
    await layout('journey-row-4', 60, 320);
    await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
    expect(scroll).toHaveBeenCalledWith({ y: 200, animated: false });
  } finally {
    scroll.mockRestore();
  }
});

test('recenter keeps the expanded itinerary and measured banner mounted', async () => {
  const { steps } = (await getJourneyPreview('home', 'recommended'))!;
  const plan = (key: number) => <JourneyPlan steps={steps} currentStepIndex={1} recenterKey={key} />;
  const { rerender } = await render(plan(0));
  await fireEvent(screen.getByTestId('journey-pager-viewport'), 'layout', { nativeEvent: { layout: { width: 360 } } });
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Itinerary' }));
  const list = screen.getByTestId('journey-itinerary');
  await rerender(plan(1));
  expect(screen.getByTestId('journey-itinerary')).toBe(list);
  expect(screen.getByTestId('journey-pager')).toBeVisible();
  expect(screen.getByText('Now · 2/' + steps.length)).toBeVisible();
});

test('the exit warning replaces the instruction within the same map card', async () => {
  const { steps } = (await getJourneyPreview('home', 'recommended'))!;
  const index = steps.findIndex(step => step.action === 'Enjoy the ride');
  const { rerender } = await render(<JourneyPlan steps={steps} currentStepIndex={index} />);
  await fireEvent(screen.getByTestId('journey-pager-viewport'), 'layout', { nativeEvent: { layout: { width: 360 } } });
  const position = 'Now · ' + (index + 1) + '/' + steps.length;
  expect(screen.getByText(position)).toBeVisible();
  const exiting = steps.map((step, i) => i === index ? exitGuidance(step) : step);
  await rerender(<JourneyPlan steps={exiting} currentStepIndex={index} />);
  expect(screen.getByText('Check the stop sign · ' + steps[index].stopName)).toBeVisible();
  expect(screen.getByText(position)).toBeVisible();
});

test('Hebrew keeps Previous on the left and Next on the right', async () => {
  setLanguage('he');
  try {
    const { steps } = (await getJourneyPreview('home', 'recommended'))!;
    const onBrowse = jest.fn();
    await render(<JourneyPlan steps={steps} currentStepIndex={1} onBrowse={onBrowse} />);
    await fireEvent(screen.getByTestId('journey-pager-viewport'), 'layout', { nativeEvent: { layout: { width: 360 } } });
    const previous = screen.getByRole('button', { name: 'הקודם' });
    const next = screen.getByRole('button', { name: 'הבא' });
    expect(previous.parent).toHaveStyle({direction: 'ltr', flexDirection: 'row'});
    expect(previous).toHaveTextContent('\u200e‹');
    expect(next).toHaveTextContent('\u200e›');
    await fireEvent.press(previous);
    expect(onBrowse).toHaveBeenLastCalledWith(0);
    await fireEvent.press(next);
    expect(onBrowse).toHaveBeenLastCalledWith(1);
  } finally {
    setLanguage('en');
  }
});

test('the last live step still offers the itinerary disclosure', async () => {
  const { steps } = (await getJourneyPreview('home', 'recommended'))!;
  await render(<JourneyPlan steps={steps} currentStepIndex={steps.length - 1} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Itinerary', expanded: false }));
  expect(screen.getByRole('header', { name: 'Itinerary' })).toBeVisible();
});

test('the bottom itinerary centers the live step after browsing another step', async () => {
  const { steps } = (await getJourneyPreview('home', 'recommended'))!;
  const plan = (expanded: boolean) => <JourneyPlan steps={steps} currentStepIndex={2} expanded={expanded} />;
  const { rerender } = await render(plan(false));
  const layout = (id: string, height: number, y = 0) => fireEvent(screen.getByTestId(id), 'layout', {
    nativeEvent: { layout: { width: 360, height, y } },
  });
  await layout('journey-pager-viewport', 83);
  await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
  const scroll = jest.spyOn(ScrollView.prototype, 'scrollTo');
  try {
    await rerender(plan(true));
    await layout('journey-itinerary', 180);
    await layout('journey-row-3', 60, 280);
    await layout('journey-row-2', 60, 200);
    expect(scroll).toHaveBeenLastCalledWith({ y: 140, animated: false });
  } finally {
    scroll.mockRestore();
  }
});
