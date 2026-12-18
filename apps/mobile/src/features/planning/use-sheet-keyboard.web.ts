import { useCallback, type ComponentRef, type RefObject } from 'react';
import { useFocusEffect } from 'expo-router';
import type { View } from 'react-native';

const focusable = 'button, input, [role="button"], [tabindex]';

export function useSheetKeyboard(scope: RefObject<ComponentRef<typeof View> | null>, dismiss: () => void) {
  useFocusEffect(useCallback(() => {
    const panel = scope.current as unknown as HTMLElement | null;
    if (!panel) return;
    const opener = document.activeElement;
    const route = window.location.pathname;
    const controls = () => [...panel.querySelectorAll<HTMLElement>(focusable)].filter((node) =>
      node.tabIndex >= 0 && !node.matches(':disabled, [aria-disabled="true"]') && node.getClientRects().length > 0,
    );
    const frame = requestAnimationFrame(() => {
      const close = controls().find((node) => node.getAttribute('aria-label') === 'Close new ride');
      (close ?? controls()[0])?.focus();
    });

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        dismiss();
      }
      if (event.key !== 'Tab') return;
      const items = controls();
      const first = items[0];
      const last = items.at(-1);
      if (!first || !last) return;
      const active = document.activeElement;
      if (!items.includes(active as HTMLElement) || active === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    }

    document.addEventListener('keydown', onKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', onKeyDown);
      if (window.location.pathname === route && opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, [dismiss, scope]));
}
