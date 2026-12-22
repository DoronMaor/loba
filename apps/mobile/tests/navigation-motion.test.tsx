import { routeAnimation } from '@/animations/navigation';
import { render } from '@testing-library/react-native';
import React from 'react';
import RootLayout from '../src/app/_layout';
const mockStack = jest.fn();
let mockMotion: boolean | null = false;
jest.mock('expo-router',()=>{const R=require('react');return {
  usePathname:()=>'/',
  Stack:Object.assign((props:any)=>{mockStack(props);return R.createElement(R.Fragment,null,props.children);},{Screen:()=>null}),
};});
jest.mock('expo-font',()=>({useFonts:()=>[true,undefined]}));
jest.mock('expo',()=>({isRunningInExpoGo:()=>true}));
jest.mock('expo-splash-screen',()=>({preventAutoHideAsync:async()=>{}}));
jest.mock('@/features/home/open-free-map-config',()=>({getThemedMapStyle:async()=>{}}));
jest.mock('@/features/home/use-device-location',()=>({HomeLocationProvider:({children}:any)=>children}));
jest.mock('@/features/journey/active-journey-context',()=>({ActiveJourneyProvider:({children}:any)=>children}));
jest.mock('@/api/query-provider',()=>({ApiQueryProvider:({children}:any)=>children}));
jest.mock('@/animations/motion-preferences',()=>({MotionPreferences:({children}:any)=>children,useReducedMotion:()=>mockMotion}));
jest.mock('react-native-gesture-handler',()=>({GestureHandlerRootView:({children}:any)=>children}));
test.each([false,true,null])('all routes inherit a single push/pop policy for reduced motion=%s',async preference=>{
  mockMotion=preference;
  const view=await render(<RootLayout/>);
  const props=mockStack.mock.lastCall![0];
  expect(props.screenOptions.animation).toBe(preference===false?'slide_from_right':'none');
  for(const child of React.Children.toArray(props.children)) if(React.isValidElement<{options?:object}>(child)){
    expect(child.props.options).not.toHaveProperty('animation');
  }
  expect(routeAnimation(preference)).toBe(props.screenOptions.animation);
  await view.unmount();
});
