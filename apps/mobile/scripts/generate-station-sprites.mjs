// Run with Node 22.18+ and Inkscape after changing the station artwork or palette.
// All native map sprites render from the same vectors as the accessible UI.
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {stationSignSvg} from '../src/components/station-sign-art.ts';

const palette = JSON.parse(readFileSync(new URL('../palette.json', import.meta.url), 'utf8'));
for (const mode of ['bus','train','lightRail']) {
  for (const scale of [1,2,3]) {
    const suffix = scale === 1 ? '' : `@${scale}x`;
    const dest = fileURLToPath(new URL(`../assets/map/station-${mode}${suffix}.png`, import.meta.url));
    execFileSync('inkscape', ['--pipe',`--export-width=${32 * scale}`,`--export-filename=${dest}`], {input:stationSignSvg(mode,palette)});
  }
}
