import { StationSign } from './station-sign';

export function BusStopSign({ size = 24, accessibilityLabel }: { size?: number; accessibilityLabel?: string }) {
  return <StationSign mode="bus" size={size} accessibilityLabel={accessibilityLabel} />;
}
