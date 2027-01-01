let mockDisk = '';
jest.mock('expo-file-system', () => ({
  Paths: {document: 'documents'},
  File: class {
    exists = !!mockDisk;
    create() {}
    write(raw: string) { mockDisk = raw; }
    textSync() { return mockDisk; }
  },
}));

function restart() {
  jest.resetModules();
  return require('@/features/transit/lib/search-history') as typeof import('@/features/transit/lib/search-history');
}

test('restores both lists and the last tab independently of the last result opened', () => {
  mockDisk = '';
  const {rememberSearch} = restart();
  const line = {id:'l', shortName:'1', longName:'Example', agencyId:'a', routeType:3, mode:'bus', nearestStopName:"Nearby", distanceMeters:300} as const;
  const stop = {id:'s', name:'Example', distanceMeters:150, lat:32, lon:35};
  rememberSearch('lines', {kind:'lines', id:line.id, line});
  rememberSearch('stations', {kind:'stations', id:stop.id, stop});
  expect(restart().searchHistory().kind).toBe('stations');
  restart().rememberSearch('lines');
  expect(mockDisk).not.toContain('distanceMeters');
  expect(mockDisk).not.toContain('Nearby');
  expect(restart().searchHistory()).toMatchObject({
    kind:'lines', lines:[{id:'l'}], stations:[{id:'s'}],
  });
  restart().removeRecent({kind:'lines', id:line.id, line});
  expect(restart().searchHistory()).toMatchObject({lines:[], stations:[{id:'s'}]});
  restart().rememberSearch('stations');
  restart().clearRecents();
  expect(restart().searchHistory()).toEqual({kind:'stations', lines:[], stations:[]});
});

test('invalid storage starts empty', () => {
  mockDisk = '{';
  expect(restart().searchHistory()).toEqual({kind:'lines', lines:[], stations:[]});
});
