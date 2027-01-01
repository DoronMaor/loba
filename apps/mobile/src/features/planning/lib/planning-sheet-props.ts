import type { ReactNode, RefObject } from 'react';

export type PlanningSheetProps = {
  open?: boolean;
  handleOnlyDrag?: boolean;
  contentPanning?: boolean;
  height: number;
  dismissLabel: string;
  onDismiss: () => void;
  children: (controls: {
    dismiss: () => void;
    setContentHeight: (height: number | undefined) => void;
    setExpanded: (expanded: boolean) => void;
    backAction: RefObject<(() => boolean) | null>;
    nativeSheet: boolean;
  }) => ReactNode;
};

export function restingSheetHeight(height: number) {
  return Math.min(height * 0.8, Math.max(440, height * 0.68));
}
