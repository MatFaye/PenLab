"""Pen-rod geometry from random cameras, used to retrain the letter model. Result: no gain on real clips. See ../IDEAS.md
   python sim3d.py      writes clean.bin, noise2d.bin, rod3d.bin, both.bin next to this file"""
import numpy as np,sys,time
from sklearn.svm import SVC
import os;os.chdir(os.path.dirname(os.path.abspath(__file__)));R='../../docs/model/';f=np.fromfile(R+'letters.bin','<f4');c=f[:26].astype(int);n=c.sum();V=f[27:27+n*62].reshape(n,62)[:,:32].reshape(n,16,2).astype(float);Y=np.repeat(np.arange(26),c)
rng=np.random.default_rng(7);perm=rng.permutation(n);te=np.zeros(n,bool);te[perm[:n//5]]=True      # 种子字形按 4:1 分开；书写者信息已丢，不能按人划分
def feat(p):
    d=np.r_[0,np.hypot(*np.diff(p,axis=0).T)].cumsum();z=np.stack([np.interp(np.linspace(0,d[-1],16),d,u) for u in p.T],1);z=(z-z.mean(0))/max(1e-3,np.linalg.norm(np.ptp(z,axis=0)));return np.r_[z.ravel(),.9*np.diff(z,axis=0).ravel()]
def dens(p,m=48):
    d=np.r_[0,np.hypot(*np.diff(p,axis=0).T)].cumsum();return np.stack([np.interp(np.linspace(0,d[-1],m),d,u) for u in p.T],1)
def smoothn(m,s,k=9):
    x=rng.normal(size=(m+2*k,2));w=np.hanning(2*k+1);w/=np.sqrt((w**2).sum());return s*np.stack([np.convolve(x[:,j],w,'same')[k:-k] for j in (0,1)],1)
def ends(p):
    # 起收笔多带或少带一段
    m=len(p);a=rng.uniform(-.08,.10);b=rng.uniform(-.08,.10);q=p
    if a>0:q=q[int(a*m):]
    if b>0:q=q[:len(q)-int(b*m)]
    for s,e in ((a,0),(b,-1)):
        if s<0:
            v=rng.normal(size=2);v*=rng.uniform(.05,.25)/np.linalg.norm(v);x=q[e]+np.linspace(1,0,5)[:-1,None]*v;q=np.r_[x,q] if e==0 else np.r_[q,x[::-1]]
    return q
def plain(p):
    q=ends(dens(p));m=len(q);q=q+smoothn(m,.08)+rng.normal(size=(m,2))*.01;t=np.radians(rng.normal(0,8));s=rng.normal(0,.12);A=np.array([[np.cos(t),-np.sin(t)],[np.sin(t),np.cos(t)]])@np.array([[1,s],[0,rng.uniform(.85,1.18)]]);return q@A.T
def rod(p):
    """毫米制 3D：纸面 z=0，笔尖写字，笔杆是刚体；手掌处的支点只跟着动一部分。相机只看得到上段笔杆。"""
    q=ends(dens(p));m=len(q);size=rng.uniform(4,11);T=np.c_[q[:,0]*size,-q[:,1]*size,np.zeros(m)]
    L=rng.uniform(75,105);az=np.radians(rng.normal(-45,18));al=np.radians(rng.uniform(42,72));P0=L*np.array([np.cos(al)*np.cos(az),np.cos(al)*np.sin(az),np.sin(al)])
    r=rng.uniform(.15,.95);P=P0+np.c_[(T[:,:2]-T[:,:2].mean(0))*r+smoothn(m,.25),smoothn(m,.2)[:,0]]
    u=P-T;u/=np.linalg.norm(u,axis=1,keepdims=True)
    h=np.radians(rng.uniform(-170,-10) if rng.random()<.6 else rng.uniform(80,200));e=np.radians(rng.uniform(22,78));D=rng.uniform(220,600)
    C=D*np.array([np.cos(e)*np.cos(h),np.cos(e)*np.sin(h),np.sin(e)])+np.array([10,0,30]);look=np.array([10,0,30.])-C;look/=np.linalg.norm(look);rt=np.cross(look,[0,0,1]);rt/=np.linalg.norm(rt);dn=np.cross(look,rt)
    proj=lambda X:1500*np.stack([(X-C)@rt,(X-C)@dn],1)/((X-C)@look)[:,None]
    lo,hi=rng.uniform(40,60),rng.uniform(95,135);a,b=proj(T+lo*u),proj(T+hi*u);pxmm=1500/D
    a=a+smoothn(m,.10*pxmm)+rng.normal(size=(m,2))*.2;b=b+smoothn(m,.10*pxmm)+rng.normal(size=(m,2))*.2
    k=lo/(hi-lo)*rng.uniform(.75,1.25);t=a+k*(a-b)                                                  # 外推距离不准
    o=proj(np.array([[0,0,0],[5,0,0.]]));g=np.arctan2(*(o[1]-o[0])[::-1])+np.radians(rng.normal(0,12));cs,sn=np.cos(g),np.sin(g)
    return np.c_[t[:,0]*cs+t[:,1]*sn,t[:,1]*cs-t[:,0]*sn]
def make(fn,idx,k):return np.array([feat(fn(V[i])) for i in idx for _ in range(k)]),np.repeat(Y[idx],k)
tr,ts=np.nonzero(~te)[0],np.nonzero(te)[0];X0,y0=make(lambda p:dens(p),tr,1);T3,t3=make(rod,ts,4);T2,t2=make(plain,ts,4);T0,t0=make(lambda p:dens(p),ts,1)
def save(m,name):np.concatenate([m.n_support_,[m._gamma],m.support_vectors_.ravel(),m.dual_coef_.ravel(),m.intercept_]).astype('<f4').tofile(name)
for name,sets in {'clean':[],'noise2d':[plain],'rod3d':[rod],'both':[plain,rod]}.items():
    s=time.time();Xs,ys=[X0],[y0]
    for fn in sets:a,b=make(fn,tr,6//len(sets));Xs.append(a);ys.append(b)
    m=SVC(kernel='rbf',C=10.,gamma='scale',break_ties=False).fit(np.concatenate(Xs),np.concatenate(ys));save(m,name+'.bin')
    print(f'{name:8s} 支持向量 {m.n_support_.sum():6d} | 干净字形 {m.score(T0,t0):.1%} | 2D 加噪 {m.score(T2,t2):.1%} | 3D 笔杆模拟 {m.score(T3,t3):.1%} | {time.time()-s:.0f}s',flush=True)
