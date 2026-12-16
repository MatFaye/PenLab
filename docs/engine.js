/* PenLab. Pure numerical code shared between the worker, fallback and Node tests. */
(function(root) {
'use strict';
const clip=(v,a,b)=>Math.min(b,Math.max(a,v)), norm=Math.hypot;
const letters='abcdefghijklmnopqrstuvwxyz';
const percentile=(a,p)=>a.slice().sort((x,y)=>x-y)[Math.floor(p*(a.length-1))];
function mono(rgba,gray) {
  for(let i=0,j=0;i<gray.length;i++,j+=4)
    gray[i]=(77*rgba[j]+150*rgba[j+1]+29*rgba[j+2])>>8;
  return gray;
}
// Find a high-contrast endpoint of a slender dark object with clear paper below it.
function locate(im,w,h) {
  let best={x:w>>1,y:h>>1,quality:-Infinity};
  const g=(x,y)=>im[y*w+x], m=Math.max(10,Math.floor(Math.min(w,h)*.025));
  const rays=Array.from({length:13},(_,i)=>{
    const a=(i-6)*.2;
    return [3,7,11,15,22,30].map(l=>Math.round(l*Math.sin(a))-w*Math.round(l*Math.cos(a)));
  });
  for(let y=Math.max(32,m,Math.floor(.08*h));y<h-m;y++) for(let x=Math.max(31,m);x<w-Math.max(31,m);x++){
    let k=y*w+x, v=im[k];
    if(v>140)continue;
    const clear=(g(x-7,y+6)+g(x+7,y+6)+2*g(x,y+6)+g(x-4,y+3)+g(x+4,y+3))/6;
    if(clear-v<30)continue;
    const above=Math.min(im[k-w],im[k-w-1],im[k-w+1]);
    if(above>v+80)continue;
    let support=0;
    for(const ray of rays){
      let s=0;
      for(let n=0;n<ray.length;n++)s+=Math.max(0,Math.min(170,clear-im[k+ray[n]]));
      if(s>support)support=s;
    }
    const side=(g(x-7,y)+g(x+7,y))*.5;
    const value=clear-v+.37*(side-v)+.12*support+130*y/h+.85*(Math.max(g(x-8,y),g(x+8,y))-v)-32*norm(x/w-.5,y/h-.55);
    if(value>best.quality)best={x,y,quality:value};
  }
  return best;
}
// Fixed-size intensity stencil. Match against the original and a slow adaptive template.
class Point {
  constructor(frame,w,h,pos) {
    this.w=w;this.h=h;this.x=pos.x;this.y=pos.y;this.dx=0;this.dy=0;
    const step=Math.min(w,h)>=250?2:1;
    const r=Math.min(6*step,Math.floor((Math.min(w,h)-3)/2));this.r=r;
    const offsets=[];
    for(let y=-r;y<=r;y+=step)for(let x=-r;x<=r;x+=step)offsets.push(y*w+x);
    this.o=Int32Array.from(offsets); this.n=offsets.length;
    this.initial=new Float32Array(this.n);this.mix=new Float32Array(this.n);
    this.x=clip(Math.round(this.x),r,w-r-1);this.y=clip(Math.round(this.y),r,h-r-1);
    this.contrast=this.patch(frame,this.x,this.y,this.initial);
    this.mix.set(this.initial);this.buf=new Float32Array(this.n);
  }
  patch(frame,x,y,out) {
    let z=0,u=0,k=y*this.w+x;
    for(let i=0;i<this.n;i++){const v=frame[k+this.o[i]];out[i]=v;z+=v;u+=v*v}
    let sd=Math.sqrt(Math.max(1,u/this.n-(z/this.n)**2));
    for(let i=0;i<this.n;i++)out[i]=(out[i]-z/this.n)/sd;
    return sd;
  }
  corr(frame,x,y) {
    if(x<this.r||x>=this.w-this.r||y<this.r||y>=this.h-this.r)return -1;
    const k=y*this.w+x,o=this.o,a=this.mix;let s=0,b=0,p=0;
    for(let i=0;i<o.length;i++){let z=frame[k+o[i]];s+=z;b+=z*z;p+=z*a[i]}
    return p/Math.sqrt(Math.max(4*this.n*this.n,b*this.n-s*s));
  }
  step(frame,dt) {
    const ahead=clip(dt*30,.5,4),cx=Math.round(this.x+this.dx*ahead),cy=Math.round(this.y+this.dy*ahead);
    let x=Math.round(this.x),y=Math.round(this.y),best=-Infinity,c=0,wide=false;
    const check=(a,b)=>{
      const match=this.corr(frame,a,b);
      const val=match-(wide ? .00005 : .00016)*((a-cx)**2+(b-cy)**2)/ahead;
      if(val>best){best=val;c=match;x=a;y=b}
    };
    check(x,y);
    const rad=Math.round(clip(14*ahead,12,38));
    for(let j=-rad;j<=rad;j+=2)for(let i=-rad;i<=rad;i+=2)check(cx+i,cy+j);
    // Broaden the search on weak paired matches or strong accelerations.
    if(this.paired&&(c<.86||norm(x-cx,y-cy)>10)){
      wide=true;
      for(let j=-26;j<=26;j+=2)for(let i=-26;i<=26;i+=2)check(cx+i,cy+j);
    }
    if(c<.68)for(let j=-36;j<=36;j+=3)for(let i=-36;i<=36;i+=3)check(cx+i,cy+j);
    const a=x,b=y;
    for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++)check(a+i,b+j);
    if(c<.4){this.dx=0;this.dy=0;return {x:this.x,y:this.y,q:0}}
    const sub=(left,right)=>clip(.5*(right-left)/Math.max(.001,2*c-left-right),-.5,.5);
    const fx=x+sub(this.corr(frame,x-1,y),this.corr(frame,x+1,y));
    const fy=y+sub(this.corr(frame,x,y-1),this.corr(frame,x,y+1));
    this.dx=.35*this.dx+.65*(fx-this.x)/ahead;this.dy=.35*this.dy+.65*(fy-this.y)/ahead;
    this.x=fx;this.y=fy;
    if(c>.72){
      this.patch(frame,x,y,this.buf);
      for(let i=0;i<this.n;i++)this.mix[i]=.93*this.mix[i]+.06*this.buf[i]+.01*this.initial[i];
    }
    return {x:fx,y:fy,q:clip(c,0,1)};
  }
}
// A compact dark tip over a brighter plane is a different target from a mark on the barrel.
// Connected components run on a 2x lattice, only at acquisition or after a shot change.
function findTarget(frame,w,h,allowPair=false) {
  const W=Math.floor(w/2),H=Math.floor(h/2),n=W*H;
  const ok=new Uint8Array(n),queue=new Int32Array(n);
  let brightest=0;
  for(let j=1;j<H-1;j++)for(let i=1;i<W-1;i++){
    const a=j*2*w+2*i;
    if(frame[a]>150)brightest++;
    if(frame[a]<=53&&frame[a+w]+frame[a-w]+frame[a-1]+frame[a+1]<238)ok[j*W+i]=1;
  }
  const bars=[];
  let cone=null,detail=null;
  for(let start=W+1;start<n-W;start++)if(ok[start]){
    let size=1,head=0,minx=W,miny=H,maxx=0,maxy=0,bottom=0,count=0;
    queue[0]=start;ok[start]=0;
    while(head<size){
      const k=queue[head++],x=k%W,y=(k/W)|0;
      minx=Math.min(minx,x);miny=Math.min(miny,y);maxx=Math.max(maxx,x);
      if(y>maxy){maxy=y;bottom=x;count=1}else if(y===maxy){bottom+=x;count++}
      for(let i=0;i<4;i++){
        const j=k+(i===0?-1:i===1?1:i===2?W:-W);
        if(ok[j]){ok[j]=0;queue[size++]=j}
      }
    }
    const width=(maxx-minx+1)*2,height=(maxy-miny+1)*2;
    if(allowPair&&size>=11&&minx>3&&maxx<W-4&&miny>3&&maxy<H-4&&
       Math.max(maxx-minx,maxy-miny)<.10*Math.min(w,h)&&bars.length<64){
      // Estimate the axis of each band from the second central moments of its dark pixels.
      let x=0,y=0,xx=0,xy=0,yy=0;
      for(let j=0;j<size;j++){
        const a=2*(queue[j]%W),b=2*Math.floor(queue[j]/W);
        x+=a;y+=b;xx+=a*a;xy+=a*b;yy+=b*b;
      }
      x/=size;y/=size;xx=xx/size-x*x;xy=xy/size-x*y;yy=yy/size-y*y;
      const diff=norm(xx-yy,2*xy),major=(xx+yy+diff)*.5,minor=(xx+yy-diff)*.5;
      if(major>=9&&major>2.3*Math.max(minor,1)){
        const a=.5*Math.atan2(2*xy,xx-yy);
        bars.push({x,y,size,len:Math.sqrt(12*major),u:Math.cos(a),v:Math.sin(a)});
      }
    }
    if(size<16||minx<3||maxx>=W-4||miny<3||maxy>H-5||width<7||height<8||width>w*.39||height>h*.34)continue;
    const x=Math.round(2*bottom/count),y=maxy*2;
    let sum=0,num=0;
    for(let j=y+5;j<Math.min(h,y+42);j+=4)for(let i=Math.max(0,x-25);i<Math.min(w,x+26);i+=4){sum+=frame[w*j+i];num++}
    const below=sum/num,fill=4*size/(width*height);
    if(below>112&&fill>.13&&height>=12&&width<3.8*height&&size>24&&y>.2*h){
      const score=below+130*y/h-55*count/width-0.6*Math.max(0,width+height-120);
      if(!cone||score>cone.score)cone={x,y,score,kind:'tip'};
    }
    // In a dim close-up, prefer a small interior landmark near the visual centre.
    const cx=minx+maxx,cy=miny+maxy;
    if(size>40&&cy>.17*h&&cy<.84*h&&width<.26*w&&height<.25*h){
      const score=-Math.hypot(cx/w-.5,cy/h-.5)+.03*Math.min(size/150,1);
      if(!detail||score>detail.score)detail={x:cx,y:cy,score,kind:'mark'};
    }
  }
  // A pair must resemble two transverse dark bands on one continuous shaft.
  // Check the image BETWEEN the detections to reject unrelated background strokes.
  let pair=null,merit=0;
  for(const a of bars)for(const b of bars){
    const dx=b.x-a.x,dy=b.y-a.y,d=norm(dx,dy),len=(a.len+b.len)/2;
    if(dy>-.45*d||d<Math.max(18,1.5*len)||d>9*len||Math.min(a.size,b.size)<.52*Math.max(a.size,b.size)||
       Math.abs(a.len-b.len)>.27*len)continue;
    const u=dx/d,v=dy/d;
    if(Math.max(Math.abs(u*a.u+v*a.v),Math.abs(u*b.u+v*b.v))>.26)continue;
    // Leave a plausible visible endpoint below the pair alone.
    if(cone&&cone.y>a.y+.5*len&&Math.abs((cone.x-a.x)*v-(cone.y-a.y)*u)<1.2*len)continue;
    let ok=0,sum=0;
    for(let k=1;k<=8;k++){
      const x=a.x+dx*k/9,y=a.y+dy*k/9;
      const get=q=>frame[Math.round(y+q*u*len)*w+Math.round(x-q*v*len)];
      const inside=(get(0)+get(.23)+get(-.23))/3,outside=Math.min(get(.84),get(-.84));
      if(outside-inside>22){ok++;sum+=outside-inside}
    }
    if(ok>=6&&sum>merit){
      merit=sum;
      pair={x:Math.round(a.x),y:Math.round(a.y),kind:'bands',
        partner:{x:Math.round(b.x),y:Math.round(b.y)}};
    }
  }
  if(pair)return pair;
  if(brightest/n<.17&&detail)return detail;
  if(cone)return cone;
  return {...locate(frame,w,h),kind:'mark'};
}
function fingerprint(gray,w,h) {
  const u=new Uint8Array(300);
  for(let i=0;i<300;i++)u[i]=gray[Math.floor((Math.floor(i/20)+.5)*h/15)*w+Math.floor((i%20+.5)*w/20)];
  return u;
}
// Register a narrow strip around the two selected landmarks to the first frame.
// A shared 2D similarity transform keeps the two ends from drifting independently.
function solveFour(A) {
  for(let i=0;i<4;i++){
    let best=i;
    for(let k=i+1;k<4;k++)if(Math.abs(A[5*k+i])>Math.abs(A[5*best+i]))best=k;
    if(Math.abs(A[5*best+i])<1e-7)return false;
    if(best!==i)for(let k=i;k<5;k++){
      const v=A[i*5+k];A[i*5+k]=A[best*5+k];A[best*5+k]=v;
    }
    const piv=A[i*5+i];for(let k=i;k<5;k++)A[i*5+k]/=piv;
    for(let j=0;j<4;j++)if(j!==i){
      const factor=A[j*5+i];
      for(let k=i;k<5;k++)A[j*5+k]-=factor*A[i*5+k];
    }
  }
  return true;
}
class Shaft {
  constructor(g,w,h,a,b){
    this.w=w;this.h=h;this.a=a;this.b=b;
    this.dx=b.x-a.x;this.dy=b.y-a.y;
    const len=norm(this.dx,this.dy),r=clip(len*.24,12,28);
    this.pose=[a.x,a.y,1,0];this.m=new Float64Array(20);this.col=new Float64Array(5);
    const u=[],v=[],ref=[];
    const step=Math.max(2,Math.round(Math.sqrt((len+2*r)*r*2/1300)));
    for(let y=-r;y<len+r;y+=step)for(let x=-r;x<=r;x+=step){
      const dx=Math.round((y*this.dx-x*this.dy)/len),dy=Math.round((y*this.dy+x*this.dx)/len);
      if(a.x+dx<2||a.x+dx>=w-2||a.y+dy<2||a.y+dy>=h-2)continue;
      u.push(dx);v.push(dy);ref.push(g[(a.y+dy)*w+a.x+dx]);
    }
    this.n=u.length;this.u=Float32Array.from(u);this.v=Float32Array.from(v);
    const mean=ref.reduce((z,x)=>z+x,0)/u.length;
    this.sd=Math.sqrt(ref.reduce((z,x)=>z+(x-mean)**2,0)/u.length);
    this.ref=Float32Array.from(ref,z=>(z-mean)/Math.max(1,this.sd));
    this.obs=new Float32Array(this.n);this.iX=new Float32Array(this.n);this.iY=new Float32Array(this.n);
  }
  fit(g,pair){
    const {w,h,n,u,v,obs,ref,m,col,iX,iY}=this;
    if(n<70||this.sd<5)return pair;
    let [x,y,c,s]=this.pose,conf=0,ratio=0;
    const du=pair[0].x-x,dv=pair[0].y-y;
    if(norm(du,dv)<42&&pair[0].q>.75){
      const f=norm(du,dv)>12 ? .92 : .68;
      x+=du*f;y+=dv*f;
    }
    for(let iter=0;iter<10;iter++){
      let count=0,mean=0,sq=0,cross=0;
      for(let k=0;k<n;k++){
        const px=x+c*u[k]-s*v[k],py=y+s*u[k]+c*v[k];
        if(px<2||py<2||px>=w-2||py>=h-2){obs[k]=-1;continue}
        const xi=px|0,yi=py|0,t=yi*w+xi,fx=px-xi,fy=py-yi;
        const l=g[t],r=g[t+1],b=g[t+w],br=g[t+w+1];
        const value=(l+(r-l)*fx)*(1-fy)+(b+(br-b)*fx)*fy;
        obs[k]=value;
        iX[k]=((r-g[t-1])*(1-fx)+(g[t+2]-l)*fx)*(1-fy)*.5+((br-g[t+w-1])*(1-fx)+(g[t+w+2]-b)*fx)*fy*.5;
        iY[k]=((b-g[t-w])*(1-fy)+(g[t+2*w]-l)*fy)*(1-fx)*.5+((br-g[t-w+1])*(1-fy)+(g[t+2*w+1]-r)*fy)*fx*.5;
        mean+=value;sq+=value*value;cross+=value*ref[k];count++;
      }
      if(count<n*.65)return pair;
      mean/=count;const scale=Math.sqrt(Math.max(1,sq/count-mean*mean));
      const denom=.5*scale+2;
      conf=cross/(count*scale);ratio=count/n;m.fill(0);
      for(let k=0;k<n;k++){
        if(obs[k]<0)continue;
        const err=obs[k]-mean-scale*ref[k],wt=1/(1+(err/denom)**2);
        col[0]=iX[k];col[1]=iY[k];col[2]=iX[k]*u[k]+iY[k]*v[k];col[3]=iY[k]*u[k]-iX[k]*v[k];col[4]=err;
        for(let i=0;i<4;i++)for(let j=i;j<5;j++)m[i*5+j]+=wt*col[i]*col[j];
      }
      for(let i=0;i<4;i++){m[i*5+i]+=1e-4;for(let j=0;j<i;j++)m[5*i+j]=m[5*j+i]}
      if(!solveFour(m))return pair;
      x-=clip(m[4],-4,4);y-=clip(m[9],-4,4);
      c=clip(c-clip(m[14],-.045,.045),.64,1.32);s=clip(s-clip(m[19],-.045,.045),-.60,.60);
      if(norm(m[4],m[9])+60*norm(m[14],m[19])<.008)break;
    }
    const bx=x+c*this.dx-s*this.dy,by=y+s*this.dx+c*this.dy;
    if(conf<.52||x<0||x>=w||y<0||y>=h||bx<0||bx>=w||by<0||by>=h){
      if(pair[0].q>.82){this.pose[0]=pair[0].x;this.pose[1]=pair[0].y}
      return pair;
    }
    this.pose=[x,y,c,s];
    const q=clip(conf*ratio,0,1);
    return [{x,y,q},{x:bx,y:by,q}];
  }
}
class Track {
  constructor(w,h,anchors=[]) {this.w=w;this.h=h;this.anchors=anchors;this.pts=[];this.last=0}
  feed(gray,t) {
    let pt;
    const key=fingerprint(gray,this.w,this.h);
    let diff=0,light=0;
    for(let i=0;i<key.length;i++){light+=key[i];if(this.prev)diff+=Math.abs(key[i]-this.prev[i])}
    this.prev=key;
    const cut=!!this.pts.length&&diff/key.length>18;
    if(!this.pts.length||(!this.anchors.length&&(cut||this.lost>=4)&&light/key.length>12)){
      if(!this.pts.length&&!this.anchors.length){
        const found=findTarget(gray,this.w,this.h,true);
        if(found.partner)this.anchors=[found,found.partner];
        else this.first=found;
      }
      const init=this.anchors.length?this.anchors:[!this.pts.length?this.first:findTarget(gray,this.w,this.h)];
      this.lost=0;this.kind=init[0].kind||'manual';
      this.trackers=init.map(p=>new Point(gray,this.w,this.h,p));
      if(this.trackers.length===2)for(const t of this.trackers)t.paired=true;
      pt=this.trackers.map(z=>({x:z.x,y:z.y,q:z.contrast>5?1:0}));
    }else pt=this.trackers.map(z=>z.step(gray,t-this.last));
    if(pt.length===2){
      if(!this.pts.length)this.shaft=new Shaft(gray,this.w,this.h,pt[0],pt[1]);
      else if(!cut){
        pt=this.shaft.fit(gray,pt);
        for(let j=0;j<2;j++){
          const tracker=this.trackers[j];
          if(norm(tracker.x-pt[j].x,tracker.y-pt[j].y)>4)tracker.dx=tracker.dy=0;
          tracker.x=pt[j].x;tracker.y=pt[j].y;
        }
      }
    }
    // A fast reversal can attract the patch to an edge. Reacquire a plausible tip on weak matches.
    if(this.kind==='tip'&&!cut&&pt[0].q<.87&&light/key.length>12){
      const a=findTarget(gray,this.w,this.h);
      const d=Math.hypot(pt[0].x-a.x,pt[0].y-a.y);
      if(a.kind==='tip'&&d>7&&d<80){
        this.trackers[0]=new Point(gray,this.w,this.h,a);pt[0]={x:a.x,y:a.y,q:.8};
      }
    }
    this.lost=pt[0].q<.57?(this.lost||0)+1:0;
    if(light/key.length<12)pt[0].q=0;
    this.last=t;let row={t,...pt[0],second:pt[1],cut,kind:this.kind};
    this.pts.push(row);return row;
  }
}
function geometry(rows,extra=0){
  return rows.map(p=>{
    const b=p.second;if(!b||!extra)return {x:p.x,y:p.y,q:p.q,t:p.t};
    return {t:p.t,x:p.x+extra*(p.x-b.x),y:p.y+extra*(p.y-b.y),q:Math.min(p.q,b.q)};
  });
}
function feature(points) {
  const n=points.length,d=new Float64Array(n);
  for(let i=1;i<n;i++)d[i]=d[i-1]+norm(points[i].x-points[i-1].x,points[i].y-points[i-1].y);
  const z=new Float64Array(62);let j=1,mx=0,my=0,x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
  for(let i=0;i<16;i++){
    const l=d[n-1]*i/15;
    while(j<n-1&&d[j]<l)j++;
    const a=points[j-1],b=points[j],f=(l-d[j-1])/Math.max(1e-9,d[j]-d[j-1]);
    const x=a.x+f*(b.x-a.x),y=a.y+f*(b.y-a.y);
    z[2*i]=x;z[2*i+1]=y;mx+=x;my+=y;
    x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1);
  }
  const r=Math.max(.001,norm(x1-x0,y1-y0));
  for(let i=0;i<32;i++)z[i]=(z[i]-(i%2?my:mx)/16)/r;
  for(let i=0;i<30;i++)z[32+i]=.9*(z[i+2]-z[i]);
  return z;
}
class Model{
  constructor(binary,lexicon,frequency=null) {
    const f=new Float32Array(binary);let k=0;
    this.cuts=[0];
    for(let i=0;i<26;i++)this.cuts.push(this.cuts[i]+f[k++]);
    const n=this.n=this.cuts[26];
    if(n<26||f.length!==27+87*n+325)throw Error('字母模型文件不完整，请刷新页面。');
    this.gamma=f[k++];this.vec=f.subarray(k,k+=n*62);
    const coeff=f.subarray(k,k+=n*25);this.bias=f.subarray(k);
    this.kernel=new Float64Array(n);
    // Store only nonzero coefficients, with each pair contiguous.
    const idx=[],val=[],offsets=[0];
    for(let i=0;i<26;i++)for(let j=i+1;j<26;j++){
      for(const [c,r] of [[i,j-1],[j,i]])for(let l=this.cuts[c];l<this.cuts[c+1];l++){
        const v=coeff[r*n+l];if(v){idx.push(l);val.push(v)}
      }
      offsets.push(idx.length);
    }
    this.idx=Uint16Array.from(idx);this.val=Float32Array.from(val);this.off=Uint32Array.from(offsets);
    // An optional classifier can reuse the main lexicon without allocating any copy.
    if(lexicon==null)return;
    // Packed ASCII, no JS object per word.
    const bytes=typeof lexicon==='string'?new TextEncoder().encode(lexicon):lexicon;
    const lens=new Int32Array(13);
    for(let i=0,s=0;i<=bytes.length;i++)if(i===bytes.length||bytes[i]===10){
      const n=i-s;if(n>=2&&n<=12)lens[n]+=n;s=i+1;
    }
    this.base=new Int32Array(13);
    let size=0;
    for(let j=2;j<=12;j++){this.base[j]=size;size+=lens[j]/j}
    if(frequency&&frequency.length!==size)throw Error('词库文件不完整，请刷新页面。');
    this.frequency=frequency;
    this.words=Array.from(lens,n=>new Uint8Array(n));
    this.words[1]=Uint8Array.from(letters,s=>s.charCodeAt(0)-97);lens.fill(0);
    for(let i=0,s=0;i<=bytes.length;i++)if(i===bytes.length||bytes[i]===10){
      const n=i-s;
      if(n>=2&&n<=12)for(let j=s;j<i;j++)this.words[n][lens[n]++]=bytes[j]-97;
      s=i+1;
    }
    if(lens[5]<5)throw Error('词库文件不完整，请刷新页面。');
  }
  score(points) {
    const v=this.vec,f=feature(points),k=this.kernel;
    for(let i=0,p=0;i<this.n;i++){
      let s=0;for(let j=0;j<62;j++){const d=f[j]-v[p++];s+=d*d}
      k[i]=Math.exp(-s*this.gamma);
    }
    const vote=new Float64Array(26),m=new Float64Array(26);
    let q=0;
    for(let i=0;i<26;i++)for(let j=i+1;j<26;j++){
      let z=this.bias[q];
      for(let l=this.off[q];l<this.off[q+1];l++)z+=k[this.idx[l]]*this.val[l];
      vote[z>=0?i:j]++;m[i]+=z;m[j]-=z;q++;
    }
    return Array.from(vote,(e,i)=>e+m[i]/(3*(Math.abs(m[i])+1)));
  }
}
function audiospans(samples,rate,offset,points) {
  // Two band edges at 2.4 and 9 kHz. One energy observation per analysis time.
  const filters=[];
  for(const [hp,hz] of [[true,2400],[false,Math.min(9000,rate*.45)]])for(const q of [.541196,1.306563]){
    const a=2*Math.PI*hz/rate,c=Math.cos(a),d=Math.sin(a)/(2*q),b=(1+(hp?c:-c))/(2*(1+d));
    filters.push({b,p:(hp?-2:2)*b,c:2*c/(1+d),d:(d-1)/(1+d),x:0,y:0});
  }
  const out=[];let k=0;
  for(let i=0;i<points.length;i++){
    const end=Math.min(samples.length,Math.round(((points[i+1]?.t??(points[i].t+1/30))-offset)*rate));
    const start=Math.max(0,Math.round((points[i].t-offset)*rate));let s=0;
    for(;k<end;k++){
      let v=samples[k];
      for(let j=0;j<4;j++){const f=filters[j],u=f.b*v+f.x;f.x=f.p*v+f.c*u+f.y;f.y=f.b*v+f.d*u;v=u}
      if(k>=start)s+=v*v;
    }
    out.push(10*Math.log10(1e-12+s/Math.max(1,end-start)));
  }
  return out;
}
function groups(active,gap,min) {
  const seg=[];let a=-1,b=-1,cnt=0;
  for(let i=0;i<active.length;i++)if(active[i]){
    if(a<0||i-b>gap){if(cnt>=min)seg.push([a,b]);a=i;cnt=0}
    b=i;cnt++;
  }
  if(cnt>=min)seg.push([a,b]);return seg;
}
function soundCuts(db,edited=false) {
  if(!db?.length)return [];
  const low=percentile(db,.20),high=percentile(db,.88);
  if(high-low<6||high< -95)return [];
  const th=low+(high-low)*.55;
  const gate=db.map(x=>x>th);
  const initial=groups(gate,7,3);
  if(!edited||initial.length<3)return initial;
  // Edits can introduce long silences. Split at the largest ratio of adjacent gap scales.
  const gaps=initial.slice(1).map(([a],i)=>a-initial[i][1]).sort((a,b)=>a-b);
  let best=1.9,gap=15;
  for(let i=1;i<gaps.length;i++){
    if(gaps[i-1]>17||gaps[i]<23)continue;
    const ratio=gaps[i]/gaps[i-1];if(ratio>best){gap=gaps[i-1];best=ratio}
  }
  return groups(gate,gap,3);
}
function pauses(p) {
  const v=p.map((a,i)=>i?norm(a.x-p[i-1].x,a.y-p[i-1].y):0);
  const threshold=clip(percentile(v,.7)*.16,.58,1.35);
  // A brief pen lift can contain a nearly straight, steady translation bracketed by
  // quieter samples. Look for that transition before merging the nearby strokes.
  const minimum=clip(percentile(v,.74)*.27,1.05,2.5);
  const segments=groups(v.map(x=>x>minimum),1,2).map(([a,b])=>[a-1,b]);
  const moves=[];
  let dirX=0,dirY=0;
  for(let i=0;i<p.length;i++){
    dirX+=(i-(p.length-1)/2)*p[i].x;
    dirY+=(i-(p.length-1)/2)*p[i].y;
  }
  const axis=norm(dirX,dirY);
  // Look for repeated pen-up travel with nonuniform speed. A single shallow arc
  // bracketed by quiet samples can be a lift, but a loop or reversal cannot.
  const slow=clip(minimum*.68,.86,1.7);
  const bursts=groups(v.map(x=>x>slow),2,2).map(([a,b])=>[a-1,b]);
  if(bursts.length>=3&&bursts.length<=35){
    const gaps=[];
    for(let i=1;i<bursts.length-1;i++){
      const [a,b]=bursts[i],t=b-a;
      if(t<3||t>18)continue;
      const dx=p[b].x-p[a].x,dy=p[b].y-p[a].y,d=norm(dx,dy);
      if(d<9||dx*dirX+dy*dirY<.06*d*axis)continue;
      let length=0,maxOffset=0,backward=0;
      for(let k=a+1;k<=b;k++){
        length+=v[k];
        maxOffset=Math.max(maxOffset,Math.abs((p[k].x-p[a].x)*dy-(p[k].y-p[a].y)*dx)/d);
        backward+=Math.max(0,((p[k-1].x-p[k].x)*dx+(p[k-1].y-p[k].y)*dy)/d);
      }
      if(length>1.20*d+1||maxOffset>.25*d+1||backward>.03*d+.8)continue;
      gaps.push(i);
    }
    // Require an alternating sequence of writing and movement, away from single corners.
    if(gaps.length>=2&&gaps.length<=11&&gaps.length*2+1===bursts.length&&gaps.every((u,i)=>u===2*i+1)){
      const letters=bursts.filter((_,i)=>i%2===0);
      if(letters.every(([a,b])=>b-a>=4)&&percentile(letters.map(([a,b])=>b-a),.5)<=28){
        return letters.map(([a,b])=>[Math.max(0,a-1),Math.min(b+1,p.length-1)]);
      }
    }
  }

  for(let i=1;i<segments.length-1;i++){
    const [a,b]=segments[i],n=b-a;
    if(n<3||n>20)continue;
    // Check for low speed on both sides. A corner can slow for a single frame.
    const quiet=clip(minimum*.82,.85,1.65);
    if(v[a]>quiet||v[b+1]>quiet||v[a]+v[a-1]>2*quiet||v[b+1]+v[b+2]>2*quiet)continue;
    const dx=p[b].x-p[a].x,dy=p[b].y-p[a].y,d=norm(dx,dy);
    if(d<7||dx*dirX+dy*dirY<.08*d*axis)continue;
    let travel=0,scatter=0;
    for(let k=a+1;k<=b;k++){
      travel+=v[k];const f=(k-a)/n;
      scatter+=((p[k].x-p[a].x-f*dx)**2+(p[k].y-p[a].y-f*dy)**2);
    }
    // Account for subpixel localization noise. The test uses no fixed lift duration.
    if(travel>d*1.075+1||Math.sqrt(scatter/n)>.64+.065*d)continue;
    const left=segments[i-1],right=segments[i+1];
    if(n>16&&n>Math.max(left[1]-left[0],right[1]-right[0]))continue;
    moves.push(i);
  }
  if(moves.length>0&&moves.length<12){
    const cuts=[];let at=0;
    for(const i of [...moves,segments.length]){
      if(i<=at)break;
      let a=segments[at][0],b=segments[i-1][1];
      if(b-a<4)break;
      const lo=at?segments[at-1][1]+1:0,hi=i<segments.length?segments[i][0]-1:p.length-1;
      // Keep the measured endpoints on long strokes. A short stroke can lose its
      // endpoints to the speed threshold. Restore at most one sample on either side.
      cuts.push(b-a>24?[a,b]:[Math.max(a-1,lo),Math.min(b+1,hi)]);at=i+1;
    }
    if(cuts.length===moves.length+1)return cuts;
  }
  let cuts=groups(v.map(x=>x>threshold),4,3).map(([a,b])=>[Math.max(0,a-1),b]);
  return cuts.filter(([a,b],i)=>{
    const prev=cuts[i-1],next=cuts[i+1];if(!prev||!next)return true;
    const ratio=(b-a)/Math.min(prev[1]-prev[0],next[1]-next[0]);
    if(ratio>.54)return true;
    const travel=norm(p[b].x-p[a].x,p[b].y-p[a].y);
    let path=0;for(let j=a+1;j<=b;j++)path+=v[j];
    return travel<path*.90;
  });
}
function rotate(p,mode,flip,skip) {
  const r=p.map(({x,y})=>({x:flip?-x:x,y}));
  let a=0;
  if(mode==='auto'&&!skip){
    let x=0,y=0;
    r.forEach((z,i)=>{x+=(i-(r.length-1)/2)*z.x;y+=(i-(r.length-1)/2)*z.y});
    a=Math.atan2(y,x);
    if(norm(x,y)<r.length*r.length*.35)a=0;
  }else if(mode!=='auto')a=Number(mode||0)*Math.PI/180;
  return {angle:a*180/Math.PI,pts:r.map(v=>({x:v.x*Math.cos(a)+v.y*Math.sin(a),y:v.y*Math.cos(a)-v.x*Math.sin(a)}))};
}
function smooth(p) {
  return p.map((v,i)=>{
    let x=0,y=0,w=0;
    for(let k=-2;k<=2;k++){
      const u=p[i+k];if(!u)continue;
      const z=k===0?1:Math.abs(k)===1?.50:.0625;
      x+=z*u.x;y+=z*u.y;w+=z;
    }
    return {x:x/w,y:y/w};
  });
}
function quality(p) {
  const range=c=>Math.max(...p.map(v=>v[c]))-Math.min(...p.map(v=>v[c]));
  const width=range('x'),height=range('y'),ok=p.filter(v=>v.q>=.63).length/p.length;
  const reason=p.length<6?'选取的片段太短。':ok<.45?'跟踪点丢失过多。':norm(width,height)<5?'跟踪点几乎没有移动。':'';
  return {width,height,ok,reason};
}
// When no reliable pauses are present, try several lengths and two segmentation hypotheses.
function partition(p,a,b,n,weight) {
  const prev=[a];
  for(let j=1;j<n;j++){
    let best=Infinity,idx=0;
    const span=(b-a)/n,target=a+j*span;
    const start=Math.max(prev[j-1]+4,Math.floor(target-.55*span)),stop=Math.min(b-(n-j)*4,Math.ceil(target+.55*span));
    for(let k=start;k<=stop;k++){
      const h=p[k],r=(h.x-p[a].x)/(p[b].x-p[a].x||1),v=norm(h.x-p[k-1].x,h.y-p[k-1].y);
      const cost=Math.abs((k-target)/span)+weight*Math.min(1.5,n*Math.abs(r-j/n))+.08*Math.min(3,v);
      if(cost<best){idx=k;best=cost}
    }
    if(!idx)return null;prev.push(idx);
  }
  return prev.map((lo,i)=>[lo,prev[i+1]??b]);
}
function windowScores(model,p,a,b,fast) {
  const sum=new Float64Array(26);let count=0;
  for(const [l,h] of [[a,b],[Math.max(0,a-2),b],[a+1,Math.min(p.length-1,b+1)],[a,Math.max(a+3,b-1)]]){
    if(h-l<2)continue;
    const f=fast&&h-l<23?p.slice(l,h+1):smooth(p.slice(l,h+1));
    for(const s of [-.22,0,.22]){
      const score=model.score(s===0?f:f.map(({x,y})=>({x:x+y*s,y})));
      const max=Math.max(...score);let total=0;
      for(let i=0;i<26;i++)total+=score[i]=Math.exp((score[i]-max)*.5);
      for(let i=0;i<26;i++)sum[i]+=score[i]/total;
      count++;
    }
  }
  return Array.from(sum,v=>Math.log(Math.max(1e-9,v/count)));
}
function bestWords(model,scores,custom,prior){
  const n=scores.length,lex=model.words[n],best=[];
  const add=(word,score)=>{
    if(best.length===5&&score<=best[4].score)return;
    if(best.some(a=>a.word===word))return;
    best.push({word,score});best.sort((a,b)=>b.score-a.score);best.length=Math.min(5,best.length);
  };
  for(let i=0;i<lex.length;i+=n){
    let val=0;for(let j=0;j<n;j++)val+=scores[j][lex[i+j]];
    if(prior&&model.frequency&&n>1)val+=prior*(Math.min(5,model.frequency[model.base[n]+i/n]/16)-3);
    if(best.length===5&&val<=best[4].score)continue;
    let word='';for(let j=0;j<n;j++)word+=letters[lex[i+j]];
    add(word,val);
  }
  for(const word of custom)if(word.length===n&&/^[a-z]+$/.test(word)){
    let val=0;for(let j=0;j<n;j++)val+=scores[j][word.charCodeAt(j)-97];add(word,val);
  }
  return best;
}
function manualSpans(text,rows){
  const fields=text.trim().split(/[,，;；\s]+/).filter(Boolean);
  const bad=()=>{throw Error('分段无效。请按时间顺序输入 1–12 段，每段至少 4 个采样点，且不能超出片段范围。')};
  if(!fields.length||fields.length>12)bad();
  let end=-1;
  return fields.map(part=>{
    const m=/^(\d*\.?\d+)[-~–](\d*\.?\d+)$/.exec(part);
    if(!m)bad();
    const a=Math.round((+m[1]-rows[0].t)*30),b=Math.round((+m[2]-rows[0].t)*30);
    if(a<end||a<0||Math.min(b,rows.length-1)-a<3||b>rows.length+1)bad();end=b;
    return [a,Math.min(b,rows.length-1)];
  });
}
async function infer(model,rows,db,opts={},tick=()=>{},cooperate=false) {
  const geo=geometry(rows,opts.extra??(rows[0]?.kind==='bands'?1:0)),q=quality(geo),count=+opts.count||0;
  const basic={quality:q,points:geo,spans:[],candidates:[],raw:''};
  if(q.reason)return basic;
  const edited=rows.filter(r=>r.cut).length>=2;
  const audio=opts.audio!==false?soundCuts(db,edited):[],still=pauses(geo);
  const useAudio=audio.length>=2&&audio.length<=12&&(!count||count===audio.length);
  const cuts=useAudio?audio:still;
  const manual=opts.ranges?manualSpans(opts.ranges,rows):null;
  if(manual&&count&&manual.length!==count)throw Error('分段数和指定字母数不一致。');
  const direct=!!manual||(cuts.length>=2&&cuts.length<=12&&(!count||count===cuts.length));
  const isolated=!direct&&(!count||count===1)&&audio.length===1&&audio[0][1]-audio[0][0]>5;
  const a=isolated?audio[0][0]:still[0]?.[0]??0,b=isolated?audio[0][1]:still[still.length-1]?.[1]??geo.length-1;
  let {pts:p,angle}=rotate(geo,opts.rotation??'auto',opts.flip,count===1||edited);
  const x=p.map(v=>v.x),y=p.map(v=>v.y);
  const aspect=(Math.max(...x)-Math.min(...x))/Math.max(4,Math.max(...y)-Math.min(...y));
  const guess=clip(Math.round(aspect*.91),1,12);
  const choices=[];
  if(manual)choices.push({spans:manual,method:'手动分段'});
  else if(direct)choices.push({spans:cuts,method:useAudio?'摩擦声分段':'停顿分段'});
  else {
    const lengths=count?[count]:Array.from({length:12},(_,i)=>i+1).filter(n=>Math.abs(n-guess)<=3||n===1);
    for(const n of lengths){
      if(b-a<n*4)continue;
      if(n===1){choices.push({spans:[[a,b]],method:'单字母'});continue}
      for(const weight of [0,1.35]){
        const spans=partition(p,a,b,n,weight);
        if(spans)choices.push({spans,method:weight?'位置分段':'时间分段'});
      }
    }
  }
  if(!choices.length){basic.quality.reason='片段太短，无法按指定字母数拆分。';return basic}
  const cache=new Map(),custom=(opts.words||'').toLowerCase().split(/[^a-z]+/).filter(Boolean),rank=[];
  let k=0;
  for(const {spans,method} of choices){
    const scores=[];
    // Compact intervals need less smoothing. Route by duration only, never by filename or candidate.
    const brief=percentile(spans.map(([a,b])=>b-a),.5)<=24;
    const fast=brief&&!!model.fast&&opts.compact!==false;
    const one=spans.length===1&&opts.rotation==='auto'?rotate(geo,'0',opts.flip,true).pts:p;
    for(const [lo,hi] of spans) {
      const key=lo+'-'+hi+'-'+(one===p)+'-'+brief;
      if(!cache.has(key))cache.set(key,windowScores(fast?model.fast:model,one,lo,hi,brief));
      scores.push(cache.get(key));
      if(cooperate)await new Promise(r=>setTimeout(r,0));
    }
    const raw=scores.map(s=>letters[s.indexOf(Math.max(...s))]).join('');
    const best=bestWords(model,scores,custom,opts.prior===false?0:((direct||count) ? .7 : .35));
    const n=spans.length;
    const penalty=(!count&&!direct)?(.44*Math.abs(Math.log(n/Math.max(.9,aspect*.91)))+.11*Math.abs(n-guess)+(n===1&&aspect>1.6?.5:0)):0;
    for(const entry of best)rank.push({...entry,scores,fast,rank:entry.score/n-penalty,raw,spans,method,points:one,angle:one===p?angle:0});
    tick(++k/choices.length);
  }
  rank.sort((u,v)=>v.rank-u.rank);
  const top=rank[0],selected=rank.filter((r,i)=>r.word.length===top.word.length&&rank.findIndex(k=>k.word===r.word)===i).slice(0,5);
  const candidates=selected.map(z=>z.word);
  const scores=selected.map(z=>({word:z.word,rankScore:z.rank,spans:z.spans}));
  const perLetter=top.scores.map(v=>v.map((s,i)=>[letters[i],s]).sort((u,v)=>v[1]-u[1]).slice(0,5));
  return {...basic,classifier:top.fast?'compact':'standard',spans:top.spans,method:top.method,candidates,scores,perLetter,raw:top.raw,
    points:top.points.map((u,i)=>({...geo[i],...u})),angle:top.angle};
}
root.Pen={mono,locate,findTarget,Track,geometry,Model,feature,infer,audiospans,pauses,soundCuts,quality,windowScores,bestWords};
})(globalThis);
