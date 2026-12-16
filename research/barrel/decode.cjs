/* node decode.cjs clip.mp4 ...   Needs clip.barrel.json from track.py. Barrel and sound only. Never reads an answer.
   Fixed rules: baseline 45° from the barrel (right hand), tip 60–300 px below the frame, letters from sound or shot cuts. */
const fs=require('node:fs'),{load}=require('./run.cjs');
const files=process.argv.slice(2).map(f=>require('node:path').resolve(f));
const quant=(a,p)=>a.slice().sort((x,y)=>x-y)[Math.floor(p*(a.length-1))];
async function decode(model,file){
  const b=JSON.parse(fs.readFileSync(file.replace(/\.[^.]+$/,'.barrel.json'),'utf8')),c=await load(file),n=c.rows.length;
  if(!b.shots.length)return {reason:'barrel not found'};
  const map=[];for(let i=0,k=0;i<n;i++){while(k+1<b.t.length&&b.t[k]<i/30-.014)k++;map.push(k)}
  const shots=b.shots.map(([s,e])=>[map.findIndex(k=>k>=s),map.findLastIndex(k=>k<=e)]);
  // One letter per take when takes are joined. Otherwise follow the pauses in the sound.
  let spans=[];
  if(c.db){
    const lo=quant(c.db,.2),th=lo+.45*(quant(c.db,.88)-lo);
    const whole=shots.map(([a,e])=>{let l=-1,h=-1;for(let i=a+1;i<e;i++)if(c.db[i]>th&&(c.db[i+1]>th||c.db[i-1]>th)){if(l<0)l=i;h=i}return [Math.max(a,l-1),Math.min(e,h+2),l]}).filter(([a,e,l])=>l>=0&&e-a>3).map(x=>x.slice(0,2));
    spans=shots.length>2?whole:Pen.soundCuts(c.db,false);
    if(!spans.length||n<75)spans=whole;
  }
  if(!spans.length)return {reason:'no usable sound'};
  const lean=quant(b.shots.map(([s])=>Math.atan2(-b.axis[s+3][1],b.axis[s+3][0])*180/Math.PI),.5)+45,tried=[];
  for(const below of [60,140,220,300]){
    const rows=c.rows.map((r,i)=>{
      let k=map[i],s=b.shots.find(([a,e])=>k>=a&&k<=e);if(!s){s=b.shots.find(([a])=>a>=k)||b.shots.at(-1);k=Math.max(s[0],Math.min(s[1],k))}
      const p0=b.point[s[0]],a0=b.axis[s[0]],K=(b.height+below-p0[1])/a0[1],p=b.point[k],a=b.axis[k];
      return {t:r.t,x:.3*(p[0]+K*a[0]),y:.3*(p[1]+K*a[1]),q:1,kind:'barrel',cut:false};
    });
    const r=await Pen.infer(model,rows,null,{rotation:String(-lean),audio:false,ranges:spans.map(s=>s.map(i=>(i/30).toFixed(4)).join('-')).join(',')});
    if(r.candidates.length)tried.push({below,raw:r.raw,top:r.candidates,score:r.scores[0].rankScore});
  }
  tried.sort((x,y)=>y.score-x.score);
  return {...tried[0],spans,agree:tried.filter(t=>t.top[0]===tried[0].top[0]).length,of:tried.length};
}
module.exports=decode;
if(require.main===module)(async()=>{
  const model=require('../load_model.cjs')();
  for(const f of files){const r=await decode(model,f);console.log(require('node:path').basename(f),r.reason||`${r.raw} → ${r.top.join(', ')} | ${r.spans.length} segments | ${r.agree}/${r.of} tip distances agree`)}
})().catch(e=>{console.error(e);process.exitCode=1});
