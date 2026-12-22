import {cameraStorage} from '@/features/home/camera-storage';
import {readCamera, rememberCamera, forgetCamera, israelZoom, israelCenter} from '@/features/home/initial-camera';
jest.mock('@/features/home/camera-storage',()=>({cameraStorage:{read:jest.fn(),write:jest.fn(),clear:jest.fn()}}));
beforeEach(()=>{forgetCamera(); jest.clearAllMocks();});
test('empty, damaged, out-of-range and expired caches are not cameras',()=>{
  for(const record of [null,'oops','[]',JSON.stringify([198,32,Date.now()]),JSON.stringify([35,31,1])]) {
    jest.mocked(cameraStorage.read).mockReturnValue(record); expect(readCamera()).toBeNull();
  }
});
test('only recent good fixes write one approximate framing coordinate, throttled',()=>{
  const now=Date.now();
  rememberCamera(34.89023,31.99876,now,500); rememberCamera(35,31,now-120_000,10);
  expect(cameraStorage.write).not.toHaveBeenCalled();
  rememberCamera(34.89023,31.99876,now,10); rememberCamera(35,31,now,10);
  expect(cameraStorage.write).toHaveBeenCalledTimes(1);
  const record=jest.mocked(cameraStorage.write).mock.calls[0][0];
  expect(JSON.parse(record)).toEqual([34.89,31.999,now]); jest.mocked(cameraStorage.read).mockReturnValue(record);
  expect(readCamera()).toEqual([34.89,31.999]);
});
test('Israel overview fits the geographic extremes in portrait and landscape',()=>{
  for (const [w,h] of [[300,440],[630,190]]) {
    const world=512*2**israelZoom(w,h),my=(lat:number)=>Math.asinh(Math.tan(lat*Math.PI/180))/(2*Math.PI);
    for(const lat of [29.45,33.35]) expect(Math.abs(my(lat)-my(israelCenter[1]))*world).toBeLessThanOrEqual(h/2+.01);
    for(const lon of [34.2,35.9]) expect(Math.abs(lon-israelCenter[0])/360*world).toBeLessThanOrEqual(w/2+.01);
  }
});
