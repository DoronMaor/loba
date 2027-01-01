import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { PlanningScreen } from '@/features/planning/screens/planning-screen';

function returnToProfile() {
  if (router.canGoBack()) router.back();
  else router.replace('/profile');
}

export default function SavedPlaceRoute() {
  const { slot } = useLocalSearchParams<{ slot?: string }>();
  if (slot !== 'home' && slot !== 'work') return <Redirect href="/profile" />;
  return <PlanningScreen key={slot} picker={{
    field: 'destination',
    savedSlot: slot,
    onChoose: returnToProfile,
    onBack: returnToProfile,
  }} />;
}
