"""Verify all paired outputs, count corrections and regressions and audit the ten interactive cases.
Reads only the saved results. Run from this directory after score_round3.py and select_final.py.
"""
import csv, json, hashlib
from pathlib import Path
def read(p):return [json.loads(l) for l in Path(p).read_text().splitlines()]
def digest(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
with Path('round3-results.csv').open() as f:rows=list(csv.DictReader(f))
prev={r['id']:r for r in read('round3-previous.jsonl')}
current={r['id']:r for r in read('round3-final.jsonl')}
data={r['id']:r for r in read('round3-key.jsonl')}
assert len(data)==len(rows)==200 and set(current)==set(prev)==set(data)
for r in rows:
    k=r['id']
    assert data[k]['label']==r['label'] and data[k]['group']==r['group']
    assert r['first']==next(iter(current[k]['top']),'') and r['top5'].split()==current[k]['top']
    assert r['previous']==next(iter(prev[k]['top']),'')
    assert current[k]['n']==prev[k]['n']==int(r['frames'])
    assert current[k]['sha256']==prev[k]['sha256']==data[k]['sha256']
fields=['group','both_right','fixed','lost','both_wrong','length_before','length_after','in_five_before','in_five_after']
with Path('round3-pairs.csv').open('w') as f:
    out=csv.writer(f,lineterminator='\n');out.writerow(fields)
    for group in ['uji','external','short','unequal','curved']:
        subset=[r for r in rows if r['group']==group]
        assert len(subset)==40
        pairs=[(r['previous']==r['label'],r['first']==r['label']) for r in subset]
        metrics=[pairs.count(pair) for pair in [(True,True),(False,True),(True,False),(False,False)]]
        for version in [prev,current]:metrics.append(sum(version[r['id']]['parts']==len(r['label']) for r in subset))
        for version in [prev,current]:metrics.append(sum(r['label'] in version[r['id']]['top'] for r in subset))
        print(group,metrics)
        out.writerow([group]+metrics)
keys=json.loads(Path('../docs/challenge/key.json').read_text())
for i in range(10):
    t='%02d'%(i+1);group=['uji','external','short','unequal','curved'][i%5]
    r,=[x for x in rows if int(x['pair'])==i and x['group']==group]
    assert data[r['id']]['sha256']==digest('../docs/challenge/'+t+'.mp4')
    assert keys[t]==r['label']
    print(t,group,r['frames'],r['first'],r['label'])
