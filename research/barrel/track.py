"""Follow the pen barrel as a rigid rod. Reads only the given video, so feed it clips without a visible tip.
   python track.py clip.mp4 [...]      writes clip.barrel.json next to each clip
   Output per native frame: time, a point on the axis, the axis vector of a fixed 100 px piece, usable points.
   Any other point of the rod, including the hidden tip, is  point + k * axis  with one constant k."""
import json,subprocess,sys
from pathlib import Path
import cv2,numpy as np
LK=dict(winSize=(23,23),maxLevel=3,flags=cv2.OPTFLOW_USE_INITIAL_FLOW)
def read(f):
    o=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','frame=pts_time,best_effort_timestamp_time:stream=sample_aspect_ratio','-of','json',str(f)]))
    n,d=(int(x) for x in o['streams'][0].get('sample_aspect_ratio','1:1').split(':'));k=n/d if n and d else 1
    c=cv2.VideoCapture(str(f));F=[]
    while True:
        ok,x=c.read()
        if not ok:break
        h,w=x.shape[:2];w,h=(w*k,h) if k>=1 else (w,h/k);z=1080/w
        F.append(cv2.resize(x,(1080,round(h*z)),interpolation=cv2.INTER_AREA if z<1 else cv2.INTER_CUBIC) if (round(w*z),round(h*z))!=x.shape[1::-1] else x)
    t=[float(q.get('pts_time') or q['best_effort_timestamp_time']) for q in o['frames']][:len(F)];return F,[x-t[0] for x in t]
def shots(F):
    s=[cv2.resize(cv2.cvtColor(f,cv2.COLOR_BGR2GRAY),(160,120),interpolation=cv2.INTER_AREA) for f in F]
    d=np.r_[0,[cv2.absdiff(a,b).mean() for a,b in zip(s,s[1:])]];m=np.median(d[1:])
    c=[0,*[i for i in range(1,len(d)) if d[i]>8 and d[i]>6*m],len(F)]
    return [(a,b) for a,b in zip(c,c[1:]) if b-a>=10]
def axis(g):
    """Two long parallel edges with a bright strip between them."""
    found=cv2.createLineSegmentDetector().detect(g)[0];C=[]
    if found is None:return None
    for x1,y1,x2,y2 in np.asarray(found).reshape(-1,4):
        if y2>y1:x1,y1,x2,y2=x2,y2,x1,y1
        l=np.hypot(x2-x1,y2-y1)
        if l>110 and 25<np.degrees(np.arctan2(y1-y2,x2-x1))<155:C.append((np.array([x1,y1]),np.array([x2,y2]),l))
    best=None
    for i,(p1,p2,l) in enumerate(C):
        for q1,q2,n in C[i+1:]:
            a,b=(p2-p1)/l,(q2-q1)/n
            if a@b<np.cos(np.radians(4)):continue
            sep=abs((q1-p1)@np.array([-a[1],a[0]]))
            if not 38<sep<120:continue
            mid=(p1+p2+q1+q2)/4;s=mid+np.linspace(-90,90,19)[:,None]*a;s=np.clip(s,0,np.array(g.shape[::-1])-1).astype(int)
            score=l+n+.8*np.median(g[s[:,1],s[:,0]].astype(float))
            if best is None or score>best[0]:best=(score,mid,(a+b)/np.linalg.norm(a+b),sep)
    return best and best[1:]
def region(X,fr,sep):
    """Barrel minus skin, largest connected piece."""
    o,u,v=X[0],X[1]/100,X[2]/100;m=np.zeros(fr.shape[:2],np.uint8);h=.6*sep
    cv2.fillConvexPoly(m,np.int32([o+1100*u+h*v,o+1100*u-h*v,o-1100*u-h*v,o-1100*u+h*v]),255)
    c=cv2.cvtColor(fr,cv2.COLOR_BGR2HSV);skin=((c[...,0]<22)&(c[...,1]>75)&(c[...,2]>60)).astype(np.uint8)
    m[cv2.dilate(skin,np.ones((7,7),np.uint8))>0]=0
    n,lab,st,_=cv2.connectedComponentsWithStats(m)
    if n>1:m[lab!=1+np.argmax(st[1:,4])]=0
    return m
def follow(F,G,seq,X,sep,out):
    vel=np.zeros((3,2));out[seq[0]]=(X[0],X[1],0)
    for a,b in zip(seq,seq[1:]):
        p=cv2.goodFeaturesToTrack(G[a],160,.01,6,mask=region(X,F[a],sep),blockSize=5);n=0
        if p is not None and len(p)>=10:
            q0=p.reshape(-1,2);M=np.c_[np.ones(len(q0)),np.linalg.solve(np.array([X[1],X[2]]).T,(q0-X[0]).T).T]
            r,s1,_=cv2.calcOpticalFlowPyrLK(G[a],G[b],p,(M@(X+vel)).astype(np.float32).reshape(-1,1,2),**LK)
            back,s2,_=cv2.calcOpticalFlowPyrLK(G[b],G[a],r,p.copy(),**LK)
            ok=(s1.ravel()==1)&(s2.ravel()==1)&(np.linalg.norm((back-p).reshape(-1,2),axis=1)<.6);n=int(ok.sum())
        if n<8:X=X+vel;out[b]=(X[0],X[1],0);continue
        q=r.reshape(-1,2);w=ok.astype(float);R=np.diag([0,.02*n,.5*n]);Xn=X+vel;side=np.sign(X[1][0]*X[2][1]-X[1][1]*X[2][0])
        for _ in range(15):
            e=Xn[1]/np.linalg.norm(Xn[1]);prior=np.array([Xn[0],.9*Xn[1]+.1*X[1],side*np.array([-e[1],e[0]])*np.linalg.norm(X[2])])
            Xn=np.linalg.solve(M.T@(w[:,None]*M)+R,M.T@(w[:,None]*q)+R@prior)
            res=np.linalg.norm(q-M@Xn,axis=1);sg=max(.25,1.48*np.median(res[ok]));w=ok/(1+(res/(2*sg))**2)**2
        vel=.5*(Xn-X);X=Xn;out[b]=(X[0],X[1],int((w>.3).sum()))
def track(f):
    F,t=read(f);out=[None]*len(F);S=[]
    for s,e in shots(F):
        g=[cv2.cvtColor(x,cv2.COLOR_BGR2GRAY) for x in F[s:e]]
        for r in (0,3,6,9):
            a=axis(g[r])
            if a:break
        else:continue
        mid,u,sep=a;X=np.array([mid,100*u,100*np.array([-u[1],u[0]])]);o=[None]*(e-s)
        follow(F[s:e],g,list(range(r,e-s)),X,sep,o)
        if r:follow(F[s:e],g,list(range(r,-1,-1)),X,sep,o)
        out[s:e]=o;S.append([s,e-1])
    return dict(width=1080,height=F[0].shape[0],t=[round(x,4) for x in t],shots=S,
        point=[x and [round(float(v),3) for v in x[0]] for x in out],axis=[x and [round(float(v),4) for v in x[1]] for x in out],used=[x[2] if x else 0 for x in out])
if __name__=='__main__':
    for f in map(Path,sys.argv[1:]):
        r=track(f);f.with_suffix('.barrel.json').write_text(json.dumps(r));print(f.name,len(r['t']),'frames',len(r['shots']),'shots, median points',int(np.median(r['used'])))
