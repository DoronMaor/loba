import { fireEvent, render, screen } from '@testing-library/react-native';
import { MapFallback } from '../../src/features/home/components/home-map';
import type { MapStop } from '../../src/features/home/lib/open-free-map-config';
jest.mock('../../src/features/home/components/open-free-map',()=>({OpenFreeMap:()=>null}));

test('geographic guidance markers appear without fabricating a route or duplicating a station marker', async () => {
  const coordinates:[number,number]=[34.81,31.91];
  const stop:MapStop={id:'test',name:'Exact boarding stop',coordinates, stationMode:'train',
    guidance:{label:'Exact boarding stop',icon:'pin',color:'#123'}};
  await render(<MapFallback transparent stops={[stop]} center={coordinates} zoom={15}/>);
  await fireEvent(screen.getByTestId('map-fallback-frame'),'layout',{nativeEvent:{layout:{width:360,height:128}}});
  expect(screen.getAllByLabelText('Exact boarding stop')).toHaveLength(1);
});
