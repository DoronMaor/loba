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
