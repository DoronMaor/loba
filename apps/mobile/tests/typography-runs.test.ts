import { hasHebrew, splitHebrewRuns } from '@/theme/typography';

test('mixed signage keeps Hebrew words and marks together without reordering neutral text', () => {
  const label = 'R1: תל אָבִיב / שׁ 42';
  const runs = splitHebrewRuns(label);
  expect(runs.join('')).toBe(label);
  expect(runs.filter(hasHebrew)).toEqual(['תל אָבִיב', 'שׁ']);
  expect(runs.filter(part => !hasHebrew(part))).toEqual(['R1: ', ' / ', ' 42']);
});
