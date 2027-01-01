import { atlasCopy as t } from '@/components/ui/fold-atlas';
import { useEffect, useRef, useState } from 'react';
import { PlanningSheet } from './planning-sheet';
import { PlanningScreen } from '../screens/planning-screen';

export function NewRideSheet({ open = true, height, onDismiss }: { open?: boolean; height: number; onDismiss: () => void }) {
  const [formKey, setFormKey] = useState(0);
  const previouslyOpen = useRef(open);
  useEffect(() => {
    if (previouslyOpen.current && !open) setFormKey(key => key + 1);
    previouslyOpen.current = open;
  }, [open]);
  return (
    <PlanningSheet open={open} handleOnlyDrag height={height} dismissLabel={t('Dismiss new ride','סגירת נסיעה חדשה')} onDismiss={onDismiss}>
      {({ dismiss, setExpanded, setContentHeight, backAction, nativeSheet }) => (
        <PlanningScreen key={formKey} sheetVisible={open} inSheet nativeSheet={nativeSheet} onExpandedChange={setExpanded} onTimeHeightChange={setContentHeight}
          backActionRef={backAction} onClose={dismiss} />
      )}
    </PlanningSheet>
  );
}
