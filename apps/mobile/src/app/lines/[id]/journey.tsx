import { Redirect, useLocalSearchParams } from 'expo-router';

export default function LegacyVehicleRoute() {
  const { id, vehicle } = useLocalSearchParams<{ id: string; vehicle?: string }>();
  return <Redirect href={{ pathname: '/lines/[id]', params: { id, ...(vehicle && { vehicle }) } }} />;
}
