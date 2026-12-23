// Run with Node 22.18+ and Inkscape after changing the station artwork or palette.
// All native map sprites render from the same vectors as the accessible UI.
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {stationSignSvg} from '../src/components/transit/station-sign-art.ts';

const palette = JSON.parse(readFileSync(new URL('../palette.json', import.meta.url), 'utf8'));
for (const mode of ['bus','train','lightRail']) {
  for (const scale of [1,2,3]) {
    const suffix = scale === 1 ? '' : `@${scale}x`;
    const dest = fileURLToPath(new URL(`../assets/map/station-${mode}${suffix}.png`, import.meta.url));
    execFileSync('inkscape', ['--pipe',`--export-width=${32 * scale}`,`--export-filename=${dest}`], {input:stationSignSvg(mode,palette)});
  }
}

// Keep the native geographically anchored heading sprite identical to Loba's arrow.
for (const scale of [1,2,3]) {
  const suffix=scale===1?'':'@'+scale+'x';
  const dest=fileURLToPath(new URL(`../assets/map/location-heading${suffix}.png`,import.meta.url));
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="56" height="56" viewBox="0 0 56 56"><path d="M26.7 3.5 Q28 1.5 29.3 3.5 L36 13.4 Q37 15.3 35 14.8 Q28 11.6 21 14.8 Q19 15.3 20 13.4 Z" fill="${palette.brandGreen}" stroke="${palette.surface}" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
  execFileSync('inkscape',['--pipe',`--export-width=${56*scale}`,`--export-filename=${dest}`],{input:svg});
}
