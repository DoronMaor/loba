import { getJourneyPreview } from '../../src/services/journey/journey';
import { foldStepLabel } from '../../src/features/journey/lib/fold-step-label';

test('Hebrew and English boarding cues preserve the same isolated ID and supplied place', async () => {
  const {steps} = (await getJourneyPreview('home', 'recommended'))!;
  const board = steps.find(step => step.kind === 'lightRail' && step.action === 'Wait here')!;
  const hebrew = foldStepLabel(board, undefined, true);
  expect(hebrew).toContain('עלייה לקו');
  expect(hebrew).toContain('\u2068R1\u2069');
  expect(hebrew).toContain(board.stopName);
  expect(foldStepLabel(board, '99', false)).toContain('Board \u2068R1\u2069');
});
