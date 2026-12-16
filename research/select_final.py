"""First ten words in the predeclared generation order, round robin over the five conditions."""
from pathlib import Path
import sys,hashlib,json,shutil
data=Path(sys.argv[1]);dest=Path(sys.argv[2])
dest.mkdir(parents=True,exist_ok=True);answers={}
items=[json.loads(l) for l in Path('round3-key.jsonl').read_text().splitlines()]
for i in range(10):
    group=['uji','external','short','unequal','curved'][i%5]
    row,=[r for r in items if r['pair']==i and r['group']==group]
    tag='%02d'%(i+1);file=data/'inputs'/row['id']
    assert row['sha256']==hashlib.sha256(file.read_bytes()).hexdigest()
    shutil.copyfile(file,dest/(tag+'.mp4'));answers[tag]=row['label']
(dest/'key.json').write_text(json.dumps(answers)+'\n')
