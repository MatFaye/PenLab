"""Log-count prior in the exact order of model/words.txt. Requires Norvig count_1w.txt."""
from pathlib import Path
import math,hashlib,sys
f=Path(sys.argv[1])
assert hashlib.sha256(f.read_bytes()).hexdigest()=='51df159fd3de12b20e403c108f526e96dbd723d9cabdd5f17955cdc16059e690'
counts={s:int(n) for s,n in (u.split() for u in f.read_text().splitlines())}
model=Path(__file__).resolve().parent/'../docs'/'model'
words=(model/'words.txt').read_text().split()
(model/'freq.bin').write_bytes(bytes(round(16*max(0,min(12,math.log(max(1,counts.get(w,0))/100000)))) for w in words))
