import { fireEvent, render, screen } from '@testing-library/react-native';
import { AtlasAction, AtlasFact, AtlasHeading, AtlasNote, AtlasRule, AtlasSheet, atlasCopy, atlasUsesHebrew, isolateTransitValue } from '../../src/components/ui/fold-atlas';
import { atlas } from '../../src/theme/index';
jest.mock('../../src/animations/motion-preferences', () => ({useReducedMotion:()=>true}));

test('atlas field note has flexible place title, accessible real actions and explicit uncertainty', async () => {
  const press = jest.fn();
  await render(<AtlasSheet testID="paper"><AtlasHeading eyebrow="Field note / Boarding" title="תחנת ירושלים יצחק נבון" detail="Direction unavailable"/>
    <AtlasRule/><AtlasNote tone="warning">No spare time</AtlasNote><AtlasFact label="Scheduled boarding" value="08:30"/>
    <AtlasAction label="Review alternatives" onPress={press}/><AtlasAction secondary disabled label="Unavailable" onPress={press}/></AtlasSheet>);
  expect(screen.getByTestId('paper')).toHaveStyle({backgroundColor:atlas.paper});
  expect(screen.getByRole('header')).toHaveStyle({fontFamily:'IBMPlexSansHebrew700'});
  expect(screen.getByRole('header').props.numberOfLines).toBeUndefined();
  expect(screen.getByText('No spare time')).toHaveStyle({color:atlas.warning});
  expect(screen.getByText('08:30')).toBeVisible();
  await fireEvent.press(screen.getByRole('button',{name:'Review alternatives'}));
  await fireEvent.press(screen.getByRole('button',{name:'Unavailable',disabled:true}));
  expect(press).toHaveBeenCalledTimes(1);
});
test('Hebrew interface copy is independent of script direction and opaque transit IDs stay ordered', () => {
  expect(atlasUsesHebrew('he-IL')).toBe(true);
  expect(atlasUsesHebrew('iw_IL')).toBe(true);
  expect(atlasUsesHebrew('ar-IL')).toBe(false);
  expect(atlasUsesHebrew('en-IL')).toBe(false);
  expect(atlasCopy('Board here','עלייה כאן',true)).toBe('עלייה כאן');
  expect(isolateTransitValue('R1 · 08:30 · ₪8')).toBe('\u2068R1 · 08:30 · ₪8\u2069');
});

test('action preserves its native event and exposes pending state without allowing repeat activation', async () => {
  const press = jest.fn();
  const view = await render(<AtlasAction label="Find routes" accessibilityLabel="Find routes to work" onPress={press}/>);
  const event = { currentTarget: 42 };
  await fireEvent.press(screen.getByRole('button', {name: 'Find routes to work'}), event);
  expect(press).toHaveBeenCalledWith(expect.objectContaining(event));
  await view.rerender(<AtlasAction label="Finding routes" busy onPress={press}/>);
  const pending = screen.getByRole('button', {name:'Finding routes', busy:true, disabled:true});
  await fireEvent.press(pending);
  expect(press).toHaveBeenCalledTimes(1);
});

test('web layout direction follows script rather than translation availability', () => {
  const {localeIsRTL} = require('../../src/i18n/interface-locale');
  expect(localeIsRTL('he-IL')).toBe(true);
  expect(localeIsRTL('ar-IL')).toBe(true);
  expect(localeIsRTL('fa-IR')).toBe(true);
  expect(localeIsRTL('en-IL')).toBe(false);
  expect(localeIsRTL('az-Latn')).toBe(false);
  expect(localeIsRTL('az-Arab')).toBe(true);
});
