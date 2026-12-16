"""Check saved outputs AFTER the UI run. This script is not loaded by PenLab.

python research/audit_barrel.py --logs /tmp/penlab-replayed
Add --controls DIR --hints DIR for two separate runs on case-d3 interventions.
"""
import argparse
import csv
import json
from pathlib import Path

root = Path(__file__).resolve().parent
def read(p):
    return json.loads(Path(p).read_text(encoding='utf-8'))

def replay(folder, i):
    r = read(folder/f'replay-{i:03d}.json')
    assert r['ocr']['revision'].startswith('4b7f7c7')
    return r

def check(folder, expected, logs=False):
    with expected.open(encoding='utf-8') as f:
        rows = list(csv.DictReader(f))
    if logs:
        files = sorted((root/'replays').glob('*.json'))
        rows = [row for row in rows if row['sample'] in {'D1','D2','D3','L3'}]
        assert len(files) == len(rows) == 8
    for i, row in enumerate(rows, 1):
        key = row['sample']
        kind = row['decoder_or_control']
        if logs:
            p = files[i-1]
            assert p.stem == kind + '-' + key
            assert set(read(p)) == {'version','opts','clip','strokes'}
        r = replay(folder, i)
        v, = r['ocr']['lines']
        observed = [r['frames'], r['gate'], ' '.join(map(str,r['counts'])), r['raw'],
                    *r['candidates'][:2], r['secondary']['candidates'][0], v['agreed'], len(v['views'])]
        assert list(map(str,observed)) == list(row.values())[2:], (row, observed)
        print(key, kind, r['candidates'][0], str(v['agreed'])+'/'+str(len(v['views'])))

def hints(folder):
    with (root/'case-d3/hints.csv').open(encoding='utf-8') as f:
        rows = list(csv.DictReader(f))
    scores = []
    for i,row in enumerate(rows,1):
        r = replay(folder,i)
        v, = r['ocr']['lines'][0]['views']
        assert len(r['counts']) == int(row['hint'])
        assert v['words'][0] == row['first'] and r['raw']==row['raw']
        assert abs(v['scores'][0] - float(row['score'])) < 1e-4
        scores.append(v['scores'][0])
    assert len(scores)==3 and all(abs(scores[1]-scores[i]-1.5)<1e-6 for i in (0,2))
    print('length hints 4, 5, 6 verified')

if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--logs', type=Path, required=True)
    parser.add_argument('--controls', type=Path)
    parser.add_argument('--hints', type=Path)
    args=parser.parse_args()
    check(args.logs,root/'barrel-results.csv',True)
    if args.controls:
        check(args.controls,root/'case-d3/controls.csv')
    if args.hints:
        hints(args.hints)
