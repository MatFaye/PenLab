"""Pin all shipped web assets so a partial new deployment never replaces a working offline copy."""
import argparse
import hashlib
import json
from pathlib import Path
root = Path(__file__).resolve().parents[1] / 'docs'
worker = root / 'sw.js'
def check(write=False):
    before, rest = worker.read_text(encoding='utf-8').split('// BEGIN GENERATED\n')
    previous, after = rest.split('// END GENERATED\n')
    files = [p for p in sorted(root.rglob('*')) if p.is_file() and p != worker and not p.name.startswith('.')]
    paths = {p.relative_to(root).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest() for p in files}
    data = json.dumps(paths, indent=2)
    version = hashlib.sha256(data.encode()).hexdigest()[:20]
    section = f'const version = "{version}";\nconst assets = {data};\n'
    if write:
        worker.write_text(before+'// BEGIN GENERATED\n'+section+'// END GENERATED\n'+after,encoding='utf-8')
    elif previous != section:
        raise SystemExit('Regenerate the asset manifest using python research/offline_manifest.py --write')
    print('Web cache',version,len(paths),'files',sum(p.stat().st_size for p in files),'bytes')
if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--write',action='store_true')
    check(parser.parse_args().write)
