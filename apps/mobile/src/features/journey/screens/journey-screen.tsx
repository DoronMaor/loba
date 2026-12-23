import { type ComponentRef, memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BackHandler, ScrollView, StatusBar, StyleSheet, useWindowDimensions, View } from 'react-native';
import { AppText as Text } from '@/components/ui/app-text';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { AtlasHeading, AtlasRule, AtlasNote, AtlasAction, AtlasSheet, AtlasFact, atlasCopy as t, isolateTransitValue as iso } from '@/components/ui/fold-atlas';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { atlas } from '@/theme/index';

import { foldStepLabel } from '../lib/fold-step-label';
import { FoldRideMap } from '../components/fold-ride-map';
import { FoldRideNote } from '../components/fold-ride-note';
import { useActiveJourney } from '../hooks/active-journey-context';

export function JourneyScreen() {
  const ride = useActiveJourney();
  const { journey, status, arrival, startJourney } = ride;
  const leaving = useRef(false);
  const goHome = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    router.dismissTo('/');
  }, []);
  const { destinationId, routeId, origin, pickup, dropoff } = useLocalSearchParams<{
    destinationId?: string; routeId?: string; origin?: string; pickup?: string; dropoff?: string;
  }>();
  const [failed, setFailed] = useState(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const didAutoStart = useRef(false);
  const sawActiveRide = useRef(false);
  const hasRouteParams = Boolean(destinationId || routeId);

  useEffect(() => {
    if (journey) {
      sawActiveRide.current = true;
      return;
    }
    if (didAutoStart.current || sawActiveRide.current || arrival || status !== 'idle' || !hasRouteParams) return;
    didAutoStart.current = true;
    void startJourney({ destinationId, routeId, origin, pickup, dropoff }).then((ok) => {
      // The provider changes to loading before the request settles. That is
      // not an unmount; a failed direct-link start must still offer a way out.
      if (mounted.current && !ok) setFailed(true);
    });
  }, [status, journey, arrival, hasRouteParams, destinationId, routeId, origin, pickup, dropoff, startJourney]);

  useFocusEffect(useCallback(() => {
    if (status === 'idle' && (sawActiveRide.current || arrival)) goHome();
  }, [arrival, status, goHome]));

  // Navigation can outlast the provider's final step. Retain only the outgoing scene.
  const outgoing = useRef<typeof ride | undefined>(undefined);
  const ending = !journey || journey.steps[ride.currentStepIndex]?.kind === 'arrived';
  useLayoutEffect(() => {
    if (!ending) outgoing.current = ride;
  }, [ending, ride]);
  return <JourneyView ride={ending ? outgoing.current ?? ride : ride} unavailable={failed || (status === 'idle' && !hasRouteParams)} goHome={goHome} />;
}

type JourneyViewProps = {
  ride: ReturnType<typeof useActiveJourney>;
  unavailable: boolean;
  goHome: () => void;
};

