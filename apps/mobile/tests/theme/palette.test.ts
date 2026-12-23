import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { buttons, colors, typeSize } from '@/theme/index';
import { transportColors } from '@/services/transit/transport-mode';

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(path) ? [path] : [];
  });
}

test('app source uses theme tokens instead of inline color values', () => {
  const literals = /#[\da-f]{3,8}\b|\b(?:rgb|hsl)a?\(|['"](white|black|green|red|blue)['"]/i;
  expect(sourceFiles(join(__dirname, '../../src')).filter(path =>
    literals.test(readFileSync(path, 'utf8'))
  )).toEqual([]);
});

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map(offset => {
    const c = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function checkContrast(text: string[], backgrounds: string[]) {
  for (const fg of text) for (const bg of backgrounds) {
    const a = luminance(fg);
    const b = luminance(bg);
    expect((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toBeGreaterThanOrEqual(4.5);
  }
}

test('body text, service badges and status labels remain legible', () => {
  checkContrast(
    [colors.ink, colors.inkMuted, colors.inkSubtle, colors.accent, ...Object.values(transportColors), colors.warning, colors.danger],
    [colors.surface, colors.bg, colors.surfaceMuted, colors.accentSoft],
  );
  checkContrast(
    [colors.white, colors.onDarkMuted, colors.accentBright, colors.warningBright, colors.dangerBright],
    [colors.dark, colors.darkElevated, colors.darkCard],
  );
});

test('service badges keep distinct fills and readable white labels', () => {
  const { bus, train, lightRail } = transportColors;
  expect(new Set([bus, train, lightRail]).size).toBe(3);
  expect(luminance(train)).toBeLessThan(luminance(bus));
  checkContrast([colors.white], [bus, train, lightRail, colors.dark]);
});

test('private ride slider and thumb remain visible on the neutral New Ride surface', () => {
  const contrast = (fg: string, bg: string) => {
    const [high, low] = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
    return (high + 0.05) / (low + 0.05);
  };
  expect(contrast(colors.controlBorder, colors.surfaceMuted)).toBeGreaterThanOrEqual(3);
  expect(contrast(colors.dark, colors.controlBorder)).toBeGreaterThanOrEqual(3);
  expect(contrast(colors.dark, colors.surface)).toBeGreaterThanOrEqual(3);
});

test('Fold Atlas reading surfaces, labels and commitment stay legible', () => {
  checkContrast([colors.atlasInk, colors.atlasMuted], [colors.atlasPaper, colors.atlasSoft]);
  checkContrast([colors.atlasWarning], [colors.atlasWarningSurface]);
  checkContrast([colors.white], [colors.atlasAction]);
});

test('HIG typography floor and icon button hit-target invariants hold', () => {
  expect(Math.min(...Object.values(typeSize))).toBeGreaterThanOrEqual(11);
  expect(buttons.iconCircle.width).toBeGreaterThanOrEqual(44);
  expect(buttons.iconCircle.height).toBeGreaterThanOrEqual(44);
});
