import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { ApiQueryProvider } from '@/api/query-provider';
import { TransitSearchScreen } from '@/features/transit/transit-search-screen';

jest.mock('expo-router', () => ({
  router: {push:jest.fn()},
  useFocusEffect:(fn:()=>void)=>require('react').useEffect(fn,[fn]),
}));
jest.mock('@/components/screen', () => ({Screen:require('react-native').View}));
jest.mock('@/animations/use-morph', () => ({useMorph:()=>({})}));
jest.mock('react-native-reanimated', () => require('./motion-mock'));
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
