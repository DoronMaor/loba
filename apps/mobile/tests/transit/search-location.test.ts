import {backendClient} from '@/services/api/backend-client';

test('all nearby searches send only the coarse point in the body and retain GET without a fix', async () => {
  const request = jest.spyOn(global, 'fetch').mockImplementation(async () => ({
    ok: true, json: async () => ({lines: [], stops: [], places: []}),
  } as Response));
  try {
    const signal = new AbortController().signal;
    const fix = {lat: 32.123, lon: 35.456, key: 7};
    await backendClient.fetchLines('6', 40, signal, fix);
    await backendClient.searchStops('', signal, 'rail', fix);
    await backendClient.searchPlaces('test', 20, signal, fix);
    expect(request).toHaveBeenCalledTimes(3);
    for (const [url, init] of request.mock.calls) {
      expect(String(url)).not.toMatch(/32\.123|35\.456/);
      expect(init?.method).toBe('POST');
      expect(JSON.parse(String(init?.body))).toEqual({lat: fix.lat, lon: fix.lon});
    }
    await backendClient.fetchLines('6', 40, signal);
    expect(request.mock.calls[3][1]?.body).toBeUndefined();
    expect(request.mock.calls[3][1]?.method ?? 'GET').toBe('GET');
  } finally { request.mockRestore(); }
});
