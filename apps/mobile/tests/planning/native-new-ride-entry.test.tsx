jest.mock('@/lib/geo/reverse-address', () => ({ reverseAddress: jest.fn(async () => '10 Example Street, Jerusalem') }));
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useState } from 'react';
import { ResultsScreen } from '@/features/planning/screens/results-screen';
import * as planning from '@/services/planning/planning';
jest.mock('@/features/planning/components/trip-time-picker', () => ({
  TimeForm: () => null,
  TripTimePicker: () => { throw Error('Trip-time wheels must not mount during Find routes'); },
}));
let mockRouteParams: Record<string, string> = {};
import { HomeScreen } from '@/features/home/screens/home-screen';
import { NewRideSheet } from '@/features/planning/components/new-ride-sheet';
jest.mock('@/features/planning/components/planning-sheet', () => jest.requireActual('../../src/features/planning/components/planning-sheet.tsx'));
jest.mock('@/features/planning/lib/planning-sheet-controls', () => jest.requireActual('../../src/features/planning/lib/planning-sheet-controls.ts'));
jest.mock('@gorhom/bottom-sheet', () => {
  const R = require('react'), RN = require('react-native');
  // Native BottomSheetContent switches React element type on this prop; React
  // consequently unmounts the entire planner when the gesture policy changes.
  const Drag = ({children}: any) => R.createElement(RN.View, null, children);
  return {__esModule:true, default: ({children, index, snapPoints, enableContentPanningGesture, onChange, onClose, onAnimate, enablePanDownToClose, enableHandlePanningGesture = true, topInset, handleComponent: Handle}: any) =>
    R.createElement(enableContentPanningGesture ? Drag : RN.View, null, R.createElement(RN.View, {testID:'sheet-'+index, snapPoints, onChange, onClose, onAnimate, enablePanDownToClose, enableHandlePanningGesture, topInset}, Handle && R.createElement(Handle), children)),
    BottomSheetScrollView: RN.ScrollView, BottomSheetTextInput: RN.TextInput,
    BottomSheetBackdrop: RN.View, useBottomSheetTimingConfigs: () => ({})};
});
jest.mock('expo-router', () => ({router: {push:jest.fn(), back:jest.fn(), canGoBack:()=>true}, useLocalSearchParams:()=>mockRouteParams, useIsFocused: () => true, useFocusEffect: (fn: any) => require('react').useEffect(fn,[fn])}));
jest.mock('react-native-reanimated', () => require('../helpers/motion-mock'));
jest.mock('react-native-safe-area-context', () => ({useSafeAreaInsets: () => ({top:32,bottom:0})}));
jest.mock('@/components/ui/selection-feedback', () => ({confirmSelection: () => {},playHaptic:()=>{}}));
jest.mock('@/features/home/components/open-free-map', () => ({
  OpenFreeMap: (props: any) => require('react').createElement(require('react-native').View,{testID:'picker-map', ...props}),
}));
test('native New Ride keeps both endpoint pickers mounted across sheet expansion', async () => {
  const client = new QueryClient({defaultOptions:{queries:{retry:false,gcTime:Infinity}}});
  await render(<QueryClientProvider client={client}><NewRideSheet height={850} onDismiss={jest.fn()} /></QueryClientProvider>);
  const press = async (name:string) => fireEvent.press(await screen.findByRole('button',{name}));
  for (const [slot, target] of [['Home','starting point'],['Work','destination']]) {
    await press('Set '+slot+' for '+target);
    expect(screen.getByRole('header',{name:'Set '+slot})).toBeVisible();
    await press('Back');
  }
  for (const field of ['origin','destination']) {
    await fireEvent.press(screen.getByTestId('new-ride-'+field));
    expect(await screen.findByTestId('sheet-1')).toBeVisible();
    expect(screen.getByRole('header',{name:field==='origin'?'Starting point':'Destination'})).toBeVisible();
    await fireEvent.press(screen.getByText('Choose on map'));
    await fireEvent(screen.getByTestId('picker-map'),'pickerCenter',field==='origin' ? [35.2,31.9] : [35.3,31.8]);
    await screen.findByText('10 Example Street, Jerusalem');
    await fireEvent.press(screen.getByRole('button',{name:field==='origin'?'Set starting point':'Set destination'}));
    expect(await screen.findByTestId('sheet-0')).toBeVisible();
    expect(screen.getByTestId('new-ride-'+field)).toHaveTextContent(/10 Example Street/);
  }
  await press('Find routes');
  expect(router.push).toHaveBeenCalledWith(expect.objectContaining({pathname:'/plan/results'}));
  await press('Close');
  expect(screen.getByRole('header', { name: 'New ride' })).toBeVisible();
});

