import { focusManager } from '@tanstack/react-query';

// The app's query provider bridges native AppState; the web manager observes visibility.
export function runWhileForeground(start: () => () => void) {
  let stop: (() => void) | undefined;
  const sync = () => {
    if (focusManager.isFocused()) stop ??= start();
    else { stop?.(); stop = undefined; }
  };
  const unsubscribe = focusManager.subscribe(sync);
  sync();
  return () => { unsubscribe(); stop?.(); stop = undefined; };
}
