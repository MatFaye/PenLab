"""Writer-disjoint A-Z/a-z recognition. The controls have identical training steps and class counts.
Run from research after acquire.sh, using OPENBLAS_NUM_THREADS=1. No camera answers used."""
import os
for key in ['OPENBLAS_NUM_THREADS','MKL_NUM_THREADS','OMP_NUM_THREADS']:os.environ[key]='1'
import numpy as np, string,json,hashlib
from pathlib import Path
from sklearn.neural_network import MLPClassifier
from build_model import rows
root=Path(__file__).resolve().parent
letters=string.ascii_lowercase+string.ascii_uppercase
def path(p,n=24):
    d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]
    return np.stack([np.interp(np.linspace(0,d[-1],n),d,c) for c in p.T],1)
def feat(p):
    z=path(p);z=(z-z.mean(0))/max(.001,np.linalg.norm(np.ptp(z,axis=0)))
    return np.r_[z.ravel()*3,np.diff(z,axis=0).ravel()*8]
def distort(p,g,r):
    # Smooth projection drift, correlated jitter along a random rod, shear, imperfect endpoints.
    p=path(p,36);p-=p.mean(axis=0);scale=max(.001,np.ptp(p,axis=0).max())
    t=np.linspace(0,1,len(p));a=g.uniform(-np.pi,np.pi)
    p=p@(np.eye(2)+g.uniform(-1,1,(2,2))*r)
    p+=scale*r*((t[:,None]-.5)*g.normal(size=2)+.40*np.sin(np.pi*t[:,None])*g.normal(size=2))
    p+=scale*r*.26*np.interp(t,np.linspace(0,1,10),g.normal(size=10))[:,None]*[np.cos(a),np.sin(a)]
    for _ in range(2):
        p=p[::-1];k=g.integers(-round(26*r),round(26*r)+1)
        if k>0:p=p[k:]
        if k<0:p=np.vstack([p[0]+g.normal(size=2)*scale*r*.55,p])
    return p
def train():
    data=list(rows())
    a,b=([{who[4:-3] for who,c,p in data if who.startswith(pre)} for pre in ['trn','tst']])
    assert len(a)==40 and len(b)==20 and not a.intersection(b)
    train=[(p,letters.index(c)) for who,c,p in data if who.startswith('trn')]
    test=[(p,letters.index(c))for who,c,p in data if who.startswith('tst')]
    assert len(train)==4160 and len(test)==2080
    rng=np.random.default_rng(51102)
    X=np.float32([feat(p)for p,y in train]);Y=np.array([y for p,y in train])
    testsets={'clean':np.float32([feat(p)for p,y in test])}
    for noise in [.05,.10,.15]:
        testsets[str(noise)]=np.float32([feat(distort(p,rng,noise))for p,y in test])
    labels=np.array([y for p,y in test]);report={'training_writers':40,'heldout_writers':20,'n':len(test)}
    for mode in ['control','augmented']:
        Xall=[X,X]
        for k in range(5):
            Xall.append(X if mode=='control' else np.float32([feat(distort(p,rng,rng.uniform(.05,.15))) for p,y in train]))
        net=MLPClassifier(hidden_layer_sizes=(144,96),batch_size=256,max_iter=32,tol=0,n_iter_no_change=40,random_state=373,learning_rate_init=.0018)
        net.fit(np.vstack(Xall),np.tile(Y,7));report[mode]={}
        for name,F in testsets.items():
            z=net.predict_proba(F);v=z[:,:26]+z[:,26:];m={'exact_case':int((z.argmax(1)==labels).sum()),'folded':int((v.argmax(1)==labels%26).sum()),'folded_top5':int((np.argsort(v,axis=1)[:,-5:]==labels[:,None]%26).any(1).sum())}
            report[mode][name]=m;print(mode,name,m,flush=True)
    f=root/'../docs/model/robust.bin'
    with f.open('wb')as out:
        out.write(b'PLR1')
        for W,bias in zip(net.coefs_,net.intercepts_):
            out.write(W.T.astype('<f4').tobytes());out.write(bias.astype('<f4').tobytes())
    report['sha256']=hashlib.sha256(f.read_bytes()).hexdigest()
    (root/'writer-test.json').write_text(json.dumps(report,indent=2)+'\n')
    np.savez(root/'datasets/writer-check.npz',**testsets,labels=labels)
if __name__=='__main__':train()
