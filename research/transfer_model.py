"""Train 5.2 with 20 examples per available UCI175 class (a single additional writer).
No UJI test samples, video labels, words or real-world test clips are used in fitting.
"""
from build_model import rows,base,feature
from blind_data import source_samples
import numpy as np,sys,hashlib
from pathlib import Path
from sklearn.svm import SVC
def augmented(archive):
    _,ext=source_samples(archive)
    rows1=[(p,ord(c.lower())-97) for w,c,p in rows() if w.startswith('trn')]
    rows2=[(p,ord(c)-97) for c,chars in ext.items() for p in chars[:20]]
    assert len(rows1)==4160 and len(rows2)==400
    return rows1+rows2
if __name__=='__main__':
    train=augmented(Path(sys.argv[1]));f=Path(sys.argv[2])
    model=SVC(kernel='rbf',C=10.0,gamma='scale',decision_function_shape='ovr',break_ties=True)
    model.fit([feature(p) for p,y in train],[y for p,y in train])
    v=np.concatenate([model.n_support_,[model._gamma],model.support_vectors_.ravel(),model.dual_coef_.ravel(),model.intercept_])
    v.astype('<f4').tofile(f)
    print(f.name,'records',len(train),'support',sum(model.n_support_),hashlib.sha256(f.read_bytes()).hexdigest())
