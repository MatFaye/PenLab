"""浅色笔杆的三维姿态 → 落点轨迹 → 按抬笔分笔画。接在 edges.py 后面用，只读笔杆，不看笔尖和纸面。

python pose.py 原片 clip.edges.json --crop 宽 高 x y --words 起-止 起-止 ... --out clip.pose.json

为什么这样算：写字时笔杆主要绕竖直方向转，笔帽高低变化很小；上下笔画藏在笔杆表观长度约 ±1% 的变化里。
 1. 把笔杆拉直成条带，用笔身印字/花纹逐帧对齐，量出沿轴伸缩 b（正常约 0.1% 精度）
 2. 笔尖在纸面上这个约束给出笔的远近，再和 b 一起解出倾角和落点
 3. 笔尖所在行高出下包络 lift 像素就算抬笔
共用参数：lam 笔长/距离，w 朝镜头倾斜的正弦，horizon 消失线行号，focal 焦距像素。默认值只来自一支笔、一个机位，换笔换机位要重定。"""
import argparse,json,subprocess
import cv2,numpy as np
from scipy.ndimage import gaussian_filter,gaussian_filter1d,map_coordinates,percentile_filter
from scipy.signal import savgol_filter
PASS=['-fps_mode','passthrough'] if b'fps_mode' in subprocess.run(['ffmpeg','-hide_banner','-h','long'],capture_output=True).stdout else ['-vsync','passthrough']      # 旧版 ffmpeg 没有 fps_mode
s_=np.arange(232.);l_=np.arange(35)-17.;SS,LL=np.meshgrid(s_,l_,indexing='ij');S0=100.
def strips(clip,R,crop,use):
    w,h,x0,y0=crop;p=subprocess.Popen(['ffmpeg','-v','error','-i',clip,'-vf',f'crop={w}:{h}:{x0}:{y0}',*PASS,'-f','rawvideo','-pix_fmt','bgr24','-'],stdout=subprocess.PIPE);o={}
    for k in range(len(R)):
        b=p.stdout.read(w*h*3)
        if len(b)<w*h*3:break
        if k not in use:continue
        F=np.frombuffer(b,np.uint8).reshape(h,w,3)[...,1].astype('f4');c=np.array(R[k]['cap'])-[x0,y0];a=np.array(R[k]['axis']);n=np.array([-a[1],a[0]]);q=c-s_[:,None,None]*a+l_[None,:,None]*n
        o[k]=gaussian_filter(cv2.remap(F,q[...,0].astype('f4'),q[...,1].astype('f4'),cv2.INTER_CUBIC,borderMode=cv2.BORDER_CONSTANT,borderValue=0),(1.,.7))
    return o
def warp(g,p):return map_coordinates(g,[p[0]+(1+p[1])*(SS-S0)+S0,LL+p[2]+p[3]*(SS-S0)/100+17],order=1,mode='nearest')
def fit(T,M,g,p):
    for _ in range(12):
        I=warp(g,p);gs,gl=np.gradient(I);ok=M&(I<246);J=np.stack([gs[ok],gs[ok]*(SS[ok]-S0),gl[ok],gl[ok]*(SS[ok]-S0)/100,I[ok],np.ones(ok.sum())],1);e=T[ok]-I[ok];w=np.ones(len(e))
        for _ in range(3):q=np.linalg.lstsq(J*w[:,None],e*w,rcond=None)[0];r=e-J@q;sg=1.48*np.median(abs(r))+.3;w=1/(1+(r/(2*sg))**2)
        p=p+q[:4]
        if abs(q[0])<.002 and abs(q[1])<1e-5:break
    return p,sg
def register(S,R,t,mid):
    """一个词用一个参考帧，再用对齐后的中位图当参考，共三轮"""
    I=sorted(S);wd=np.median([R[k]['w'] for k in I]);c=[k for k in I if abs(t[k]-mid[0])<mid[1]] or I;ref=min(c,key=lambda k:sum(R[k]['sg'])+abs(R[k]['w']-wd));T=S[ref];M=(SS>6)&(SS<160)&(abs(LL)<14)
    for _ in range(3):
        P={}
        for k in sorted(I,key=lambda k:abs(I.index(k)-I.index(ref))):
            j=I[I.index(k)+1] if k<ref else I[I.index(k)-1] if k>ref else k;P[k]=fit(T,M&(T<246),S[k],P[j][0] if j in P else np.zeros(4))
        m=np.median([P[k][1] for k in I]);T=np.median([warp(S[k],P[k][0]) for k in I if P[k][1]<1.2*m],0)
    return P
def solve(px,py,th,b,width,lam=.474,w=.48,horizon=500,focal=1250):
    m=1+b;f=np.sqrt(1-w*w);L=lam*focal*f-S0;V=py-horizon-L*m*np.sin(th);Z=np.median(V)/V;d=f*m*Z;u=np.sqrt(np.clip(1-d**2,1e-4,None))
    return (px-width/2-L*m*np.cos(th))*Z,focal*(Z+lam*(1-S0/(lam*focal*f))*u),V
if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__,formatter_class=argparse.RawDescriptionHelpFormatter);p.add_argument('clip');p.add_argument('edges');p.add_argument('--crop',type=int,nargs=4,required=True);p.add_argument('--words',nargs='+',required=True);p.add_argument('--width',type=int,default=1620);p.add_argument('--lift',type=float,default=9);p.add_argument('--out',required=True);a=p.parse_args()
    R=json.load(open(a.edges));t=np.array([r['t'] for r in R]);W=[tuple(map(float,x.split('-'))) for x in a.words];use={k for k,r in enumerate(R) if r['ok'] and any(s-.1<=r['t']<=e+.1 for s,e in W)};S=strips(a.clip,R,a.crop,use);out=[]
    for s,e in W:
        G=register({k:S[k] for k in S if s-.1<=t[k]<=e+.1},R,t,((s+e)/2,.35*(e-s)));K=sorted(G);cap=np.array([R[k]['cap'] for k in K]);ax=np.array([R[k]['axis'] for k in K]);q=np.array([G[k][0] for k in K]);P=cap-(S0+q[:,0])[:,None]*ax;T=np.arange(max(s,t[K[0]]),min(e,t[K[-1]]),1/60)
        f=lambda v:savgol_filter(np.interp(T,t[K],v),7,2);X,Y,V=solve(f(P[:,0]),f(P[:,1]),f(np.arctan2(ax[:,1],ax[:,0])),f(q[:,1]),a.width);h=gaussian_filter1d(percentile_filter(V,75,size=61,mode='nearest'),15)-V
        out.append(dict(start=s,end=e,t=T.round(3).tolist(),x=X.round(2).tolist(),up=(Y-np.median(Y)).round(2).tolist(),lift=(h>a.lift).tolist()));d=np.diff(np.r_[0,h<=a.lift,0].astype(int));print(f'{s}-{e}s 笔画',[(round(float(T[i]),2),round(float(T[j-1]),2)) for i,j in zip(np.nonzero(d==1)[0],np.nonzero(d==-1)[0]) if j-i>=4])
    json.dump(out,open(a.out,'w'))
