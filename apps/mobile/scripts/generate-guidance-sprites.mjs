// Generate the map glyph atlas from the same vector masters used in the UI.
// 64px art is sized to ~16–23 logical px by the native symbol layer.
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {baseIconPaths} from '../src/components/icons/icon-art.ts';
import {railGlyphs} from '../src/components/transit/station-sign-art.ts';
const paths={...baseIconPaths,...railGlyphs};
const {surface}=JSON.parse(readFileSync(new URL('../palette.json',import.meta.url),'utf8'));
for (const icon of ['walk','swap','car','pin','bus','train','lightRail','check','home','work','flag']) {
 const d=paths[icon];
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="${d}" fill="${icon==='walk'?surface:'none'}" stroke="${icon==='walk'?'none':surface}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
 execFileSync('inkscape',['--pipe','--export-width=64',`--export-filename=${fileURLToPath(new URL('../assets/map/guidance-'+icon+'.png',import.meta.url))}`],{input:svg});
}
