import {fireEvent, render, screen} from '@testing-library/react-native';
import {StopPreview} from '@/features/home/components/stop-preview';
import {OpenFreeMapStatus} from '@/features/home/components/open-free-map-status';
jest.mock('react-native-reanimated',()=>require('../helpers/motion-mock'));
test('the stop and its departure can be read with motion preference unresolved',async()=>{
 const open=jest.fn(), dismiss=jest.fn(); await render(<StopPreview stop={{id:'s',name:'תחנת רכבת',mode:'train',number:'7',source:'scheduled',departures:[{id:'d',line:'61',destination:'Jerusalem Yitzhak Navon',minutes:3,color:'black'}]}} onOpen={open} onDismiss={dismiss}/>);
 expect(screen.getByRole('header',{name:'תחנת רכבת'})).toBeVisible();
 expect(screen.getByLabelText('Line 61 to Jerusalem Yitzhak Navon, 3 minutes')).toBeVisible();
 await fireEvent.press(screen.getByRole('button',{name:'View stop: תחנת רכבת'})); expect(open).toHaveBeenCalledTimes(1);
 await fireEvent.press(screen.getByRole('button',{name:'Close station preview'})); expect(dismiss).toHaveBeenCalledTimes(1);
});
test('map failure offers local retry, not an outside demo',async()=>{
 const retry=jest.fn(); await render(<OpenFreeMapStatus message="Map could not load." onRetry={retry}/>);
 await fireEvent.press(screen.getByRole('button',{name:'Retry map'})); expect(retry).toHaveBeenCalledTimes(1);expect(screen.queryByRole('link')).toBeNull();
});
test('Hebrew preview distinguishes unavailable sample times from a station with no departures',async()=>{
 const copy=jest.spyOn(require('@/i18n/interface-locale'),'atlasCopy').mockImplementation((_en,he)=>he);
 try {
   await render(<StopPreview stop={{id:'s',name:'סבידור',mode:'train',number:'7',source:'sample',departures:[],boardState:'unavailable'}} onOpen={jest.fn()} onDismiss={jest.fn()}/>);
   expect(screen.getByText(/תחנה מס׳ 7 · יציאות/)).toBeVisible();
   expect(screen.getByText('נתוני היציאות אינם זמינים')).toBeVisible();
   expect(screen.getByRole('button',{name:'סגירת תצוגת התחנה'})).toBeVisible();
 } finally {copy.mockRestore();}
});