const JourneyView = memo(function JourneyView({ ride, unavailable, goHome }: JourneyViewProps) {
  const { width } = useWindowDimensions();
  const {
    status, mode, journey, currentStepIndex, routeLine, disruptionIndex,
    acknowledgedUpdate, feedStatus, autoSimulate, advanceStep, triggerDisruption,
    acknowledgeDisruption, setFeedStatus, setAutoSimulate,
  } = ride;
  const [toolsOpen, setToolsOpen] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const noteKey = [mode, currentStepIndex, journey?.steps[currentStepIndex]?.action].join(':');
  const previousNote = useRef(noteKey);
  useEffect(() => {
    // A local update needs its new instruction in view, not another screen entrance.
    if (previousNote.current !== noteKey) scroll.current?.scrollTo({ y: 0, animated: false });
    previousNote.current = noteKey;
  }, [noteKey]);

  useFocusEffect(useCallback(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (mode === 'updates' || status === 'active' || status === 'disrupted') {
        goHome();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [mode, status, goHome]));

  if (!journey) {
    return <SafeAreaView style={styles.screen}><AtlasSheet style={styles.note}>
      <AtlasHeading title={unavailable ? t('Journey unavailable','הנסיעה אינה זמינה') : t('Loading journey…','הנסיעה בטעינה…')}/>
      {unavailable && <AtlasAction label={t('Home','בית')} onPress={goHome}/>}
    </AtlasSheet></SafeAreaView>;
  }
  const { scenario, steps, route } = journey;
  const step = steps[currentStepIndex];
  if (!step) return null;
  const next = steps[currentStepIndex + 1];
  const alert = mode === 'updates' ? scenario.disruptions[disruptionIndex] : undefined;
  const sample = ride.source !== 'server';
  const provenance = feedStatus === 'stale' ? t('Prediction stale · Use the schedule','התחזית אינה עדכנית · יש להיעזר בלוח הזמנים')
    : feedStatus === 'scheduled' ? t('Schedule only','לוח זמנים בלבד') : sample ? t('Simulated · Scheduled times','הדמיה · שעות מתוכננות')
      : t('Service updates · Scheduled times','עדכוני שירות · שעות מתוכננות');
  return <SafeAreaView style={styles.screen}>
    <StatusBar barStyle="dark-content"/>
    <ScrollView ref={scroll} contentContainerStyle={styles.content}>
      <View style={styles.header}><Text variant="atlasSubhead" accessibilityLabel="Loba">loba</Text><Text variant="atlasKicker">
        {sample ? t('Sample ride','נסיעה לדוגמה') : t('Journey','נסיעה')}</Text></View>
      <FoldRideMap step={step} previous={steps[currentStepIndex - 1]} width={Math.min(520,width)}/>
      <AtlasSheet style={styles.note}>
        {alert ? <>
          <AtlasHeading eyebrow={t('Field note / Service update','הנחיה / עדכון שירות')} title={alert.title} detail={alert.detail}/>
          <AtlasRule/><View accessibilityRole="alert"><AtlasNote tone="warning">{alert.action}</AtlasNote></View>
          {alert.rerouteLine && <AtlasAction label={t('Use line ', 'שימוש בקו ') + iso(alert.rerouteLine)} onPress={() => acknowledgeDisruption(true)}/>}
          <AtlasAction secondary={!!alert.rerouteLine} label={t('Review on map','בדיקה במפה')} onPress={goHome}/>
          <AtlasAction secondary label={alert.rerouteLine ? t('Keep original route','שמירה על המסלול המקורי') : t('Return to guidance','חזרה להנחיות')} onPress={() => acknowledgeDisruption(false)}/>
        </> : <>
          <FoldRideNote route={route} step={step} next={next} busLine={routeLine}/>
          {next && next.kind !== 'arrived' && <><AtlasFact label={t('Next planned step','השלב הבא בתכנון')}
            value={next.kind === 'transfer' ? t('Change at ','החלפה ב') + step.stopName : foldStepLabel(next, routeLine)}/></>}
          <AtlasFact label={t('Scheduled arrival','הגעה מתוכננת')} value={iso(scenario.arrival)}/>
          <View accessibilityLiveRegion="polite"><AtlasNote tone={feedStatus === 'stale' ? 'warning' : 'neutral'}>{provenance}</AtlasNote></View>
          {!!acknowledgedUpdate && <AtlasNote>{acknowledgedUpdate}</AtlasNote>}
          <AtlasAction label={t('Minimize to map','חזרה למפה')} onPress={goHome}/>
          {sample && <>
            <FeedbackPressable accessibilityRole="button" accessibilityState={{ expanded: toolsOpen }} onPress={() => setToolsOpen(!toolsOpen)} style={styles.tools}>
              <Text variant="atlasBody">{toolsOpen ? t('Hide simulation controls','הסתרת בקרי ההדמיה') : t('Show simulation controls','הצגת בקרי ההדמיה')}</Text>
            </FeedbackPressable>
            {toolsOpen && <View style={styles.note}>
              <AtlasAction secondary label={t('Next cue','להנחיה הבאה')} onPress={advanceStep}/>
              <AtlasAction secondary label={t('Simulate alert','הדמיית התראה')} onPress={triggerDisruption}/>
              <FeedbackPressable accessibilityRole="switch" accessibilityState={{ checked: autoSimulate }} onPress={() => setAutoSimulate(!autoSimulate)} style={styles.tools}>
                <Text variant="atlasBody">{autoSimulate ? t('Auto: On','הדמיה אוטומטית: פעילה') : t('Auto: Off','הדמיה אוטומטית: כבויה')}</Text>
              </FeedbackPressable>
              <AtlasAction secondary label={t('Cycle feed freshness','שינוי עדכניות המידע')} onPress={() => setFeedStatus(feedStatus === 'simulated' || feedStatus === 'live' ? 'stale' : feedStatus === 'stale' ? 'scheduled' : 'simulated')}/>
            </View>}
          </>}
        </>}
      </AtlasSheet>
    </ScrollView>
  </SafeAreaView>;
}, (previous, next) => {
  // Keep the outgoing scene intact until the stack removes it. The provider
  // emits an arrival step and then clears the ride before the navigator finishes returning to Home.
  if (!previous.ride.journey) return false;
  const { journey, currentStepIndex } = next.ride;
  return !journey || journey.steps[currentStepIndex]?.kind === 'arrived';
});

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: atlas.paper },
  content: { flexGrow: 1, width: '100%', maxWidth: 520, alignSelf: 'center', paddingBottom: atlas.gutter },
  header: { paddingHorizontal: atlas.gutter, paddingVertical: atlas.rowGap, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: atlas.rowGap },
  note: { gap: atlas.rowGap }, tools: { minHeight: atlas.touch, justifyContent: 'center', alignItems: 'center' },
});
