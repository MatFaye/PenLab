/* PenLab 5.4. Based on research/render/web/layout.js at 230e2c1.
   Time is relative to the clip. The shaft axis spans 100 units in a 1080-wide crop.
   At a cut only whole takes are translated. Never move individual strokes inside a take. */
export function layout(track,spans,{below=140,hand='right',rotation='auto',level=true}={}){
  const {t,point:P,axis:A,shots}=track,out=[],ids=[];
  for(const [s,e] of spans){
    const all=[];
    for(let i=0;i<t.length;i++)if(A[i]&&t[i]>=s/30&&t[i]<=e/30)all.push(i);
    if(all.length<2)continue;
    const mid=all[all.length>>1],shot=shots.findIndex(([a,b])=>a<=mid&&mid<=b);
    if(shot<0)continue;
    const [first,last]=shots[shot];
    const k=(track.height+below-P[first][1])/A[first][1],u=A[Math.min(first+3,last)]||A[first];
    const g=rotation==='auto'?Math.atan2(u[1],u[0])-(hand==='left'?-Math.PI*5/4:Math.PI/4):-Number(rotation)*Math.PI/180;
    const c=Math.cos(g),n=Math.sin(g);
    const p=all.filter(i=>i>=first&&i<=last).map(i=>{
      const x=P[i][0]+k*A[i][0],y=P[i][1]+k*A[i][1];return [x*c+y*n,y*c-x*n];
    });
    if(p.length>=2){out.push(p);ids.push(shot)}
  }
  if(new Set(ids).size>1){
    let x=0;
    for(const j of new Set(ids)){
      const group=out.filter((_,i)=>ids[i]===j),all=group.flat();
      const xs=all.map(p=>p[0]),ys=all.map(p=>p[1]);
      const a=Math.min(...xs),b=Math.max(...xs),m=(Math.max(...ys)+Math.min(...ys))/2;
      for(const p of all){p[0]+=x-a;p[1]-=m}
      x+=b-a+25;
    }
  }else if(level&&out.length>2&&rotation==='auto'){
    const m=out.map(p=>p.reduce((v,q)=>[v[0]+q[0]/p.length,v[1]+q[1]/p.length],[0,0]));
    const X=m.reduce((s,q)=>s+q[0],0)/m.length,Y=m.reduce((s,q)=>s+q[1],0)/m.length;
    const g=Math.atan(m.reduce((s,q)=>s+(q[0]-X)*(q[1]-Y),0)/Math.max(1e-9,m.reduce((s,q)=>s+(q[0]-X)**2,0)));
    const c=Math.cos(g),n=Math.sin(g);
    return out.map(p=>p.map(([x,y])=>[x*c+y*n,y*c-x*n]));
  }
  return out;
}
