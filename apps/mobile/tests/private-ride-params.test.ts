import { privateRideRequest } from '@/features/planning/private-ride-params';

test('pickup and dropoff are independent optional route choices', () => {
  expect(privateRideRequest()).toEqual({ pickupMinutes: 0, dropoff: false });
  expect(privateRideRequest('', '1')).toEqual({ pickupMinutes: 0, dropoff: true });
  expect(privateRideRequest('15', '0')).toEqual({ pickupMinutes: 15, dropoff: false });
  expect(privateRideRequest('35', '1')).toEqual({ pickupMinutes: 35, dropoff: true });
});
