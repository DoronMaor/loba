export const splashTiming = {
  holdMs: 360,
  morphMs: 1080,
};

export function getSplashKeyframes(width: number, height: number, top: number) {
  return [
    // The phase numbers match the named design references.
    { phase: 0, left: 0, top: 0, width, height, radius: 0, logoScale: 288 / (29 * 5) },
    { phase: 0.2, left: width * .045, top: height * .12, width: Math.min(width * .69, 320), height: height * .44, radius: 140, logoScale: 1.65 },
    { phase: 0.4, left: width * .055, top: height * .13, width: Math.min(width * .48, 220), height: height * .18, radius: 100, logoScale: 1.25 },
    { phase: 0.8, left: 15, top: top + 10, width: 122, height: 54, radius: 29, logoScale: 1.04 },
    { phase: 1, left: 15, top, width: 116, height: 52, radius: 26, logoScale: 1 },
  ];
}
