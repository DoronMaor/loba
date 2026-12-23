import { render, screen } from '@testing-library/react-native';
import { Dimensions, StyleSheet } from 'react-native';
import { AtlasFact } from '../../src/components/ui/fold-atlas';
import { listPreviewRoutes } from '../../src/services/planning/planning';
import { RouteOption } from '../../src/features/planning/components/route-option';

type Node = ReturnType<typeof screen.getByText>;
// Find the layout that contains these actual labels, not a mock implementation.
function flowBetween(a: Node, b: Node) {
  const aPath = new Set<Node>();
  for (let n: Node | null = a; n; n = n.parent) aPath.add(n);
  for (let n: Node | null = b; n; n = n.parent) {
    if (aPath.has(n)) return StyleSheet.flatten(n.props.style)?.flexDirection ?? 'column';
  }
  throw new Error('These labels have no common layout');
}

afterEach(() => jest.restoreAllMocks());
test.each([
  { width: 390, fontScale: 1, expected: 'row' },
  { width: 390, fontScale: 2, expected: 'column' },
  { width: 320, fontScale: 1, expected: 'column' },
])('decision facts and route fares reflow at width=$width fontScale=$fontScale', async ({width, fontScale, expected}) => {
  const original = Dimensions.get('window');
  jest.spyOn(Dimensions, 'get').mockReturnValue({...original, width, fontScale});
  const { routes } = await listPreviewRoutes('azrieli', {pickupMinutes: 0, dropoff: false});
  const stop = 'תחנת הרכבת ירושלים יצחק נבון';
  await render(<><AtlasFact label="Planned boarding stop" value={stop}/><RouteOption route={routes[0]} onSelect={() => {}}/></>);
  const stopLabel = screen.getByText('Planned boarding stop');
  const stopValue = screen.getByText(stop);
  expect(flowBetween(stopLabel, stopValue)).toBe(expected);
  expect(stopValue.props.numberOfLines).toBeUndefined();
  expect(flowBetween(screen.getByText('ARRIVE'), screen.getByText('Sample fare'))).toBe(expected);
  expect(screen.getByRole('button', {name: /Bus 51.*Light rail R1.*No spare transfer time/})).toBeVisible();
});
