"""Final locked challenge. A new set of paired words with previously unused UCI source trajectories.
This program does not run the recognizer. Keep its answer key out of the input directory.
"""
import json,hashlib,random,math,sys
from pathlib import Path
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from blind_data import source_samples,join
from render_occlusion import render
from anonymize import put

def bent(glyphs,angle,rng):
    """Calibrated spacing is unchanged. Vary pause and transfer speed, and bend the pen-up path."""
    path=[];x=0
    for glyph in glyphs:
        p=glyph-glyph.min(0)
        p*=50./max(.001,np.ptp(p,axis=0).max());p[:,0]+=x
        if path:
            u=path[-1];delta=p[0]-u
            normal=np.array([-delta[1],delta[0]])*rng.uniform(-.20,.20)
            n=rng.randint(5,12)
            for t in np.linspace(0,1,n):
                path.append(u+delta*(t*t*(3-2*t))+normal*4*t*(1-t))
        path.extend([p[0]]*rng.randint(1,5));path.extend(p);path.extend([p[-1]]*rng.randint(1,5))
        x=p[:,0].max()+18
    c,s=math.cos(angle),math.sin(angle)
    return np.asarray(path)@np.array([[c,s],[-s,c]])

def planned(archive):
    uji,ext=source_samples(archive)
    excluded=set(Path('benchmark-words.txt').read_text().split())|{'above','math','hello','world','star','orion'}
    common=sorted(zip(Path('../docs/model/words.txt').read_text().split(),Path('../docs/model/freq.bin').read_bytes()),key=lambda z:(-z[1],z[0]))[:10000]
    pool=[w for w,f in common if w not in excluded and set(w)<=set(ext)]
    # Replay only the index selection of the previous experiment to exclude all of those glyphs.
    prev=random.Random(20261216)
    old=[w for n in range(3,8) for w in prev.sample([v for v in pool if len(v)==n],8)]
    prev.shuffle(old)
    assert set(old)=={json.loads(l)['label'] for l in Path('blind-answers.jsonl').read_text().splitlines()}
    used=set()
    for i,w in enumerate(old):
        who=sorted(uji)[10+i%10];prev.uniform(-.35,.35)
        for c in w:prev.choice(uji[who][c])
        for c in w:used.add((c,prev.randrange(len(ext[c]))))
    rng=random.Random(175053)
    pool=[w for w in pool if w not in old]
    prev2=[json.loads(l) for l in Path('round2-key.jsonl').read_text().splitlines()]
    pool=[w for w in pool if w not in {d['label'] for d in prev2}]
    used.update((c,j) for d in prev2 for c,j in d['samples'])
    words=[w for n in range(3,8) for w in rng.sample([s for s in pool if len(s)==n],8)]
    rng.shuffle(words)
    assert len(set(words))==40 and not set(words).intersection(excluded|set(old))
    remaining={c:[j for j in range(20,len(v)) if (c,j) not in used] for c,v in ext.items()}
    for c in sorted(remaining):rng.shuffle(remaining[c])
    for i,w in enumerate(words):
        who=sorted(uji)[10+i%10];angle=rng.uniform(-.35,.35)
        a=[rng.choice(uji[who][c]) for c in w]
        ids=[(c,remaining[c].pop()) for c in w]
        assert not used.intersection(ids) and all(j>=20 for c,j in ids)
        b=[ext[c][j] for c,j in ids]
        for group in ('uji','external','short','unequal','curved'):
            strokes=bent(b,angle,rng) if group=='curved' else join(a if group=='uji' else b,angle,1 if group=='short' else 7,group=='uji')
            distances=((65,155) if i%2 else (90,145)) if group=='unequal' else (70,140)
            yield i,group,strokes,distances,who if group=='uji' else 'UCI175',w,[] if group=='uji' else ids

def create(job):
    dest,(i,group,strokes,distances,author,label,ids)=job
    path=dest/f'{group}{i}.mp4'
    _,truth=render(path,i+55129,strokes,distances)
    row=put(dest,group,path,i+2000,author,label);path.unlink()
    row.update(truth=truth,pair=i,samples=ids)
    return row
if __name__=='__main__':
    archive,dest=map(Path,sys.argv[1:3])
    assert not (dest/'inputs').exists(),'Choose an empty output directory'
    dest.mkdir(parents=True,exist_ok=True)
    with ProcessPoolExecutor(max_workers=3) as pool:
        data=list(pool.map(create,[(dest,t) for t in planned(archive)]))
    assert len(data)==len({x['id'] for x in data})==200
    (dest/'key.json').write_text(json.dumps(data))
    print('200 anonymized clips prepared')
