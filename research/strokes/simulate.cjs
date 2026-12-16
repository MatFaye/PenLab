/* Synthetic check only. Templates and test strokes share one source, so this is an upper bound, not camera accuracy.
   node simulate.cjs [characters=200] [seed=1] */
const fs=require('node:fs'),path=require('node:path');process.chdir(__dirname);require('./strokes.js');
const rd=new PenStrokes.Reader(fs.readFileSync('hanzi.bin'),fs.readFileSync('words.txt','utf8'));
let z=Number(process.argv[3]||1)>>>0;const u=()=>{z=(z+0x6D2B79F5)|0;let t=Math.imul(z^z>>>15,1|z);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296},g=()=>Math.sqrt(-2*Math.log(1-u()))*Math.cos(2*Math.PI*u());
function write(t,noise,join){
  const a=(u()-.5)*24*Math.PI/180,k=.65+u()*.8,sh=(u()-.5)*.4,out=[];
  for(let j=0;j<t.n;j++){
    const ox=g()*noise,oy=g()*noise,bx=g()*noise,by=g()*noise;
    const p=Array.from({length:8},(_,i)=>{const c=2*Math.round(i*15/7),x=t.s[j][c],y=t.s[j][c+1],f=i/7-.5,X=x+ox+bx*f+g()*noise*.3,Y=(y+oy+by*f+g()*noise*.3)*k,S=X+sh*Y;return {x:S*Math.cos(a)-Y*Math.sin(a),y:S*Math.sin(a)+Y*Math.cos(a)}});
    if(j&&u()<join)out.at(-1).push(...p);else out.push(p);
  }
  return out;
}
const N=Number(process.argv[2]||200),pool=rd.chars.slice(0,2500),pick=Array.from({length:N},()=>pool[Math.floor(u()*pool.length)]);
for(const [noise,join] of [[.03,0],[.06,.1],[.1,.1],[.1,.25],[.15,.2]]){
  let one=0,ten=0;const t0=performance.now();
  for(const t of pick){const r=rd.read(write(t,noise,join),10).findIndex(x=>x.char===t.c);one+=r===0;ten+=r>=0}
  console.log(`noise ${(100*noise).toFixed(0)}% of character size, ${100*join}% joined strokes: first ${one}/${N}, top ten ${ten}/${N}, ${Math.round((performance.now()-t0)/N)} ms each`);
}
