"""Change one input at a time. Retain timestamps and the analysis options.
No reference string is passed to the reader. Only D3 is a single camera take here.
Usage: python research/case-d3/controls.py /tmp/controls
"""
import json, sys
from copy import deepcopy
from pathlib import Path

base = Path(__file__).resolve().parent
out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
sample = json.loads((base/'result.json').read_text())
assert len(sample['shots']) == 1
for i, test in enumerate(['baseline', 'no_dictionary', 'no_sound', 'early', 'late', 'reverse_motion'], 1):
    record = {k:deepcopy(sample[k]) for k in ['version', 'opts', 'clip', 'strokes']}
    # The UI recognizes imported v2 records through clip. Keep only dummy stroke
    # coordinates for the import form. The tracker positions and audio are unchanged
    # except for the intervention indicated by the file name.
    record['strokes'] = [[{'x':0,'y':0},{'x':1,'y':1}]]
    clip = record['clip']
    db = clip['db']
    if test == 'no_dictionary':
        record['opts']['free'] = True
    elif test == 'no_sound':
        clip['db'] = None
    elif test == 'early':
        clip['db'] = db[1:]+db[:1]
    elif test == 'late':
        clip['db'] = db[-1:]+db[:-1]
    elif test == 'reverse_motion':
        rows = clip['rows']
        clip['rows'] = [dict(b,t=a['t'],cut=a['cut']) for a,b in zip(rows, reversed(rows))]
    assert not set(record).intersection(('ocr','raw','secondary','candidates','counts','words'))
    (out/f'{i:02d}-{test}.json').write_text(json.dumps(record))
