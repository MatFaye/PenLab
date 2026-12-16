/* Same 24-point arc-length representation and layer order as research/train_robust.py. */
(function(root){
'use strict';
const alphabet='abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
function features(p){
  if(!p.length)throw Error('empty path');
  const n=p.length,d=new Float64Array(n);
  for(let i=1;i<n;i++)d[i]=d[i-1]+Math.hypot(p[i].x-p[i-1].x,p[i].y-p[i-1].y);
  const r=new Float32Array(94);
  let k=1;
  const x=[],y=[];
  for(let i=0;i<24;i++){
    const a=d[n-1]*i/23;
    while(k<n-1&&d[k]<a)k++;
    const u=p[k-1],v=p[k]||u,f=n<2?0:(a-d[k-1])/Math.max(1e-12,d[k]-d[k-1]);
    x.push(u.x+f*(v.x-u.x));y.push(u.y+f*(v.y-u.y));
  }
  const s=Math.max(.001,Math.hypot(Math.max(...x)-Math.min(...x),Math.max(...y)-Math.min(...y)));
  for(const [j,v] of [x,y].entries()){
    const m=v.reduce((a,b)=>a+b,0)/24;
    for(let i=0;i<24;i++){
      r[2*i+j]=(v[i]-m)*3/s;
      if(i)r[46+2*i+j]=(v[i]-v[i-1])*8/s;
    }
  }
  return r;
}
class Robust {
  constructor(bytes){
    const buf=ArrayBuffer.isView(bytes)?bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength):bytes;
    if(buf.byteLength!==4+4*(144*95+96*145+52*97)||String.fromCharCode(...new Uint8Array(buf,0,4))!=='PLR1')throw Error('Bad PLR1 model');
    this.w=new Float32Array(buf,4);
  }
  predict(input){
    const w=this.w;let v=input,o=0;
    for(const n of [144,96,52]){
      const out=new Float64Array(n),b=o+v.length*n;
      for(let j=0;j<n;j++){
        let s=w[b+j];for(let k=0;k<v.length;k++)s+=w[o++]*v[k];
        out[j]=n===52?s:Math.max(0,s);
      }
      v=out;o+=n;
    }
    const max=Math.max(...v);let sum=0;
    for(let i=0;i<v.length;i++)sum+=v[i]=Math.exp(v[i]-max);
    return Array.from(v,x=>x/sum);
  }
  score(stroke){return this.predict(features(stroke))}
}
root.PenRobust={Robust,alphabet,features};
})(globalThis);
