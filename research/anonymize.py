"""Repack the 20 reserved clips. Do not include metadata, mappings or truth in the input dir."""
import json,sys,shutil,hashlib
from pathlib import Path
def put(out,group,path,i,writer,label):
    key=hashlib.sha256(f'penlab-20261216-{i}-{group}'.encode()).hexdigest()[:16]+'.mp4'
    (out/'inputs').mkdir(exist_ok=True,parents=True)
    dest=out/'inputs'/key
    shutil.copyfile(path,dest)
    return dict(id=key,group=group,writer=writer,label=label,sha256=hashlib.sha256(dest.read_bytes()).hexdigest())
if __name__=='__main__':
    src,out=map(Path,sys.argv[1:3])
    data=[json.loads(l) for l in (src/'test.jsonl').read_text().splitlines()];assert len(data)==20
    rows=[put(out,'reserved',src/d['name'],i,d['writer'],d['label']) for i,d in enumerate(data)]
    (out/'key.json').write_text(json.dumps(rows))
