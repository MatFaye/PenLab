"""A paired domain-transfer test. Generate AFTER recognition.sha256 is frozen.
Requires the sibling v4/uji.zip and the original UCI 175 archive. No model imports.
"""
import sys,json,hashlib,zipfile,io,math,random
import numpy as np
from scipy.io import loadmat
from pathlib import Path
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
from anonymize import put
from render_occlusion import render

def source_samples(archive):
    uji=defaultdict(lambda:defaultdict(list))
    data=zipfile.ZipFile('datasets/uji.zip').read('ujipenchars2.txt').decode('latin1')
    lines=iter(data.splitlines())
    for l in lines:
        if not l.startswith('WORD '):continue
        _,ch,who=l.split()
        parts=[np.fromstring(next(lines).split('#')[1],sep=' ').reshape(-1,2) for i in range(int(next(lines).split()[1]))]
        if who.startswith('tst') and len(ch)==1 and 'a'<=ch<='z':
            uji[who[:-3]][ch].append(np.concatenate(parts))
    assert len(uji)==20
    assert hashlib.sha256(archive.read_bytes()).hexdigest()=='5d2db017ef0d8cf0e65ed060c9e90399f78eb9f1e3cb63e22ca8c3ef4ba67d52'
    mat=loadmat(io.BytesIO(zipfile.ZipFile(archive).read('mixoutALL_shifted.mat')),simplify_cells=True)
    c=mat['consts']; external=defaultdict(list)
    for raw,k in zip(mat['mixout'],c['charlabels']):
        # Invert velocity normalization, orient y down, integrate, discard zero padding.
        vel=raw[:2].T*(c['datanorm'][:2]*[1,-1])
        speed=np.linalg.norm(vel,axis=1);active=np.flatnonzero(speed>speed.max()*.02)
        q=vel.cumsum(0)[active[0]:active[-1]+1]
        t=np.linspace(0,len(q)-1,max(6,round(len(q)*c['dt']*30)))
        external[str(c['key'][k-1])].append(np.stack([np.interp(t,np.arange(len(q)),d) for d in q.T],1))
    assert sum(map(len,external.values()))==2858
    return uji,external

def join(glyphs,angle,pause,uniform):
    path=[];x=0
    for glyph in glyphs:
        p=glyph-glyph.min(0)
        p*=50./max(.001,np.ptp(p,axis=0).max());p[:,0]+=x
        if uniform:
            d=np.r_[0,np.linalg.norm(np.diff(p,axis=0),axis=1)].cumsum()
            p=np.stack([np.interp(np.linspace(0,d[-1],max(15,round(d[-1]/3))),d,v) for v in p.T],axis=1)
        if path:path.extend(np.linspace(path[-1],p[0],7))
        path.extend([p[0]]*pause);path.extend(p);path.extend([p[-1]]*pause)
        x=p[:,0].max()+18
    ca,sa=math.cos(angle),math.sin(angle)
    return np.array(path)@np.array([[ca,sa],[-sa,ca]])

