import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import { type ReactNode } from 'react';
import { homeTransit } from '@/features/home/api/home-transit';
import { useHomeTransit } from '@/features/home/hooks/use-home-transit';

test('Home queries only the demo area, scopes the stop board and hides cached pins once ineligible', async () => {
  const client = new QueryClient({defaultOptions:{queries:{retry:false, gcTime:Infinity}}});
  const nearby = jest.spyOn(homeTransit, 'nearby');
  const preview = jest.spyOn(homeTransit, 'preview');
  const props: {enabled:boolean; id?:string} = {enabled:false};
  const hook = await renderHook(({enabled,id}:typeof props) => useHomeTransit(enabled,id), {
    initialProps:props, wrapper:({children}:{children:ReactNode}) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  try {
    expect(nearby).not.toHaveBeenCalled();
    await hook.rerender({enabled:true,id:'central'});
    await waitFor(() => expect(hook.result.current.preview?.departures.length).toBeGreaterThan(0));
    expect(hook.result.current.preview?.servingLines?.map(l=>l.id)).toContain('51');
    expect(nearby).toHaveBeenCalledWith('sample-area');
    expect(hook.result.current.nearby?.source).toBe('sample');
    const departures = hook.result.current.preview!.departures;
    expect(departures.length).toBeGreaterThan(0);
    expect(new Set(departures.map(d => d.id)).size).toBe(departures.length);
    expect((await homeTransit.preview('central'))?.departures).toEqual(departures);
    await hook.rerender({enabled:false,id:'central'});
    expect(hook.result.current.preview).toBeUndefined();
    expect(hook.result.current.nearby).toBeUndefined();
    await hook.rerender({enabled:true,id:'not-a-pin'});
    expect(preview).not.toHaveBeenCalledWith('not-a-pin');
  } finally { await hook.unmount(); nearby.mockRestore(); preview.mockRestore(); client.clear(); }
});

test('warm Home reveals serving lines before a slow board and keeps station access when the board fails', async () => {
  await homeTransit.nearby('sample-area');
  let fail!:(err:Error)=>void;
  const board=jest.spyOn(homeTransit,'preview').mockImplementationOnce(()=>new Promise((_ok,bad)=>{fail=bad}));
  const client=new QueryClient({defaultOptions:{queries:{retry:false,gcTime:Infinity}}});
  const hook=await renderHook(()=>useHomeTransit(true,'central'),{wrapper:({children}:{children:ReactNode})=>
    <QueryClientProvider client={client}>{children}</QueryClientProvider>});
  try {
    await waitFor(()=>expect(hook.result.current.preview?.boardState).toBe('loading'));
    expect(hook.result.current.preview?.servingLines?.map(line=>line.id)).toContain('51');
    fail(Error('offline'));
    await waitFor(()=>expect(hook.result.current.preview?.boardState).toBe('unavailable'));
    expect(hook.result.current.preview?.id).toBe('central');
    expect(hook.result.current.preview?.departures).toEqual([]);
  }finally{await hook.unmount();board.mockRestore();client.clear();}
});
