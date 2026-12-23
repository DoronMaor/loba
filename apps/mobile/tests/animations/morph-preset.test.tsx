import { render } from '@testing-library/react-native';
import { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { useMorph } from '@/animations/use-morph';

let mockMotion: boolean | null = null;
jest.mock('@/animations/motion-preferences', () => ({ useReducedMotion: () => mockMotion }));
jest.mock('react-native-reanimated', () => require('../helpers/motion-mock'));

test('a group of controls shares its builders and never enables them under reduced motion', async () => {
  const builders = [LinearTransition, FadeIn, FadeOut].map(builder => jest.spyOn(builder, 'duration'));
  function Control() {
    const preset = useMorph();
    expect(Boolean(preset.layout)).toBe(mockMotion === false);
    return null;
  }
  const group = () => <><Control /><Control /><Control /></>;
  const screen = await render(group());
  builders.forEach(builder => expect(builder).not.toHaveBeenCalled());
  for (const motion of [false, true, false]) {
    mockMotion = motion;
    await screen.rerender(group());
    builders.forEach(builder => expect(builder).toHaveBeenCalledTimes(1));
  }
});
