import type { TransportMode } from './transport-mode';

export interface Place {
  kind?: 'place' | 'address' | 'station';
  mode?: TransportMode;
  id: string;
  name: string;
  detail: string;
  coordinates?: [number, number];
}
