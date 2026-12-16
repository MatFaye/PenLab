"""笔杆轨迹的第二步：量出笔杆表观长度的变化，再按桌面透视把落点铺平。适合字朝镜头远处走的机位。
只读裁掉纸面的片子和 track.py 的输出，不看笔尖、影子和墨迹。

python desk.py clip.mp4 --crop 480 530 2 --horizon 475 --vanish 625 [--focal 1400] [--reach 220 260 300] --out clip.desk.json
  --crop      裁切在原画面的左上角 x y，以及裁切后的放大倍数
  --horizon   桌面消失线在原画面的行号；--vanish 书写方向消失点的列号。两者都由纸张两条长边的延长线得到
  --reach     笔杆参考点到落点的距离（原画面像素）。没法从笔杆直接量，所以给几个值，各画一遍
输出：t、point、axis（含表观长度）、每个 reach 的桌面坐标 desk、每段相邻帧的速度。坐标是估计值，不是笔尖真值。"""
import argparse,json
from pathlib import Path
import cv2,numpy as np
LK=dict(winSize=(31,31),maxLevel=3,flags=cv2.OPTFLOW_USE_INITIAL_FLOW,criteria=(3,40,.003))
def frames(path):
    c=cv2.VideoCapture(str(path));F=[]
    while True:
        ok,f=c.read()
        if not ok:return F
        F.append(f)
def align(F,b,step=20,half=20):
    """每 step 帧取一个参考帧，前后 half 帧都直接对齐到它，避免逐帧累积误差；相邻参考帧用重叠部分统一尺度"""
    G=[cv2.cvtColor(f,cv2.COLOR_BGR2GRAY) for f in F];P,A=b['point'],b['axis'];N=min(len(F),len(P))
    pos=np.full((N,2),np.nan);ax=np.full((N,2),np.nan);own=np.full(N,-9999)
    def mask(k):
        o=np.array(P[k]);a=np.array(A[k]);a=a/np.linalg.norm(a);v=np.array([-a[1],a[0]]);m=np.zeros_like(G[0])
        cv2.fillConvexPoly(m,np.int32([o+900*a+46*v,o+900*a-46*v,o-900*a-46*v,o-900*a+46*v]),255);return m
    for s,e in b['shots']:
        e=min(e,N)
        for r in range(s+3,e-2,step):
            if A[r] is None:continue
            o=np.array(P[r]);a=np.array(A[r])/np.linalg.norm(A[r]);v=np.array([-a[1],a[0]])
            q=cv2.goodFeaturesToTrack(G[r],300,.004,5,mask=mask(r),blockSize=5)
            if q is None or len(q)<20:continue
            q0=q.reshape(-1,2);M=np.c_[np.ones(len(q0)),(q0-o)@a/100,(q0-o)@v/100];res={}
            for k in range(max(s,r-half),min(e,r+half+1)):
                if A[k] is None:continue
                ak=np.array(A[k])/np.linalg.norm(A[k]);vk=np.array([-ak[1],ak[0]])
                g=(M@np.array([P[k],100*ak,100*vk])).astype('f4').reshape(-1,1,2)
                x,s1,_=cv2.calcOpticalFlowPyrLK(G[r],G[k],q,g.copy(),**LK);y,s2,_=cv2.calcOpticalFlowPyrLK(G[k],G[r],x,q.copy(),**LK)
                ok=(s1.ravel()==1)&(s2.ravel()==1)&(np.linalg.norm((y-q).reshape(-1,2),axis=1)<.5)
                if ok.sum()<15:continue
                X=x.reshape(-1,2);w=ok.astype(float)
                for _ in range(20):
                    Z=np.linalg.lstsq(M*w[:,None]**.5,X*w[:,None]**.5,rcond=None)[0];d=np.linalg.norm(X-M@Z,axis=1);w=ok/(1+(d/(2*max(.15,1.48*np.median(d[ok]))))**2)**2
                res[k]=Z[0],Z[1]
            if not res:continue
            K=np.array(sorted(res));p0=np.array([res[k][0] for k in K]);a0=np.array([res[k][1] for k in K]);have=~np.isnan(pos[K,0])
            if have.sum()>=5:
                a0=a0*np.median(np.linalg.norm(ax[K][have],axis=1)/np.linalg.norm(a0[have],axis=1))
                p0=p0+np.median(np.sum((pos[K][have]-p0[have])*a0[have],1)/np.sum(a0[have]**2,1))*a0
            for i,k in enumerate(K):
                if np.isnan(pos[k,0]) or abs(k-r)<abs(k-own[k]):pos[k],ax[k],own[k]=p0[i],a0[i],r
    return pos,ax
def detrend(x,w):
    k=int(w)|1;p=np.pad(x,k//2,'edge');return x/np.array([np.nanmedian(p[i:i+k]) for i in range(len(x))])
def plane(pos,ax,crop,reach,horizon,vanish,focal,fps=30,gain=1.):
    """落点 = 参考点 − reach × 表观长度变化 × 方向。返回原画面落点和桌面坐标（x 朝远处，y 朝右）"""
    L=np.linalg.norm(ax,axis=1);u=ax/L[:,None];s=1+gain*(detrend(L,1.2*fps)-1)
    q=np.array(crop[:2])+pos/crop[2]-reach*u*s[:,None];d=q[:,1]-horizon
    return q,np.c_[focal/d,(q[:,0]-vanish)/d]*100
if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__,formatter_class=argparse.RawDescriptionHelpFormatter);p.add_argument('clip',type=Path);p.add_argument('--crop',type=float,nargs=3,required=True)
    p.add_argument('--horizon',type=float,required=True);p.add_argument('--vanish',type=float,required=True);p.add_argument('--focal',type=float,default=1400);p.add_argument('--reach',type=float,nargs='+',default=[220,260,300]);p.add_argument('--out',type=Path,required=True);a=p.parse_args()
    b=json.loads(a.clip.with_suffix('').with_suffix('.barrel.json').read_text());F=frames(a.clip);pos,ax=align(F,b);t=b['t'][:len(pos)];o=dict(t=t,point=pos.round(3).tolist(),axis=ax.round(4).tolist(),desk={})
    for r in a.reach:
        q,W=plane(pos,ax,a.crop,r,a.horizon,a.vanish,a.focal);o['desk'][str(r)]=W.round(4).tolist()
    a.out.write_text(json.dumps(o).replace('NaN','null'));g=~np.isnan(pos[:,0]);print('覆盖',g.sum(),'/',len(g),'帧；落点抖动上限（左右、前后，原画面 px）',np.nanstd(np.diff(q,3,axis=0),axis=0).round(2)/np.sqrt(20).round(2))
