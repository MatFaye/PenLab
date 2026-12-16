// Run with Node 22.12+ from anywhere. The geometry comes from the shipped implementation.
// The predictions are annotations from a saved run. They never choose the time windows.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import '../../docs/engine.js';
import {design} from '../../docs/ocr/motion.js';
const here=name=>new URL(name,import.meta.url);
const r=JSON.parse(fs.readFileSync(here('result.json'),'utf8'));
const {clip,shots,spans,counts,words,frames,gate,opts}=r;
const [plans]=design({clip,shots,spans,counts,words,frames,gate},opts);
const views=r.ocr.lines[0].views;
assert.equal(plans.length,views.length);
plans.forEach(({method,spans,below},i)=>{
  assert.deepEqual([method,spans,below],[views[i].method,views[i].spans,views[i].below]);
});
const db=clip.db, sorted=db.toSorted((a,b)=>a-b);
const q=x=>sorted[Math.floor(x*(db.length-1))];
const threshold=q(.2)+.55*(q(.88)-q(.2));
const audio=Pen.soundCuts(db);
assert.deepEqual(audio,plans[0].spans);
const mask=sp=>db.map((_,i)=>sp.some(([a,b])=>a<=i&&i<=b));
const active=mask(audio);
const rows=plans.map((p,i)=>{
  const flags=mask(p.spans), v=views[i];
  const count=f=>flags.filter((on,j)=>f(on,active[j],db[j]>threshold)).length;
  return [p.method,p.below,p.spans.length,count(on=>on),count((o,a)=>o&&!a),
    count((o,a,l)=>o&&!a&&!l),count((o,a)=>a&&!o),count((o,a,l)=>a&&!o&&l),
    v.text,v.votes,v.of,v.words[0],v.scores[0].toFixed(3),v.words[1],v.scores[1].toFixed(3)];
});
const header='method,below,segments,frames_included,added,added_below_gate,removed,removed_above_gate,raw,raw_votes,renders,first,score,second,runner_up_score';
fs.writeFileSync(here('checks.csv'),[header,...rows.map(a=>a.join(','))].join('\n')+'\n');
// Invert the ranking test. How much support survives when depth-only repetitions count once?
const byTime=new Map();
plans.forEach((p,i)=>{
  const k=JSON.stringify(p.spans);
  if(!byTime.has(k))byTime.set(k,new Set());
  byTime.get(k).add(views[i].words[0]);
});
const tally={};
for(const s of byTime.values())for(const word of s)tally[word]=(tally[word]||0)+1/s.size;
console.log({threshold,unique:byTime.size,timeVotes:tally});
const f=x=>x.toFixed(2);
const start=(w,h,title)=>`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="Arial, sans-serif"><title>${title}</title><rect width="100%" height="100%" fill="#f1f5fc"/>`;
const box=(x,y,w,h,fill,rad=0)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rad}" fill="${fill}"/>`;
const label=(x,y,s,size=17,fill='#23385d',weight=500)=>`<text x="${x}" y="${y}" fill="${fill}" font-size="${size}" font-weight="${weight}">${s}</text>`;
const line=(points,color,w,dash='none')=>`<polyline points="${points.map(([x,y])=>f(x)+','+f(y)).join(' ')}" fill="none" stroke="${color}" stroke-width="${w}" stroke-dasharray="${dash}" stroke-linejoin="round" stroke-linecap="round"/>`;
const write=(name,svg)=>fs.writeFileSync(here(name+'.svg'),svg+'</svg>\n');
const palette=['#234ad0','#007765'];
let s=start(1230,495,'D3 / observed sound and inferred contact intervals');
s+=label(42,46,'D3   /   Timing evidence',29,'#10274b',700)+label(42,77,'154 samples at 30 Hz    ·    each colored strip marks a retained interval    ·    frame numbers start at zero',18);
s+=box(32,101,1166,360,'white',16);
const x=i=>184+i*6.35, y=v=>151+(-50-Math.max(-92,v))*3;
for(const v of [-50,-70,-90])s+=label(65,y(v)+6,v+' dB')+line([[x(0),y(v)],[x(frames),y(v)]],'#dfe7f4',1);
for(const [i,[a,b]] of audio.entries())s+=box(x(a),139,x(b+1)-x(a),150,i%2?'#e1f5ee':'#e9eeff')+label(x(a)+3,129,a+'–'+b,16,palette[i%2],700);
s+=line(db.map((v,i)=>[x(i+.5),y(v)]),'#17365f',2.6);
s+=line([[x(0),y(threshold)],[x(frames),y(threshold)]],'#cf5624',2,'6 5');
for(const [j,[name,cuts]] of [['Audio',audio],['Contacts',plans[1].spans],['Core',plans[2].spans]].entries()){
  const Y=308+j*31;s+=label(65,Y+15,name);
  cuts.forEach(([a,b],i)=>{s+=box(x(a),Y,x(b+1)-x(a),17,palette[i%2],3)});
}
for(let i=0;i<=5;i++)s+=label(x(i*30)-4,431,i+' s',17);
s+=label(40,484,'Dashed line   '+f(threshold)+' dB   /   contact detector uses '+f(r.threshold)+' dB   /   trace clipped below -92 dB for display only',17,'#80502d');
write('timing',s);
s=start(1230,905,'D3 / nine readings from one barrel track');
s+=label(35,47,'D3   /   Nine reconstructions of one recording',29,'#10274b',700);
s+=label(35,80,'Blue and green alternate across segments. Orange marks the start. Each panel uses a common scale for both axes.',18);
plans.forEach((p,i)=>{
  const v=views[i],x=32+394*(i%3),y=108+252*Math.floor(i/3);
  const points=p.strokes.flat(),xs=points.map(z=>z[0]),ys=points.map(z=>z[1]);
  const x0=Math.min(...xs),y0=Math.min(...ys),w=Math.max(...xs)-x0,h=Math.max(...ys)-y0;
  const k=Math.min(328/w,112/h);
  const title={audio:'Audio',contacts:'Contacts',core:'Core',depth:'Depth'}[p.method]||p.method.replace('edge','Edges ');
  s+=box(x,y,378,237,'white',16)+label(x+18,y+29,'0'+(i+1)+'   /   '+title+'   ·   '+p.below,17,'#475879',700);
  s+=line([[x+17,y+175],[x+361,y+175]],'#e1e8f4',1);
  p.strokes.forEach((stroke,j)=>{
    const coords=stroke.map(([a,b])=>[x+189+(a-x0-w/2)*k,y+103+(b-y0-h/2)*k]);
    s+=line(coords,palette[j%2],3);
    s+=`<circle cx="${f(coords[0][0])}" cy="${f(coords[0][1])}" r="3.8" fill="#ed692b"/>`;
  });
  s+=label(x+18,y+210,v.words[0],24,'#10274b',700)+label(x+159,y+209,'Raw   '+v.text+'   '+v.votes+'/'+v.of,16,'#465779');
});
s+=label(35,889,'Bold = lexicon rank 1. Raw = most frequent direct reading within a panel. These related views are not independent trials.',17);
write('views',s);
