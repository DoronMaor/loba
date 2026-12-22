import { Text } from 'react-native';
import {fireEvent, render, screen} from '@testing-library/react-native';
import {StaticMapPreview} from '../src/features/home/static-map-preview';
import {createMapSnapshot} from '../src/features/home/create-map-snapshot';
import {createRouteMapStyle} from '../src/api/route-map';
import {MapFallback} from '../src/features/home/home-map';

jest.mock('../src/features/home/create-map-snapshot', () => ({createMapSnapshot: jest.fn()}));
jest.mock('../src/features/home/home-map', () => ({MapFallback: jest.fn(() => null)}));
const capture = jest.mocked(createMapSnapshot);
const image = 'data:image/png;base64,iVBORw0KGgo=';
const layout = () => fireEvent(screen.getByTestId('static-map-preview'), 'layout', {nativeEvent:{layout:{width:320,height:180}}});
test('cold route exposes itinerary immediately; warm revisit displays credited pixels without a second capture', async () => {
  const center: [number,number] = [35,31];
  const route = createRouteMapStyle([{kind:'bus',coordinates:[center,[35.01,31.002]]}]);
  capture.mockResolvedValue(image);
  const cold = await render(<StaticMapPreview center={center} route={route} />);
  expect(jest.mocked(MapFallback).mock.lastCall?.[0]).toMatchObject({transparent:true,route});
  await layout();
  expect(await screen.findByRole('link',{name:'© OpenStreetMap contributors'})).toBeVisible();
  expect(capture).toHaveBeenCalledTimes(1);
  await cold.unmount();
  await render(<StaticMapPreview center={center} route={route} />);
  await layout();
  expect(screen.getByRole('link',{name:'OpenFreeMap'})).toBeVisible();
  expect(capture).toHaveBeenCalledTimes(1);
});
test('an offline station does not claim to have real basemap pixels', async () => {
  capture.mockRejectedValueOnce(Error('offline'));
  await render(<StaticMapPreview center={[34.5,32.5]} />);
  await layout();
  expect(await screen.findByText('Basemap unavailable')).toBeVisible();
  expect(screen.queryByRole('link',{name:'OpenFreeMap'})).toBeNull();
});

test('ride fallback replaces an offline basemap with explicit station information', async () => {
  capture.mockRejectedValueOnce(Error('offline'));
  await render(<StaticMapPreview center={[35.6,32.6]} unavailable={<Text>Board at the public stop</Text>}/>);
  await layout();
  expect(await screen.findByText('Board at the public stop')).toBeVisible();
  expect(screen.queryByRole('link',{name:'OpenFreeMap'})).toBeNull();
});
