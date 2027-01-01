// Generate the map glyph atlas from the same vector masters used in the UI.
// 64px art is sized to ~16–23 logical px by the native symbol layer.
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {baseIconPaths} from '../src/components/icons/icon-art.ts';
import {railGlyphs} from '../src/components/transit/station-sign-art.ts';
const paths={...baseIconPaths,...railGlyphs};
const {surface,dark}=JSON.parse(readFileSync(new URL('../palette.json',import.meta.url),'utf8'));
const icons = ['walk','swap','car','pin','bus','train','lightRail','check','home','work','flag'];
const variants = [...icons.map(icon => ({icon, name: icon, color: surface})),
  ...['home','work','walk','flag'].map(icon => ({icon, name: icon + '-dark', color: dark}))];
for (const {icon,name,color} of variants) {
 const d=paths[icon];
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="${d}" fill="${icon==='walk'?color:'none'}" stroke="${icon==='walk'?'none':color}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
 execFileSync('inkscape',['--pipe','--export-width=64',`--export-filename=${fileURLToPath(new URL('../assets/map/guidance-'+name+'.png',import.meta.url))}`],{input:svg});
}