test('New Ride sizes the time picker to its content and restores the form on Back', async () => {
  const client = new QueryClient({defaultOptions:{queries:{retry:false,gcTime:Infinity}}});
  await render(<QueryClientProvider client={client}><NewRideSheet height={900} onDismiss={jest.fn()} /></QueryClientProvider>);
  const resting = () => screen.getByTestId('sheet-0').props.snapPoints[0];
  const original = resting();
  await fireEvent.press(screen.getByRole('button', {name:'Leave now'}));
  const content = screen.getByTestId('new-ride-time-content');
  await fireEvent(content, 'contentSizeChange', 390, 510);
  expect(resting()).toBe(558);
  await fireEvent(content, 'contentSizeChange', 390, 950);
  expect(resting()).toBe(867);
  await fireEvent.press(screen.getByRole('button', {name:'Back'}));
  expect(resting()).toBe(original);
});

test('native snap notifications stay in sync without remounting New Ride', async () => {
  const onDismiss = jest.fn();
  const client = new QueryClient({defaultOptions:{queries:{retry:false,gcTime:Infinity}}});
  await render(<QueryClientProvider client={client}><NewRideSheet height={850} onDismiss={onDismiss} /></QueryClientProvider>);
  const sheet = (index:number) => screen.getByTestId('sheet-'+index);
  expect(sheet(0).props.topInset).toBe(32);
  const grabber = screen.getByRole('button', {name: 'Expand sheet'});
  expect(grabber).toHaveStyle({minHeight: 48});
  await fireEvent.press(grabber);
  expect(sheet(1)).toBeVisible();
  await fireEvent(screen.getByRole('button', {name: 'Make sheet smaller'}), 'accessibilityAction', {nativeEvent: {actionName: 'decrement'}});
  expect(sheet(0)).toBeVisible();
  expect(sheet(0).props.enableHandlePanningGesture).toBe(true);
  expect(sheet(0).props.enablePanDownToClose).toBe(true);
  // Native handle has snapped up, then down; preserve the in-progress form.
  await fireEvent(sheet(0),'change',1);
  expect(sheet(1)).toBeVisible();
  await fireEvent(sheet(1),'change',0);
  await fireEvent.press(screen.getByTestId('new-ride-destination'));
  expect(sheet(1)).toBeVisible();
  await fireEvent(sheet(1),'change',0);
  expect(screen.getByRole('header',{name:'Destination'})).toBeVisible();
  await fireEvent(sheet(0), 'animate', 0, -1);
  expect(onDismiss).toHaveBeenCalledTimes(1);
});

test('Find routes transitions immediately, requests one real quote and does not mount a hidden time picker', async () => {
  const real = planning.listPreviewRoutes;
  let complete!: () => void;
  const quote = jest.spyOn(planning, 'listPreviewRoutes').mockImplementation((id, request) =>
    new Promise(resolve => { complete = () => resolve(real(id, request)); }));
  function Entry() {
    const [results, showResults] = useState(false);
    jest.mocked(router.push).mockImplementation(url => {
      mockRouteParams = (url as {params: Record<string,string>}).params;
      showResults(true);
    });
    return results ? <ResultsScreen/> : <NewRideSheet height={850} onDismiss={jest.fn()} />;
  }
  try {
    const client = new QueryClient({defaultOptions:{queries:{retry:false,gcTime:Infinity}}});
    await render(<QueryClientProvider client={client}><Entry/></QueryClientProvider>);
    await fireEvent.press(screen.getByTestId('new-ride-destination'));
    await fireEvent.press(await screen.findByText('Rehovot Mall'));
    await fireEvent.press(screen.getByRole('button',{name:'Find routes'}));
    expect(screen.getByLabelText('Finding routes')).toBeVisible();
    expect(quote).toHaveBeenCalledTimes(1);
    await act(async () => { complete(); });
    expect(screen.getByRole('button',{name:/^Bus 51.*Light rail R1.*Est. fare/})).toBeVisible();
    expect(quote).toHaveBeenCalledTimes(1);
  } finally { quote.mockRestore(); jest.mocked(router.push).mockReset(); }
});

