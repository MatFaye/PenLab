"""Use the simulated pen rod as an examiner, not as training data: many words, many cameras, English and Chinese.
   python exam.py [words=80] [seed=5]     Synthetic. It shows where a reader breaks, never real accuracy."""
import json,os,subprocess,sys
from pathlib import Path
here=Path(__file__).resolve().parent;sys.path.insert(0,str(here.parent/'render'));argv,sys.argv=sys.argv,['x']
import numpy as np,read as R
N=int(argv[1]) if len(argv)>1 else 80;rng=np.random.default_rng(int(argv[2]) if len(argv)>2 else 5)
f=np.fromfile(here/'../../docs/model/letters.bin','<f4');c=f[:26].astype(int);n=c.sum();V=f[27:27+n*62].reshape(n,62)[:,:32].reshape(n,16,2).astype(float);Y=np.repeat(np.arange(26),c)
H={};b=(here/'../strokes/hanzi.bin').read_bytes();o=8
for _ in range(int.from_bytes(b[4:6],'little')):
    ch=chr(int.from_bytes(b[o:o+2],'little'));k=b[o+2];o+=4;H[ch]=np.frombuffer(b,'u1',k*16,o).reshape(k,8,2)/255.;o+=k*16
def dens(p,m=24):
    d=np.r_[0,np.hypot(*np.diff(p,axis=0).T)].cumsum();return np.stack([np.interp(np.linspace(0,d[-1],m),d,u) for u in p.T],1)
def smooth(m,s,k=9):
    x=rng.normal(size=(m+2*k,2));w=np.hanning(2*k+1);w/=np.sqrt((w**2).sum());return s*np.stack([np.convolve(x[:,j],w,'same')[k:-k] for j in (0,1)],1)
def english(w):
    x,S=0,[]
    for l in w:p=dens(V[rng.choice(np.nonzero(Y==ord(l)-97)[0])]);p=p-p.min(0);p[:,1]-=p[:,1].max()*(.55 if l in 'gjpqy' else 1);S.append(p+[x,0]);x+=np.ptp(p[:,0])+.18
    return S
def chinese(w):return [dens(s.astype(float),16)+[1.15*i,0] for i,ch in enumerate(w) for s in H[ch]]
def film(S,noise):
    """Rod through a palm pivot, random camera, tip rebuilt from two points on the barrel only."""
    size=rng.uniform(6,11);P=np.concatenate(S);cut=np.cumsum([len(s) for s in S])[:-1];m=len(P);T=np.c_[P[:,0]*size,-P[:,1]*size,np.zeros(m)];T-=T.mean(0)
    L=rng.uniform(75,105);az,al=np.radians(rng.normal(-45,15)),np.radians(rng.uniform(45,70));slow=np.stack([np.convolve(np.pad(T[:,j],25,'edge'),np.ones(51)/51,'valid') for j in (0,1)],1)
    G=L*np.array([np.cos(al)*np.cos(az),np.cos(al)*np.sin(az),np.sin(al)])+np.c_[slow+(T[:,:2]-slow)*rng.uniform(.2,.9)+smooth(m,.25*noise),smooth(m,.2*noise)[:,0]]
    u=G-T;u/=np.linalg.norm(u,axis=1,keepdims=True);h,e,D=np.radians(rng.uniform(80,200)),np.radians(rng.uniform(30,75)),rng.uniform(250,550)
    C=D*np.array([np.cos(e)*np.cos(h),np.cos(e)*np.sin(h),np.sin(e)])+[0,0,30];a=np.array([0,0,30.])-C;a/=np.linalg.norm(a);r=np.cross(a,[0,0,1]);r/=np.linalg.norm(r);d=np.cross(a,r)
    pr=lambda X:1500*np.stack([(X-C)@r,(X-C)@d],1)/((X-C)@a)[:,None];lo,hi=rng.uniform(40,60),rng.uniform(95,135);px=1500/D
    A,B=(pr(T+z*u)+smooth(m,.1*px*noise)+rng.normal(size=(m,2))*.2*noise for z in (lo,hi));t=A+lo/(hi-lo)*(1+noise*rng.uniform(-.2,.2))*(A-B)
    q=pr(np.array([[0,0,0],[5,0,0.]]));g=np.arctan2(*(q[1]-q[0])[::-1])+np.radians(rng.normal(0,8*noise));M=np.array([[np.cos(g),np.sin(g)],[-np.sin(g),np.cos(g)]]);t=t@M.T;S=np.split(t,cut)
    if len(S)>2:
        c=np.array([s.mean(0) for s in S]);g=np.arctan(np.polyfit(c[:,0],c[:,1],1)[0]);S=[s@np.array([[np.cos(g),np.sin(g)],[-np.sin(g),np.cos(g)]]).T for s in S]
    return S
freq=np.frombuffer((here/'../../docs/model/freq.bin').read_bytes(),'u1');E=[w for L in (3,4,5,6,7) for w in R.WORDS[L]];base=0;fr={}
for L in range(2,13):
    for w in R.WORDS.get(L,[]):fr[w]=freq[base];base+=1
E=sorted(E,key=lambda w:-fr[w])[:3000];Z=[w for w in (l.split(' ')[0] for l in (here/'../strokes/words.txt').read_text('utf8').splitlines()[:4000]) if len(w)==2];jobs=[]
for noise in (0.,1.):
    en=list(rng.choice(E,N,replace=False));zh=list(rng.choice(Z,N,replace=False));first=five=free=z1=ch=0
    for w in en:
        S=film(english(w),noise);P=R.probs(S);ws=R.WORDS[len(w)];o=np.argsort(-np.mean([R.ctc(p,ws) for p in P],0))[:5];top=[ws[i] for i in o];first+=top[0]==w;five+=w in top;G=[R.greedy(p)[0].lower() for p in P];free+=max(set(G),key=G.count)==w;jobs.append(dict(noise=noise,word=w,S=[s.round(3).tolist() for s in S]))
    for w in zh:
        G=[R.greedy(p)[0] for p in R.probs(film(chinese(w),noise))];g=max(set(G),key=G.count);z1+=g==w;ch+=sum(a==b for a,b in zip(g,w))
    print(f'{"ideal tracking" if not noise else "with tracking errors"}: English first {first}/{N}, top five {five}/{N}, without word list {free}/{N} | Chinese two-character words {z1}/{N}, characters {ch}/{2*N}',flush=True)
json.dump(jobs,open(here/'exam.json','w'))
