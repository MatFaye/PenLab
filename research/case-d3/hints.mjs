// Change the length hint while keeping the geometry and all 12 images identical.
// Splitting the first polyline at a shared vertex preserves its two round caps.
import fs from 'node:fs';
import '../../docs/engine.js';
import {design} from '../../docs/ocr/motion.js';
const dir=process.argv[2];
if(!dir)throw Error('Pass an output directory');
fs.mkdirSync(dir,{recursive:true});
const r=JSON.parse(fs.readFileSync(new URL('result.json',import.meta.url)));
const [primary]=design(r,r.opts)[0];
const [a,...rest]=primary.strokes;
const k=Math.floor(a.length/2);
const strokes=[a.slice(0,k+1),a.slice(k),...rest].map(s=>s.map(([x,y])=>({x,y})));
for(const counts of [[2,2,1,1],[2,1,1,1,1],[1,1,1,1,1,1]]){
  const record={opts:{lang:'en'},strokes,counts,words:[counts.length]};
  fs.writeFileSync(dir+'/'+counts.length+'.json',JSON.stringify(record));
}
