// One vector master for every in-app plaque and its bundled MapLibre sprite.
export const railGlyphs = {
  train: 'M16 3c-5.7 0-8.8 2.5-9.2 7.8L6.2 19c-.2 2.6 1.3 4.3 3.9 4.8L16 25l5.9-1.2c2.6-.5 4.1-2.2 3.9-4.8l-.6-8.2C24.8 5.5 21.7 3 16 3ZM10.1 8.5h11.8l.6 5.3H9.5ZM10.4 18.5h1.8m7.6 0h1.8M11 24l-4 5m14-5 4 5M9 27h14',
  lightRail: 'M9 5.8l6-3.5 6 3.5-6 3.5Zm6 3.5v1.2M7 10.5h15q2 0 3 2.5l3 7q1 3-2 3H6q-3 0-3-3v-5q0-4.5 4-4.5ZM3.5 18h23.6M11 11v7m7-7v7M8 23a2.5 2.5 0 0 0 5 0m7 0a2.5 2.5 0 0 0 5 0',
} as const;

type SignPalette = Record<'bus' | 'rail' | 'train' | 'surfaceMuted' | 'busSignStripe' | 'surface' | 'signFrame', string>;
export function stationSignSvg(mode: 'bus' | keyof typeof railGlyphs, p: SignPalette) {
  const face = mode === 'bus' ? p.bus : mode === 'train' ? p.train : p.rail;
  const stripe = mode === 'bus' ? p.busSignStripe : p.surfaceMuted;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 30" width="40" height="30">
  <rect width="40" height="30" rx="6" fill="${p.signFrame}"/>
  <rect x="1.4" y="1.4" width="37.2" height="27.2" rx="4.7" fill="${face}"/>
  <path d="M1.4 21.6h37.2v2.3a4.7 4.7 0 0 1-4.7 4.7H6.1a4.7 4.7 0 0 1-4.7-4.7Z" fill="${stripe}"/>
  ${mode === 'bus' ? `<path d="M6 15c0-5 2-9 6-9h18a3.5 3.5 0 0 1 3.5 3.5V15a2 2 0 0 1-2 2h-1.2a2.7 2.7 0 0 0-5.3 0H14a2.7 2.7 0 0 0-5.3 0H7.5C6.5 17 6 16.4 6 15Z" fill="${p.surface}"/>
  <path d="M7.5 13.7c.4-3.7 1.8-5.9 4.5-5.9h1v4.6c-2 0-4 .5-5.5 1.3ZM14.2 7.8h4.8V12h-4.8Zm6 0h4.9V12h-4.9Zm6.1 0h3.5a2.2 2.2 0 0 1 2.2 2.2v2h-5.7Z" fill="${face}"/>
  <circle cx="11.35" cy="17.1" r="1.75" fill="${p.surface}"/>
  <circle cx="27.65" cy="17.1" r="1.75" fill="${p.surface}"/>` :
  `<path transform="translate(7.2 0.5) scale(0.8 0.68)" d="${railGlyphs[mode]}" fill="none" stroke="${p.surface}" stroke-width="2.295" stroke-linecap="round" stroke-linejoin="round"/>`}
</svg>`;
}
