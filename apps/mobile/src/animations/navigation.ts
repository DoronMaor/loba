// The New Ride → Route Options push is the reference for every stack route.
// The navigator owns the inverse pop, gestures and platform fallbacks.
export function routeAnimation(reduceMotion: boolean | null) {
  return reduceMotion === false ? 'slide_from_right' as const : 'none' as const;
}
