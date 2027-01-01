import {act, renderHook} from '@testing-library/react-native';
import {watchHeadingAsync} from 'expo-location';
import {useDeviceHeading} from '@/features/home/hooks/use-device-heading';

jest.mock('expo-location',()=>({watchHeadingAsync:jest.fn()}));
jest.mock('expo-router',()=>({useFocusEffect:(fn:()=>void)=>require('react').useEffect(fn,[fn])}));

test('cover/uncover releases even a late heading watch and resumes only one compass', async()=>{
  const removeLate=jest.fn(), removeCurrent=jest.fn();
  let resolve!: (value:{remove:()=>void})=>void;
  jest.mocked(watchHeadingAsync).mockReturnValueOnce(new Promise(r=>{resolve=r;})).mockResolvedValueOnce({remove:removeCurrent});
  const view=await renderHook(({covered}:{covered:boolean})=>useDeviceHeading(!covered),{initialProps:{covered:false}});
  await view.rerender({covered:true});
  await act(async()=>resolve({remove:removeLate}));
  expect(removeLate).toHaveBeenCalledTimes(1);
  expect(watchHeadingAsync).toHaveBeenCalledTimes(1);
  await view.rerender({covered:false});
  expect(watchHeadingAsync).toHaveBeenCalledTimes(2);
  await view.unmount(); expect(removeCurrent).toHaveBeenCalledTimes(1);
});

test('smooths heading along the shortest arc across north and ignores uncalibrated spikes', async () => {
  type HeadingSample = { trueHeading: number; magHeading: number; accuracy: number };
  let emit!: (sample: HeadingSample) => void;
  jest.mocked(watchHeadingAsync).mockImplementationOnce(async cb => {
    emit = cb as typeof emit;
    return { remove: jest.fn() };
  });

  const view = await renderHook(() => useDeviceHeading(true));

  await act(async () => emit({ trueHeading: 358, magHeading: 358, accuracy: 3 }));
  expect(view.result.current).toBe(358);

  // Small sub-deadband jitter across north should not jump or emit.
  await act(async () => emit({ trueHeading: 0, magHeading: 0, accuracy: 3 }));
  expect(view.result.current).toBe(358);

  // Uncalibrated reading (accuracy 0) must not corrupt the established heading.
  await act(async () => emit({ trueHeading: 180, magHeading: 180, accuracy: 0 }));
  expect(view.result.current).toBe(358);

  // Valid step across 0° moves smoothly clockwise along the shortest arc (358 → ~359.5).
  await act(async () => emit({ trueHeading: 4, magHeading: 4, accuracy: 3 }));
  expect(view.result.current).toBeGreaterThan(358);
  expect(view.result.current).toBeLessThan(360);

  await view.unmount();
});
