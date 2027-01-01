import { setLanguage } from '@/i18n/interface-locale';
import { routeAnimation } from '@/animations/navigation';
import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { AccessibilityInfo, Platform } from 'react-native';
import { router } from 'expo-router';
import { BackButton } from '@/components/ui/back-button';
import RootLayout from '../../src/app/_layout';
const mockStack = jest.fn();
let mockFonts: [boolean, Error | undefined] = [true, undefined];
let mockMotion: boolean | null = false;
jest.mock('expo-router',()=>{const R=require('react');return {
  DefaultTheme: { dark: false, colors: {} },
  DarkTheme: { dark: true, colors: {} },
  ThemeProvider: ({children}: {children: React.ReactNode}) => children,
  LocaleProvider:({children}:any)=>children,
  usePathname:()=>'/',
  router: { back:jest.fn(), replace:jest.fn(), canGoBack:jest.fn() },
  Stack:Object.assign((props:any)=>{mockStack(props);return R.createElement(R.Fragment,null,props.children);},{Screen:()=>null}),
};});
jest.mock('react-native-safe-area-context',()=>({useSafeAreaInsets:()=>({top:0,bottom:0,left:0,right:0})}));
jest.mock('react-native-reanimated', () => require('../helpers/motion-mock'));
jest.mock('expo-haptics', () => ({
  AndroidHaptics: { Segment_Tick: 'selection', Virtual_Key: 'light', Context_Click: 'warning', Confirm: 'success' },
  ImpactFeedbackStyle: { Soft: 'soft' },
  NotificationFeedbackType: { Warning: 'warning', Success: 'success' },
  performAndroidHapticsAsync: jest.fn(),
  selectionAsync: jest.fn(),
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
}));
jest.mock('expo-font',()=>({useFonts:()=>mockFonts}));
jest.mock('expo',()=>({isRunningInExpoGo:()=>true}));
jest.mock('expo-splash-screen',()=>({preventAutoHideAsync:async()=>{}}));
jest.mock('@/features/home/lib/open-free-map-config',()=>({getThemedMapStyle:async()=>{}}));
jest.mock('@/features/home/hooks/use-device-location',()=>({HomeLocationProvider:({children}:any)=>children}));
jest.mock('@/features/journey/hooks/active-journey-context',()=>({ActiveJourneyProvider:({children}:any)=>children}));
jest.mock('@/lib/query/query-provider',()=>({ApiQueryProvider:({children}:any)=>children}));
jest.mock('@/animations/motion-preferences',()=>({MotionPreferences:jest.requireActual('@/animations/motion-preferences').MotionPreferences,useReducedMotion:()=>mockMotion}));
jest.mock('react-native-gesture-handler',()=>({GestureHandlerRootView:({children}:any)=>children}));
test.each([false,true,null])('layout owns route motion policy for reduced motion=%s',async preference=>{
  mockMotion=preference;
  const view=await render(<RootLayout/>);
  const props=mockStack.mock.lastCall![0];
  expect(props.screenOptions.animation).toBe(preference===false?'slide_from_right':'none');
  for(const child of React.Children.toArray(props.children)) if(React.isValidElement<{name:string;options?:{animation?:string}}>(child)){
    const route = child.props.name;
    if(route === 'search' || route === 'profile') {
      const direction = route === 'profile'
        ? 'slide_from_left'
        : 'slide_from_right';
      expect(child.props.options?.animation).toBe(preference===false ? direction : 'none');
    } else {
      expect(child.props.options).not.toHaveProperty('animation');
    }
  }
  expect(routeAnimation(preference)).toBe(props.screenOptions.animation);
  await view.unmount();
});

test.each([
  ['android', false, 'slide_from_right'],
  ['android', true, 'slide_from_left'],
  ['ios', false, 'slide_from_right'],
  ['ios', true, 'slide_from_right'], // Native default mirrors under UIKit.
] as const)('native push direction: %s, RTL=%s', (platform, rtl, expected) => {
  expect(routeAnimation(false, platform, rtl)).toBe(expected);
  expect(routeAnimation(true, platform, rtl)).toBe('none');
  expect(routeAnimation(null, platform, rtl)).toBe('none');
});

test('Android Results alone retains the screen below; later detail screens are opaque cards', async () => {
  const original = Platform.OS;
  try {
    Platform.OS = 'android';
    const app = await render(<RootLayout />);
    const stack = mockStack.mock.lastCall![0];
    expect(stack.screenOptions.presentation).toBe('card');
    expect(stack.initialRouteName).toBeUndefined();
    const entries = React.Children.toArray(stack.children).filter(React.isValidElement);
    const options = Object.fromEntries(entries.map(entry => {
      const { name, options } = entry.props as { name: string; options: object };
      return [name, options];
    }));
    expect(options.index).toMatchObject({freezeOnBlur:false});
    expect(options['plan/results']).toMatchObject({presentation:'transparentModal',contentStyle:{backgroundColor:expect.any(String)}});
    await app.unmount();
  } finally { Platform.OS = original; }
});

test.each([false,true])('visible Back follows layout, pops the real caller, or replaces on direct entry (RTL=%s)', async rtl => {
  try {
    setLanguage(rtl ? 'he' : 'en');
    const app = await render(<BackButton fallbackHref="/search" />);
    expect(screen.getByText(rtl ? '\u200e›' : '\u200e‹')).toBeTruthy();
    const back = screen.getByRole('button', {name:rtl ? 'חזרה' : 'Back'});
    jest.mocked(router.canGoBack).mockReturnValueOnce(true);
    await fireEvent.press(back);
    expect(router.back).toHaveBeenCalled();
    jest.mocked(router.canGoBack).mockReturnValueOnce(false);
    await fireEvent.press(back);
    expect(router.replace).toHaveBeenLastCalledWith('/search');
    await app.unmount();
  } finally { setLanguage('en'); }
});

test.each(['loaded', 'fallback'])('motion preference lookup overlaps pending fonts; navigation waits for %s', async outcome => {
  const lookup = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockClear().mockResolvedValue(true);
  mockStack.mockClear();
  mockFonts = [false, undefined];
  try {
    const app = await render(<RootLayout />);
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(mockStack).not.toHaveBeenCalled();
    mockFonts = outcome === 'loaded' ? [true, undefined] : [false, new Error('font unavailable')];
    await app.rerender(<RootLayout />);
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(mockStack).toHaveBeenCalled();
    await app.unmount();
  } finally {
    mockFonts = [true, undefined];
    lookup.mockRestore();
  }
});
