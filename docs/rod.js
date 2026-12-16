/* PenLab, barrel-only registration. Adapted from research/barrel/track.py at a26e091.
   Frames must already be restricted to the permitted region. No endpoint detector.
   Work on two consecutive frames and keep only the pose and a few quality statistics. */
(function(root){
'use strict';
const hypot=Math.hypot,clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const median=a=>a.length?a.slice().sort((x,y)=>x-y)[a.length>>1]:0;
function pack(rgba,out){
  const size=rgba.length>>2;
  for(let k=0,j=0;k<size;k++,j+=4){
    const r=rgba[j],g=rgba[j+1],b=rgba[j+2];
    out[k]=(77*r+150*g+29*b)>>8;
    out[k+size]=+(r>60 && r>b && r>=g && (r-Math.min(g,b))>.294*r && g-b<.735*(r-b));
  }
  return out;
}
// Vote for parallel long edges in a bounded set of orientations. Require genuine
// overlap, then estimate their common midpoint and direction on the visible barrel.
function detect(g,w,h){
  const edge=[],m=Math.hypot(w,h),R=Math.ceil(m)+2,N=2*R+1;
  for(let y=2;y<h-2;y+=2)for(let x=2;x<w-2;x+=2){
    const k=y*w+x,dx=g[k+1]-g[k-1],dy=g[k+w]-g[k-w],l=hypot(dx,dy);
    if(l>22&&Math.abs(dx)>l*.34)edge.push([x,y,Math.atan2(dy*Math.sign(dx),Math.abs(dx)),Math.min(1,l/64)]);
  }
  let best=0,pose=null;
  const bins=new Float32Array(N),win=new Float32Array(N);
  for(let i=-64;i<=64;i++){
    const a=i*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
    bins.fill(0);
    for(const [x,y,b,q] of edge)if(Math.abs(a-b)<.28)bins[R+Math.round(x*c+y*s)]+=q;
    for(let k=2;k<N-2;k++)win[k]=bins[k]+.75*(bins[k-1]+bins[k+1])+.25*(bins[k+2]+bins[k-2]);
    const peaks=[];
    for(let k=3;k<N-3;k++)if(win[k]>=Math.max(8,w*.021)&&win[k]>=win[k-1]&&win[k]>win[k+1])peaks.push(k);
    peaks.sort((x,y)=>win[y]-win[x]);peaks.length=Math.min(peaks.length,12);
    for(let j=0;j<peaks.length;j++)for(let k=0;k<j;k++){
      const d=peaks[j]-R,e=peaks[k]-R,sep=Math.abs(d-e);
      if(sep<Math.max(7,w*.032)||sep>w*.119)continue;
      const ranges=[[],[]];
      for(const [x,y,b] of edge)if(Math.abs(a-b)<.28){
        const r=x*c+y*s;
        if(Math.abs(r-d)<2.4)ranges[0].push(x*s-y*c);
        if(Math.abs(r-e)<2.4)ranges[1].push(x*s-y*c);
      }
      if(ranges.some(xs=>xs.length<7))continue;
      const cut=ranges.map(xs=>{xs.sort((a,b)=>a-b);return [xs[Math.floor(xs.length*.05)],xs[Math.floor(xs.length*.95)]]});
      const low=Math.max(cut[0][0],cut[1][0]),high=Math.min(cut[0][1],cut[1][1]),len=high-low;
      if(len<Math.max(w*.1,sep*2.4))continue;
      const along=(low+high)/2,across=(d+e)/2,x=across*c+along*s,y=across*s-along*c;
      if(x<0||x>=w||y<0||y>=h)continue;
      let inside=0,outline=0,valid=0;
      for(let t=low;t<=high;t+=4){
        const at=o=>g[clamp(Math.round(o*s-t*c),0,h-1)*w+clamp(Math.round(o*c+t*s),0,w-1)];
        const z=at(across);
        inside+=z;outline+=Math.min(100,Math.abs(z-(at(Math.max(d,e)+4)+at(Math.min(d,e)-4))*.5));valid++;
      }
      const score=(Math.min(win[peaks[j]],win[peaks[k]])*1.5+.25*(win[peaks[j]]+win[peaks[k]])+.10*len)
        *(.84+.22*inside/valid/255+.18*outline/valid/100);
      if(score>best){best=score;pose={x,y,ux:s,uy:-c,sep,score,length:len}}
    }
  }
  return pose;
}
function level(g,w,h){
  const nw=w>>1,nh=h>>1,a=new Uint8Array(nw*nh);
  for(let j=0;j<nh;j++)for(let i=0;i<nw;i++){
    const k=j*2*w+2*i;a[j*nw+i]=(g[k]+g[k+1]+g[k+w]+g[k+w+1]+2)>>2;
  }
  return {g:a,w:nw,h:nh};
}
function pyramid(g,w,h){
  const a=level(g,w,h);return [{g,w,h},a,level(a.g,a.w,a.h)];
}
function read(g,w,x,y){
  const i=x|0,j=y|0,k=j*w+i,a=x-i,b=y-j;
  return (g[k]*(1-a)+g[k+1]*a)*(1-b)+(g[k+w]*(1-a)+g[k+w+1]*a)*b;
}
// Select trackable corners confined to an axial strip. Prefer non-skin texture.
function features(A,X,sep,skin){
  const {w,h,g}=A,[ox,oy,ax,ay]=X,L=hypot(ax,ay),u=ax/L,v=ay/L,pts=[];
  const step=w>=450?2:1;
  for(let y=7;y<h-7;y+=step){
    const cx=ox+(y-oy)*u/v,dx=Math.min(w,sep*.6/Math.abs(v));
    for(let x=Math.max(7,Math.ceil(cx-dx));x<Math.min(w-7,cx+dx);x+=step){
      const k=y*w+x;if(skin&&(skin[k]||skin[k-2]||skin[k+2]||skin[k+2*w]||skin[k-2*w]))continue;
      let a=0,b=0,d=0;
      for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){
        const t=k+j*w+i,ix=g[t+1]-g[t-1],iy=g[t+w]-g[t-w];a+=ix*ix;b+=ix*iy;d+=iy*iy;
      }
      const score=a+d-hypot(a-d,2*b);if(score>350)pts.push([x,y,score]);
    }
  }
  pts.sort((a,b)=>b[2]-a[2]);const selected=[];
  for(const p of pts){
    if(selected.length>=112||p[2]<pts[0][2]*.004)break;
    if(!selected.some(z=>(z[0]-p[0])**2+(z[1]-p[1])**2<16))selected.push(p);
  }
  return selected;
}
const tmp=new Float32Array(3*225);
function flow(A,B,x,y,tx,ty){
  let dx=tx-x,dy=ty-y,ok=false;
  for(let l=A.length-1;l>=0;l--){
    const {g,w,h}=A[l],b=B[l].g,z=1<<l,ox=(x+.5)/z-.5,oy=(y+.5)/z-.5,r=5;
    if(ox<r+1||ox>=w-r-2||oy<r+1||oy>=h-r-2)continue;
    let a=0,c=0,d=0,n=0;
    for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++){
      const X=ox+i,Y=oy+j,gx=.5*(read(g,w,X+1,Y)-read(g,w,X-1,Y)),gy=.5*(read(g,w,X,Y+1)-read(g,w,X,Y-1));
      a+=gx*gx;c+=gx*gy;d+=gy*gy;tmp[n++]=read(g,w,X,Y);tmp[n++]=gx;tmp[n++]=gy;
    }
    const det=a*d-c*c;if(det<.8*(a+d)||det<.1)continue;
    let u=ox+dx/z,v=oy+dy/z;
    for(let iter=0;iter<10;iter++){
      if(u<r||u>=w-r-1||v<r||v>=h-r-1)return null;
      let e=0,f=0,k=0;
      for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++){
        const q=tmp[k++]-read(b,w,u+i,v+j);e+=q*tmp[k++];f+=q*tmp[k++];
      }
      const du=(d*e-c*f)/det,dv=(a*f-c*e)/det;
      u+=du;v+=dv;if(du*du+dv*dv<.0004)break;
    }
    dx=(u-ox)*z;dy=(v-oy)*z;ok=true;
  }
  return ok?[x+dx,y+dy]:null;
}
function fit(A,B,X,V,sep,skin){
  const p=features(A[0],X,sep,skin),samples=[];
  const [ox,oy,ax,ay,bx,by]=X,det=ax*by-ay*bx;
  if(Math.abs(det)<1)return null;
  for(const [x,y] of p){
    const a=((x-ox)*by-(y-oy)*bx)/det,b=((y-oy)*ax-(x-ox)*ay)/det;
    const q=flow(A,B,x,y,x+V[0]+a*V[2]+b*V[4],y+V[1]+a*V[3]+b*V[5]);
    if(!q)continue;
    const back=flow(B,A,...q,x,y);
    if(!back||hypot(back[0]-x,back[1]-y)>.55)continue;
    samples.push([a,b,...q,1]);
  }
  const n=samples.length;if(n<6)return null;
  let Y=X.map((a,i)=>a+V[i]);
  // Fit the centre, axis and perpendicular vector together. The perpendicular
  // has a stronger length prior because all points lie in a narrow strip.
  for(let step=0;step<9;step++){
    const l=hypot(Y[2],Y[3]);if(l<1)return null;
    const w=Math.sign(det)*hypot(bx,by)/l;
    let m=0,j=0,k=0,a=.02*n,b=0,d=.5*n;
    const rhs=[0,0,a*(.9*Y[2]+.1*ax),a*(.9*Y[3]+.1*ay),-d*w*Y[3],d*w*Y[2]];
    for(const [u,v,x,y,r] of samples){
      m+=r;j+=r*u;k+=r*v;a+=r*u*u;b+=r*u*v;d+=r*v*v;
      rhs[0]+=r*x;rhs[1]+=r*y;rhs[2]+=r*x*u;rhs[3]+=r*y*u;rhs[4]+=r*x*v;rhs[5]+=r*y*v;
    }
    const e=a*d-b*b,f=b*k-j*d,g=j*b-k*a,h=m*d-k*k,i=j*k-m*b,t=m*a-j*j,D=m*e+j*f+k*g;
    if(Math.abs(D)<1e-8)return null;
    for(let l=0;l<2;l++){
      const x=rhs[l],y=rhs[l+2],z=rhs[l+4];
      Y[l]=(e*x+f*y+g*z)/D;Y[l+2]=(f*x+h*y+i*z)/D;Y[l+4]=(g*x+i*y+t*z)/D;
    }
    const err=samples.map(([u,v,x,y])=>hypot(x-Y[0]-u*Y[2]-v*Y[4],y-Y[1]-u*Y[3]-v*Y[5]));
    const scale=Math.max(.16,1.48*median(err));
    for(let i=0;i<n;i++)samples[i][4]=1/(1+(err[i]/(2*scale))**2)**2;
  }
  return {Y,used:samples.filter(x=>x[4]>.3).length};
}
class RodTracker{
  constructor(w,h,anchors=[]){this.w=w;this.h=h;this.pts=[];this.history=[];this.anchors=anchors;this.lost=0;this.unit=w/10.8}
  feed(data,t){
    const {w,h,unit}=this,g=data.subarray(0,w*h),S=data.length>=2*w*h?data.subarray(w*h):null;
    let diff=0,n=0;
    if(this.prev)for(let y=4;y<h;y+=8)for(let x=4;x<w;x+=8){const k=y*w+x;diff+=Math.abs(g[k]-this.prev[0].g[k]);n++}
    diff/=n||1;
    const cut=this.history.length>=3&&diff>Math.max(13,6*median(this.history));
    if(cut){this.X=null;this.history=[];this.lost=0}
    else if(n){this.history.push(diff);if(this.history.length>30)this.history.shift()}
    const next=pyramid(g.slice(),w,h);
    let used=0,reset=false;
    if(!this.X||this.lost>=4){
      const [a,b]=this.anchors;
      let p=null;
      if(a&&b&&!this.pts.length){
        const d=hypot(a.x-b.x,a.y-b.y);
        if(d>=8)p={x:a.x,y:a.y,ux:(b.x-a.x)/d,uy:(b.y-a.y)/d,sep:Math.min(w*.1,d*.22)};
      }else if(this.pts.length%3===0||cut||this.lost>=4)p=detect(g,w,h);
      this.X=null;
      if(p&&Math.abs(p.uy)>.15){
        this.X=[p.x,p.y,p.ux*unit,p.uy*unit,-p.uy*unit,p.ux*unit];this.sep=p.sep;
        this.V=[0,0,0,0,0,0];this.lost=0;reset=true;
      }
    }else{
      const z=fit(this.prev,next,this.X,this.V,this.sep,this.skin);
      if(z&&z.used>=5&&hypot(z.Y[2],z.Y[3])>unit*.55&&hypot(z.Y[2],z.Y[3])<unit*1.65){
        this.V=z.Y.map((a,i)=>(a-this.X[i])*.5);this.X=z.Y;used=z.used;this.lost=0;
      }else{this.lost++;this.X=this.X.map((a,i)=>a+this.V[i]);this.V=this.V.map(a=>a*.5)}
    }
    this.prev=next;this.skin=S?.slice();
    const [x,y,u,v]=this.X||[0,0,0,0];
    const row={t,x,y,ax:u,ay:v,q:!this.X?0:reset?1:Math.min(1,used/10),used,kind:'barrel',cut:!!this.pts.length&&(cut||reset),valid:!!this.X&&this.lost<3};
    this.pts.push(row);return row;
  }
}
root.PenRod={RodTracker,detect,pack,median};
})(globalThis);
