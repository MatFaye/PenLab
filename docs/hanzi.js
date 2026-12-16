/* Offline Chinese reading from pen strokes. Input is motion only: a list of strokes in writing order,
   each a list of {x,y} points recovered from the barrel. No picture of the ink is used.
   Plain JS, no dependencies, independent of docs/engine.js. */
(function(root){
'use strict';
const PACKED=8,P=16;
function resample(p,n=P){
  const d=[0];for(let i=1;i<p.length;i++)d.push(d[i-1]+Math.hypot(p[i].x-p[i-1].x,p[i].y-p[i-1].y));
  const L=d.at(-1),out=new Float64Array(2*n);let j=1;
  for(let k=0;k<n;k++){
    const l=L*k/(n-1);while(j<p.length-1&&d[j]<l)j++;
    const a=p[Math.max(0,j-1)],b=p[Math.min(j,p.length-1)],f=p.length<2?0:(l-d[j-1])/Math.max(1e-9,d[j]-d[j-1]);
    out[2*k]=a.x+f*(b.x-a.x);out[2*k+1]=a.y+f*(b.y-a.y);
  }
  return out;
}
const points=a=>Array.from({length:a.length/2},(_,i)=>({x:a[2*i],y:a[2*i+1]}));
// Fit to a unit box. A flat character such as 一 keeps its shape: the short side is never stretched past 35 %.
function frame(list){
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
  for(const s of list)for(let i=0;i<s.length;i+=2){x0=Math.min(x0,s[i]);x1=Math.max(x1,s[i]);y0=Math.min(y0,s[i+1]);y1=Math.max(y1,s[i+1])}
  const m=Math.max(x1-x0,y1-y0,1e-6),w=Math.max(x1-x0,.35*m),h=Math.max(y1-y0,.35*m),cx=(x0+x1)/2,cy=(y0+y1)/2;
  return list.map(s=>s.map((v,i)=>i%2?(v-cy)/h:(v-cx)/w));
}
class Reader{
  constructor(binary,words=''){
    const b=new Uint8Array(binary),v=new DataView(b.buffer,b.byteOffset,b.byteLength);
    if(String.fromCharCode(...b.subarray(0,4))!=='PLS1'||v.getUint16(6,true)!==PACKED)throw Error('笔画数据不完整');
    this.chars=[];let o=8;
    for(let i=v.getUint16(4,true);i--;){
      const c=String.fromCharCode(v.getUint16(o,true)),n=b[o+2],f=b[o+3]/255;o+=4;
      const raw=[];for(let k=0;k<n;k++,o+=2*PACKED)raw.push(resample(points(Float64Array.from(b.subarray(o,o+2*PACKED)))));
      this.chars.push({c,n,f,s:frame(raw),runs:null});
    }
    this.words=new Map();for(const l of words.split('\n')){const [w,n]=l.split(' ');if(w)this.words.set(w,+n/10)}
  }
  // runs[j][k]: template strokes j..j+k written without lifting the pen.
  runs(t){
    if(!t.runs)t.runs=t.s.map((_,j)=>{const r=[t.s[j]];let p=points(t.s[j]);for(let k=1;k<5&&j+k<t.n;k++){p=p.concat(points(t.s[j+k]));r.push(resample(p))}return r});
    return t.runs;
  }
  align(a,joined,t){
    const n=a.length,m=t.n,runs=this.runs(t),W=m+1,D=new Float64Array((n+1)*W).fill(Infinity),B=new Int16Array((n+1)*W);D[0]=0;
    const dist=(p,q)=>{let s=0;for(let i=0;i<2*P;i++)s+=(p[i]-q[i])**2;                                        // place and shape
      let e=0;for(let i=2;i<2*P;i++)e+=((p[i]-p[i-2])-(q[i]-q[i-2]))**2;return s/P+10*e/(P-1)};             // direction of travel
    for(let i=0;i<n;i++)for(let j=0;j<m;j++){
      const d=D[i*W+j];if(d===Infinity)continue;
      for(let k=0;k<runs[j].length;k++){const c=d+dist(a[i],runs[j][k])*(1+.6*k)+.022*k,z=(i+1)*W+j+k+1;if(c<D[z]){D[z]=c;B[z]=10+k}}
      for(let k=0;k<joined[i].length;k++){const c=d+dist(joined[i][k],runs[j][0])*(1.6+.6*k)+.05*(k+1),z=(i+k+2)*W+j+1;if(c<D[z]){D[z]=c;B[z]=20+k}}
    }
    return {cost:D[n*W+m]/Math.max(n,m),B,W};
  }
  // Candidates for strokes that belong to one character.
  read(strokes,top=10){
    const raw=strokes.filter(s=>s.length).map(s=>resample(s)),n=raw.length;if(!n)return [];
    const prep=list=>{const a=frame(list);return [a,a.map((_,i)=>{const r=[];let p=points(a[i]);for(let k=1;k<3&&i+k<n;k++){p=p.concat(points(a[i+k]));r.push(resample(p))}return r})]};
    let [a,joined]=prep(raw),list=[];
    for(const t of this.chars){if(t.n<n/2.2||t.n>4.5*n+1)continue;const r=this.align(a,joined,t);if(r.cost<Infinity)list.push({t,cost:r.cost,...r})}
    list.sort((x,y)=>x.cost-y.cost);list=list.slice(0,160);
    // A camera sees the page at an angle. Refit the best matches with one mild affine map each.
    for(const z of list){
      const p=[],q=[],runs=this.runs(z.t);let i=n,j=z.t.n;
      while(i>0){const b=z.B[i*z.W+j];let u,w;if(b>=20){const k=b-20;i-=k+2;j--;u=joined[i][k];w=runs[j][0]}else{const k=b-10;i--;j-=k+1;u=a[i];w=runs[j][k]}for(let g=0;g<P;g++){p.push([u[2*g],u[2*g+1]]);q.push([w[2*g],w[2*g+1]])}}
      const M=[[0,0,0],[0,0,0],[0,0,0]],R=[[0,0],[0,0],[0,0]],lam=.12*p.length;
      p.forEach(([x,y],g)=>{const v=[x,y,1];for(let r=0;r<3;r++){for(let c=0;c<3;c++)M[r][c]+=v[r]*v[c];R[r][0]+=v[r]*q[g][0];R[r][1]+=v[r]*q[g][1]}});
      M[0][0]+=lam*.2;M[1][1]+=lam*.2;R[0][0]+=lam*.2;R[1][1]+=lam*.2;
      for(let r=0;r<3;r++){const v=M[r][r]||1e-9;for(let c=0;c<3;c++)M[r][c]/=v;R[r][0]/=v;R[r][1]/=v;for(let k=0;k<3;k++)if(k!==r){const f=M[k][r];for(let c=0;c<3;c++)M[k][c]-=f*M[r][c];R[k][0]-=f*R[r][0];R[k][1]-=f*R[r][1]}}
      const map=s=>s.map((_,g)=>g%2?s[g-1]*R[0][1]+s[g]*R[1][1]+R[2][1]:s[g]*R[0][0]+s[g+1]*R[1][0]+R[2][0]);
      const bend=(R[0][0]-1)**2+(R[1][1]-1)**2+R[0][1]**2+R[1][0]**2;
      z.cost=Math.min(z.cost,this.align(a.map(map),joined.map(x=>x.map(map)),z.t).cost+.05*bend);
    }
    return list.map(z=>({char:z.t.c,cost:z.cost,score:-z.cost*18+1.6*z.t.f})).sort((x,y)=>y.score-x.score).slice(0,top);
  }
  // Words and phrases: combine candidate lists, one per character, with a word list.
  phrase(lists,beam=200){
    let best=[{text:'',score:0,cut:0}];
    for(const list of lists){
      const next=[];
      for(const b of best)for(const c of list)next.push({text:b.text+c.char,score:b.score+c.score});
      best=next.sort((x,y)=>y.score-x.score).slice(0,beam*4);
    }
    const lm=t=>{const D=[0];for(let i=1;i<=t.length;i++){D[i]=D[i-1]-.4;for(let k=2;k<=4&&k<=i;k++){const f=this.words.get(t.slice(i-k,i));if(f!==undefined)D[i]=Math.max(D[i],D[i-k]+.25*f+.5*(k-1))}}return D[t.length]};
    return best.map(b=>({text:b.text,score:b.score+lm(b.text)})).sort((x,y)=>y.score-x.score).slice(0,5);
  }
}
root.PenStrokes={Reader,resample};
})(globalThis);