let mockLive: [number, number] | undefined;
let mockActiveJourney: Record<string, unknown> = { status: 'idle' };
jest.mock('@/features/home/hooks/use-device-location',()=>({
  useDeviceLocation:()=>mockLive, useLocationStatus:()=>({status:'locating',cameraHint:undefined,retry:()=>{}}),
  useLocationIntent:()=>()=>{},
}));
jest.mock('@/features/journey/hooks/active-journey-context',()=>({ useActiveJourney:()=>mockActiveJourney }));
jest.mock('@/animations/splash/splash',()=>({Splash:({onFinish}:{onFinish:()=>void})=>{require('react').useEffect(onFinish,[onFinish]);return null;}}));
jest.mock('@/features/home/components/home-map',()=>({HomeMap:(props:any)=>require('react').createElement(require('react-native').View,{testID:'rendered-home-frame',...props})}));

test('native Find routes and Back retain the same Home map surface while GPS and camera hints are unavailable', async()=>{
  const appState = require('react-native').AppState;
  const originalState = appState.currentState;
  appState.currentState = 'active';
  mockLive=[34.781,32.09];
  function Stack() {
    const [results,setResults]=useState(false);
    jest.mocked(router.push).mockImplementation(url=>{
      mockRouteParams=(url as {params:Record<string,string>}).params;
      mockLive=undefined; setResults(true);
    });
    jest.mocked(router.back).mockImplementation(()=>setResults(false));
    return <><HomeScreen/>{results && <ResultsScreen/>}</>;
  }
  const client=new QueryClient({defaultOptions:{queries:{retry:false,gcTime:Infinity}}});
  try {
    const view=await render(<QueryClientProvider client={client}><Stack/></QueryClientProvider>);
    const frame=screen.getByTestId('rendered-home-frame');
    await fireEvent.press(screen.getByTestId('home-new-ride'));
    await fireEvent.press(screen.getByTestId('new-ride-destination'));
    await fireEvent.press(await screen.findByText('Rehovot Mall'));
    await fireEvent.press(screen.getByRole('button',{name:'Find routes'}));
    expect(router.push).toHaveBeenCalledWith(expect.objectContaining({pathname:'/plan/results'}));
    expect(screen.getByTestId('rendered-home-frame',{includeHiddenElements:true})).toBe(frame);
    await fireEvent.press(screen.getByRole('button',{name:'Back'}));
    expect(router.back).toHaveBeenCalled();
    const restored=screen.getByTestId('rendered-home-frame',{includeHiddenElements:true});
    expect(restored).toBe(frame);
    expect(restored.props).toMatchObject({paused:true,center:[34.781,32.09]});
    expect(screen.getByTestId('new-ride-destination')).toHaveTextContent(/Rehovot Mall/);
    await view.unmount();
  } finally {appState.currentState=originalState; mockLive=undefined; jest.mocked(router.push).mockReset(); jest.mocked(router.back).mockReset();}
});

test('starting a ride unmounts NewRideSheet so Where to? cannot stay stuck on Home', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  try {
    mockActiveJourney = { status: 'idle' };
    const view = await render(<QueryClientProvider client={client}><HomeScreen /></QueryClientProvider>);
    await fireEvent.press(screen.getByTestId('home-new-ride'));
    expect(screen.getByText('Where to?')).toBeVisible();
    mockActiveJourney = {
      status: 'active',
      currentStepIndex: 0,
      disruptionIndex: 0,
      remainingMinutes: 10,
      routeLine: '51',
      feedStatus: 'live',
      source: 'simulated',
      journey: { trip: { origin: [34.78, 32.08] }, steps: [], scenario: { disruptions: [] } },
      endJourney: jest.fn(),
      setMode: jest.fn(),
    };
    await view.rerender(<QueryClientProvider client={client}><HomeScreen /></QueryClientProvider>);
    expect(screen.queryByText('Where to?', { includeHiddenElements: true })).toBeNull();
    mockActiveJourney = { status: 'idle' };
    await view.rerender(<QueryClientProvider client={client}><HomeScreen /></QueryClientProvider>);
    expect(screen.queryByText('Where to?', { includeHiddenElements: true })).toBeNull();
    await view.unmount();
  } finally {
    mockActiveJourney = { status: 'idle' };
  }
});
