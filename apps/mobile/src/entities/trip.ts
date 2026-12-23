import type { Place } from './place';

export interface Trip {
  id: string;
  destination: Place;
  minutes: number;
  line: string;
  origin: string;
  originPlace?: Place;
  stops: string[];
}
