"""Match predictions only after the two anonymous MP4 runs finish. No post-hoc exclusions."""
import csv,hashlib,json,sys
from pathlib import Path
def digest(f):return hashlib.sha256(Path(f).read_bytes()).hexdigest()
def collect(stem,fingerprint):
    assert digest(stem+'.jsonl')==Path(stem+'.sha256').read_text().split()[0]
    preds=[json.loads(line) for line in Path(stem+'.jsonl').read_text().splitlines()]
    assert len(preds)==len({r['id'] for r in preds})==200
    assert {r['engine'] for r in preds}=={fingerprint}
    return {r['id']:r for r in preds}
current=collect('round3-final',Path('final.sha256').read_text().split()[0])
previous=collect('round3-previous',Path('release.sha256').read_text().split()[0])
answer=Path('round3-key.jsonl')
if len(sys.argv)>1:
    folder=Path(sys.argv[1])
    keys=json.loads((folder/'key.json').read_text())
    assert all(digest(folder/'inputs'/r['id'])==r['sha256'] for r in keys)
    answer.write_text(''.join(json.dumps({k:v for k,v in r.items() if k!='truth'},sort_keys=True)+'\n' for r in keys))
keys=[json.loads(s) for s in answer.read_text().splitlines()]
assert len(keys)==200 and {r['id'] for r in keys}==set(current)==set(previous)
groups=['uji','external','short','unequal','curved']
targets={r['label'] for r in keys}
assert len(targets)==40
assert not targets.intersection(Path('benchmark-words.txt').read_text().split())
assert not targets.intersection({json.loads(line)['label'] for line in Path('blind-answers.jsonl').read_text().splitlines()})
assert all({r['group'] for r in keys if r['label']==w}==set(groups) for w in targets)
glyphs=[tuple(t) for r in keys if r['group']=='external' for t in r['samples']]
assert len(glyphs)==len(set(glyphs))==200 and min(j for _,j in glyphs)>=20
prev2=[json.loads(l) for l in Path('round2-key.jsonl').read_text().splitlines()]
assert not targets.intersection(r['label'] for r in prev2)
assert not set(glyphs).intersection(tuple(t) for r in prev2 for t in r['samples'])
assert not set(current).intersection(r['id'] for r in prev2)
for w in targets:
    variants=[r for r in keys if r['label']==w and r['group']!='uji']
    assert all(r['samples']==variants[0]['samples'] for r in variants)
    assert ''.join(c for c,j in variants[0]['samples'])==w
rows=[]
def first(l):return (l or [''])[0]
for key in keys:
    i=key['id'];v=current[i];old=previous[i]
    assert v['sha256']==old['sha256']==key['sha256'] and v['n']==old['n']
    rows.append(dict(pair=key['pair'],group=key['group'],id=i,writer=key['writer'],label=key['label'],frames=v['n'],tracker=v['kind'],
      classifier=v['classifier'],segments=v['parts'],raw=v['raw'],first=first(v['top']),top5=' '.join(v['top']),without_extra_training=first(v['standard']),previous=first(old['top'])))
with Path('round3-results.csv').open('w') as f:
    out=csv.DictWriter(f,fieldnames=list(rows[0]),lineterminator='\n');out.writeheader();out.writerows(rows)
stats=[]
for g in groups:
    s=[r for r in rows if r['group']==g]
    scores=dict(group=g,n=len(s),v52=sum(r['previous']==r['label'] for r in s),
      standard=sum(r['without_extra_training']==r['label'] for r in s),v53=sum(r['first']==r['label'] for r in s),
      top5=sum(r['label'] in r['top5'].split() for r in s),length=sum(r['segments']==len(r['label']) for r in s),
      raw=sum(r['raw']==r['label'] for r in s),bands=sum(r['tracker']=='bands' for r in s),compact=sum(r['classifier']=='compact' for r in s))
    assert scores['n']==40
    stats.append(scores);print(scores)
Path('round3-summary.json').write_text(json.dumps(stats,indent=2)+'\n')
