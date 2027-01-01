import { CloseButton } from '../../src/components/ui/close-button';
import { setLanguage } from '@/i18n/interface-locale';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { AppText } from '../../src/components/ui/app-text';
import { AnimatedAppText } from '../../src/components/ui/animated-app-text';
import { Screen } from '../../src/components/ui/screen';
import { ServiceBadge } from '../../src/components/transit/service-badge';
import { BrandBadge } from '../../src/components/brand/wordmark';
import { StationSign } from '../../src/components/transit/station-sign';
import { FeedbackPressable } from '../../src/components/ui/feedback-pressable';
import { TransitTabs } from '../../src/features/transit/screens/transit-map-screen';

jest.mock('react-native-gesture-handler', () => ({}));
jest.mock('react-native-worklets', () => ({}));
jest.mock('expo-router', () => ({ router: {canGoBack:()=>true,back:jest.fn()} }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({top:0,bottom:0,left:0,right:0}) }));
jest.mock('../../src/features/home/components/home-map', () => ({ HomeMap:()=>null }));
jest.mock('react-native-reanimated', () => require('../helpers/motion-mock'));
jest.mock('../../src/animations/motion-preferences', () => ({useReducedMotion:()=>true}));

test.each(['normal', 'small-subtle'] as const)('%s X keeps its full target and action-specific label', async (variant) => {
  const onPress = jest.fn();
  await render(<CloseButton variant={variant} accessibilityLabel="Clear search" onPress={onPress} />);
  const button = screen.getByRole('button', { name: 'Clear search' });
  expect(button).toHaveStyle({ width: 44, height: 44, flexShrink: 0 });
  await fireEvent.press(button);
  expect(onPress).toHaveBeenCalledTimes(1);
});

test('static and animated role text retain script-specific typefaces and wrapping', async () => {
  await render(<><AppText variant="cardTitle" testID="mixed">תחנת רכבת R1</AppText>
    <AnimatedAppText variant="body" testID="hebrew">ירושלים</AnimatedAppText></>);
  expect(screen.getByTestId('mixed')).toHaveStyle({fontFamily:'Inter700'});
  expect(screen.getByText('תחנת רכבת')).toHaveStyle({fontFamily:'IBMPlexSansHebrew700'});
  expect(screen.getByTestId('hebrew')).toHaveStyle({fontFamily:'IBMPlexSansHebrew600'});
  expect(screen.getByTestId('mixed').props.numberOfLines).toBeUndefined();
});
test('RTL Back points forward in reading order toward the previous screen; header can grow', async () => {
  setLanguage('he');
  try {
    const back = jest.fn();
    await render(<Screen title="שם תחנה ארוך R1" onBackPress={back}>{null}</Screen>);
    expect(screen.getByRole('header').props.numberOfLines).toBeUndefined();
    expect(screen.getByText(/›$/)).toBeVisible();
    await fireEvent.press(screen.getByRole('button', {name:'חזרה'}));
    expect(back).toHaveBeenCalledTimes(1);
  } finally { setLanguage('en'); }
});
test('reduced-motion press changes appearance immediately, clears on release and visibly focuses', async () => {
  const view = await render(<FeedbackPressable testID="p" testOnly_pressed />);
  const p = screen.getByTestId('p');
  expect(StyleSheet.flatten(p.props.style).opacity).toBeLessThan(1);
  await view.rerender(<FeedbackPressable testID="p" />);
  expect(StyleSheet.flatten(p.props.style).opacity).toBeUndefined();
  await fireEvent(p,'focus',{});
  expect(p).toHaveStyle({outlineWidth:2});
  await fireEvent(p,'blur',{});
  expect(StyleSheet.flatten(p.props.style).outlineWidth).toBeUndefined();
});
test('service and brand are named once; decorative station signs have no separate stop', async () => {
  await render(<><BrandBadge/><ServiceBadge mode="lightRail" line="R1" />
    <StationSign mode="train" size={25} /><StationSign mode="bus" size={25} accessibilityLabel="Bus stop" /></>);
  expect(screen.getAllByLabelText('loba')).toHaveLength(1);
  expect(screen.getAllByLabelText('Light rail R1')).toHaveLength(1);
  expect(screen.getByLabelText('Bus stop')).toBeVisible();
});
test('a tab exposes selection and reselecting it does not dispatch a second action', async () => {
  const select = jest.fn();
  await render(<TransitTabs labels={['Stops','Departures']} value="Stops" select={select}/>);
  await fireEvent.press(screen.getByRole('tab',{name:'Stops',selected:true}));
  expect(select).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('tab',{name:'Departures'}));
  expect(select).toHaveBeenCalledWith('Departures');
});
