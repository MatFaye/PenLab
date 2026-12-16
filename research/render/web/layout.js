/* Barrel track -> upright pen strokes for reader.js. Same rules as path() in ../read.py, no answers involved.
   track: {t,point,axis,shots,height} as written by ../../barrel/track.py (times in s, points in px, 1080 px wide)
   spans: [[firstSample,lastSample],...] at 30 samples per second, one per letter or stroke */
export function layout(track,spans,{below=140,hand='right'}={}){
  const {t,point:P,axis:A,shots}=track,out=[];
  for(const [s,e] of spans){
    const all=[];for(let i=0;i<t.length;i++)if(A[i]&&t[i]>=s/30&&t[i]<=e/30)all.push(i);if(all.length<2)continue;
    const mid=all[all.length>>1],first=shots.find(([a,b])=>a<=mid&&mid<=b)?.[0];if(first===undefined)continue;
    const k=(track.height+below-P[first][1])/A[first][1],u=A[Math.min(first+3,A.length-1)]||A[first];       // the hidden tip sits on the barrel's line
    const g=Math.atan2(u[1],u[0])-(hand==='left'?-Math.PI*5/4:Math.PI/4),c=Math.cos(g),n=Math.sin(g);      // baseline from the way the barrel leans
    out.push(all.filter(i=>i>=first).map(i=>{const x=P[i][0]+k*A[i][0],y=P[i][1]+k*A[i][1];return [x*c+y*n,y*c-x*n]}));
  }
  const box=p=>p.reduce(([a,b,c,d],[x,y])=>[Math.min(a,x),Math.max(b,x),Math.min(c,y),Math.max(d,y)],[Infinity,-Infinity,Infinity,-Infinity]);
  if(shots.length>2){let x=0;return out.map(p=>{const [a,b,c,d]=box(p),q=p.map(([u,v])=>[u-a+x,v-c-(d-c)/2]);x+=b-a+25;return q})}   // joined takes carry no real spacing
  if(out.length>2){                                                                                            // level one continuous line
    const m=out.map(p=>[p.reduce((s,q)=>s+q[0],0)/p.length,p.reduce((s,q)=>s+q[1],0)/p.length]),X=m.reduce((s,q)=>s+q[0],0)/m.length,Y=m.reduce((s,q)=>s+q[1],0)/m.length;
    const g=Math.atan(m.reduce((s,q)=>s+(q[0]-X)*(q[1]-Y),0)/Math.max(1e-9,m.reduce((s,q)=>s+(q[0]-X)**2,0))),c=Math.cos(g),n=Math.sin(g);return out.map(p=>p.map(([x,y])=>[x*c+y*n,y*c-x*n]));
  }
  return out;
}
