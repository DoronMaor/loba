import { atlasCopy as t } from '@/components/fold-atlas';
import { PlanningSheet } from './planning-sheet';
import { PlanningScreen } from './planning-screen';

export function NewRideSheet({ height, onDismiss }: { height: number; onDismiss: () => void }) {
  return (
    <PlanningSheet handleOnlyDrag height={height} dismissLabel={t('Dismiss new ride','סגירת נסיעה חדשה')} onDismiss={onDismiss}>
      {({ dismiss, setExpanded, backAction, nativeSheet }) => (
        <PlanningScreen inSheet nativeSheet={nativeSheet} onExpandedChange={setExpanded}
          onClose={dismiss} backActionRef={backAction} />
      )}
    </PlanningSheet>
  );
}
