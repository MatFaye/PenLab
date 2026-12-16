"""Rebuild portable weights and the isolated-letter test from the public UJI archive."""
import sys,zipfile,string,hashlib,re,json
from pathlib import Path
import numpy as np
from sklearn.svm import SVC
base=Path(__file__).resolve().parent
dest=base/'../docs'/'model'
dest.mkdir(exist_ok=True)
def rows():
    raw=zipfile.ZipFile(base/'datasets/uji.zip').read('ujipenchars2.txt').decode('latin1')
    it=iter(raw.splitlines())
    for l in it:
        if not l.startswith('WORD '):continue
        _,char,who=l.split()
        strokes=[np.fromstring(next(it).split('#')[1],sep=' ').reshape(-1,2) for i in range(int(next(it).split()[1]))]
        if char in string.ascii_letters and len(char)==1:yield who,char,np.concatenate(strokes)
def feature(x):
    d=np.r_[0,np.linalg.norm(np.diff(x,axis=0),axis=1)].cumsum()
    z=np.stack([np.interp(np.linspace(0,d[-1],16),d,u) for u in x.T],axis=1)
    z=(z-z.mean(0))/max(.001,np.linalg.norm(np.ptp(z,axis=0)))
    return np.r_[z.ravel(),.9*np.diff(z,axis=0).ravel()]
if __name__=='__main__':
    train=[];test=[]
    for who,char,pts in rows():
        (train if who.startswith('trn') else test).append((pts,ord(char.lower())-97))
    assert len(train)==4160 and len(test)==2080
    if '--test' in sys.argv:
        Path('test-traces.ndjson').write_text(chr(10).join(json.dumps([p.astype(int).tolist(),y]) for p,y in test))
    model=SVC(kernel='rbf',C=10.0,gamma='scale',decision_function_shape='ovr',break_ties=True)
    model.fit([feature(p) for p,y in train],[y for p,y in train])
    data=np.concatenate([model.n_support_,[model._gamma],model.support_vectors_.ravel(),model.dual_coef_.ravel(),model.intercept_])
    data.astype('<f4').tofile(dest/'letters.bin')
    print("Training samples",len(train),"Test letters",len(test),"Weight SHA256",hashlib.sha256((dest/'letters.bin').read_bytes()).hexdigest())
