import {act, fireEvent, render, screen} from '@testing-library/react-native';
import {RouteDetailsScreen} from '@/features/planning/screens/route-details-screen';
import {getPreviewRoute,readCachedPreviewRoute} from '@/services/planning/planning';

jest.mock('react-native-reanimated', () => require('../helpers/motion-mock'));

let mockParams:Record<string,string|string[]> = {};
jest.mock('expo-router',()=>({useLocalSearchParams:()=>mockParams}));
jest.mock('@/services/planning/planning',()=>({getPreviewRoute:jest.fn(),readCachedPreviewRoute:jest.fn()}));
jest.mock('@/components/ui/screen',()=>({Screen:({children,footer}:any)=><>{children}{footer}</>}));
jest.mock('@/features/planning/components/route-itinerary',()=>({RouteItinerary:()=>null}));
jest.mock('@/features/planning/components/start-ride-button',()=>({StartRideButton:({params}:any)=>{
  const Text=require('react-native').Text; return <Text>{'Start '+params.routeId}</Text>;
}}));
test('changing links never exposes the previous quote; ambiguous or missing IDs cannot start',async()=>{
  const resolve=(id:string)=>({trip:{destination:{id:'d',name:'D'},origin:'O'},route:{id,departure:10}} as Awaited<ReturnType<typeof getPreviewRoute>>);
  let finish!:(x:ReturnType<typeof resolve>)=>void;
  jest.mocked(getPreviewRoute).mockResolvedValueOnce(resolve('A')).mockReturnValueOnce(new Promise(r=>{finish=r}));
  mockParams={destinationId:'d',routeId:'A'};
  const view=await render(<RouteDetailsScreen/>);
  expect(await screen.findByText('Start A')).toBeVisible();
  mockParams={destinationId:'d',routeId:'B'};
  await view.rerender(<RouteDetailsScreen/>);
  expect(screen.getByLabelText('Loading route')).toBeVisible();
  expect(screen.queryByText(/^Start /)).toBeNull();
  mockParams={destinationId:'d',routeId:['B','C']};
  await view.rerender(<RouteDetailsScreen/>);
  await act(()=>finish(resolve('B')));
  expect(screen.queryByText(/^Start /)).toBeNull();
  expect(screen.getByText(/This route is unavailable/)).toBeVisible();
  mockParams={destinationId:'d'};
  await view.rerender(<RouteDetailsScreen/>);
  expect(getPreviewRoute).toHaveBeenCalledTimes(2);
});

test('a just-fetched quote shows its own Start action immediately without a duplicate async lookup', async()=>{
  const quote={trip:{destination:{id:'d',name:'D'},origin:'O'},route:{id:'q',departure:10}} as Awaited<ReturnType<typeof getPreviewRoute>>;
  jest.mocked(readCachedPreviewRoute).mockReturnValueOnce(quote);
  jest.mocked(getPreviewRoute).mockClear();
  mockParams={destinationId:'d',routeId:'q'};
  await render(<RouteDetailsScreen/>);
  expect(screen.getByText('Start q')).toBeVisible();
  expect(getPreviewRoute).not.toHaveBeenCalled();
});

test('a transient itinerary failure can recover the same route without Back', async () => {
  const quote = {trip:{destination:{id:'d',name:'D'},origin:'O'},route:{id:'q',departure:10}} as Awaited<ReturnType<typeof getPreviewRoute>>;
  mockParams={destinationId:'d',routeId:'q'};
  jest.mocked(getPreviewRoute).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(quote);
  await render(<RouteDetailsScreen/>);
  const retry = await screen.findByRole('button', {name:'Try again'});
  expect(screen.queryByText('Start q')).toBeNull();
  await fireEvent.press(retry);
  expect(await screen.findByText('Start q')).toBeVisible();
});
