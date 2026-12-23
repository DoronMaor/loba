import type { DirectionDetail } from '@/services/transit/transit-reader';

export type Line = DirectionDetail;
export type RideHighlight = {
  board: number;
  exit: number;
  boardAt: string;
  alightAt: string;
};
