import { atlasCopy as t } from '@/components/fold-atlas';
import { useEffect, useRef, useState } from 'react';
import { PlanningSheet } from './planning-sheet';
import { PlanningScreen } from './planning-screen';

export function NewRideSheet({ open = true, height, onDismiss }: { open?: boolean; height: number; onDismiss: () => void }) {
  const [formKey, setFormKey] = useState(0);
  const previouslyOpen = useRef(open);
  useEffect(() => {
    if (previouslyOpen.current && !open) setFormKey(key => key + 1);
    previouslyOpen.current = open;
  }, [open]);
  return (
    <PlanningSheet open={open} handleOnlyDrag height={height} dismissLabel={t('Dismiss new ride','סגירת נסיעה חדשה')} onDismiss={onDismiss}>
      {({ dismiss, setExpanded, backAction, nativeSheet }) => (
        <PlanningScreen key={formKey} sheetVisible={open} inSheet nativeSheet={nativeSheet} onExpandedChange={setExpanded}
          onClose={dismiss} backActionRef={backAction} />
      )}
    </PlanningSheet>
  );
}
