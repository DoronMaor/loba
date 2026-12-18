import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo } from 'react-native';

const MotionPreference = createContext<boolean | null>(null);

export function MotionPreferences({ children }: { children: ReactNode }) {
  const [reducedMotion, setReducedMotion] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    let receivedChange = false;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (value) => {
      receivedChange = true;
      setReducedMotion(value);
    });
    const initialize = (value: boolean) => {
      if (active && !receivedChange) setReducedMotion(value);
    };
    void AccessibilityInfo.isReduceMotionEnabled().then(initialize, () => initialize(true));
    return () => { active = false; subscription.remove(); };
  }, []);

  return <MotionPreference.Provider value={reducedMotion}>{children}</MotionPreference.Provider>;
}

export function useReducedMotion() {
  return useContext(MotionPreference);
}
