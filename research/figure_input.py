"""Recreate the published-diagram input using a traced figure_strokes.json at 4b7f7c7.
The component positions are supplied by hand and are not inferred from a recording.
"""
import json
import sys
from pathlib import Path
import numpy as np

source = json.loads(Path(sys.argv[1]).read_text(encoding='utf-8'))['strokes']
def fit(key, x0, x1, y0, y1):
    strokes = [np.array(s, float) for s in source[key]]
    points = np.concatenate(strokes)
    lo = points.min(0)
    size = np.maximum(np.ptp(points, axis=0),1e-6)
    return [(s-lo)/size*[x1-x0,y1-y0]+[x0,y0] for s in strokes]

groups = [fit('第',0,100,0,100),fit('一',0,100,44,56),
          fit('贝',0,48,0,100)+fit('才',52,100,0,100),
          fit('纟',0,42,0,100)+fit('又',46,100,0,52)+fit('工',46,100,56,100)]
strokes = [[dict(x=x,y=y) for x,y in (s+[118*i,0]).tolist()] for i,g in enumerate(groups) for s in g]
record = dict(strokes=strokes,counts=list(map(len,groups)),opts={'lang':'zh'})
Path(sys.argv[2]).write_text(json.dumps(record))
