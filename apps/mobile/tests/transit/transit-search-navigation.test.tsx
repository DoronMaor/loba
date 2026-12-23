import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { ApiQueryProvider } from '@/lib/query/query-provider';
import { TransitSearchScreen } from '@/features/transit/screens/transit-search-screen';

jest.mock('expo-router', () => ({
  router: {push:jest.fn()},
  useFocusEffect:(fn:()=>void)=>require('react').useEffect(fn,[fn]),
}));
jest.mock('@/components/ui/screen', () => ({Screen:require('react-native').View}));
jest.mock('@/animations/use-morph', () => ({useMorph:()=>({})}));
jest.mock('react-native-reanimated', () => require('../helpers/motion-mock'));
jest.mock('@shopify/flash-list', () => ({FlashList:require('react-native').FlatList}));

test.each([
  {kind:'Lines', input:'Line number or destination', query:'51', id:'51', path:'/lines/[id]'},
  {kind:'Stations', input:'Station name, stop number, or line', query:'Central Station', id:'central', path:'/station/[id]'},
])('$kind: opening a match leaves the query and selected list intact for Back', async ({kind,input,query,id,path}) => {
  await render(<TransitSearchScreen />, {wrapper:ApiQueryProvider});
  await fireEvent.press(screen.getByRole('tab',{name:kind}));
  await fireEvent.changeText(screen.getByLabelText(input),query);
  await fireEvent.press(await screen.findByText(kind === 'Lines' ? 'Petah Tikva → Tel Aviv' : 'Central Station'));
  expect(router.push).toHaveBeenCalledWith({pathname:path,params:{id}});
  expect(screen.getByLabelText(input).props.value).toBe(query);
  expect(screen.getByRole('header',{name:'Results'})).toBeVisible();
  expect(screen.getByRole('tab',{name:kind,selected:true})).toBeVisible();
});

test('failed transit search offers retry without clearing the query',async()=>{
  const {transitApi}=require('@/services/transit/transit');
  const failed=jest.spyOn(transitApi,'search').mockImplementationOnce(()=>{throw new Error('offline')});
  try {
    await render(<TransitSearchScreen/>,{wrapper:ApiQueryProvider});
    await fireEvent.changeText(screen.getByLabelText('Line number or destination'),'51');
    await fireEvent.press(await screen.findByText('Couldn’t load results. Retry'));
    expect(await screen.findByText('Petah Tikva → Tel Aviv')).toBeVisible();
    expect(screen.getByLabelText('Line number or destination').props.value).toBe('51');
  } finally {failed.mockRestore();}
});


test('wrong-scope recovery transfers the original query and opens a station result',async()=>{
  const {transitApi}=require('@/services/transit/transit');
  const stub=jest.spyOn(transitApi,'search').mockImplementationOnce(()=>[]);
  try {
    await render(<TransitSearchScreen/>,{wrapper:ApiQueryProvider});
    await fireEvent.changeText(screen.getByLabelText('Line number or destination'),'Geha Junction');
    await fireEvent.press(await screen.findByRole('button',{name:'Search stations instead'}));
    expect(screen.getByLabelText('Station name, stop number, or line').props.value).toBe('Geha Junction');
    await fireEvent.press(await screen.findByText('Geha Junction'));
    expect(router.push).toHaveBeenCalledWith({pathname:'/station/[id]',params:{id:'geha'}});
  } finally {stub.mockRestore();}
});

test('equivalent station searches share one catalog operation without rewriting rider input', async () => {
  const { transitApi } = require('@/services/transit/transit');
  const search = jest.spyOn(transitApi, 'search');
  try {
    await render(<TransitSearchScreen />, { wrapper: ApiQueryProvider });
    await fireEvent.press(screen.getByRole('tab', { name: 'Stations' }));
    const input = () => screen.getByLabelText('Station name, stop number, or line');
    for (const value of ['Central Station', 'CENTRAL  STATION', 'central station']) {
      await fireEvent.changeText(input(), value);
      expect(await screen.findByText('Central Station')).toBeVisible();
      expect(input().props.value).toBe(value);
    }
    expect(search).toHaveBeenCalledTimes(1);
    await fireEvent.changeText(input(), 'Geha');
    expect(await screen.findByText('Geha Junction')).toBeVisible();
    expect(search).toHaveBeenCalledTimes(2);
  } finally {
    search.mockRestore();
  }
});

test.each([
  ['Lines','Line number or destination','יצחק נבון', /RE1.*From Herzliya.*To Jerusalem Yitzhak Navon/, '/lines/[id]','RE1'],
  ['Stations','Station name, stop number, or line','סבידור', /Tel Aviv Savidor Center.*Stop 3700.*Lines RE1/, '/station/[id]','savidor-rail'],
] as const)('finds %s by Hebrew place name and announces a complete result', async (kind,input,query,name,pathname,id) => {
  await render(<TransitSearchScreen/>,{wrapper:ApiQueryProvider});
  await fireEvent.press(screen.getByRole('tab',{name:kind}));
  await fireEvent.changeText(screen.getByLabelText(input),query);
  await fireEvent.press(await screen.findByRole('button',{name}));
  expect(router.push).toHaveBeenCalledWith({pathname,params:{id}});
});
