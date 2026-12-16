"""Pack stroke medians and word frequencies into one small offline file.
   npm pack hanzi-writer-data@2.0.1 ; pip download jieba==0.42.1 --no-deps --no-binary :all:
   python build.py <hanzi-writer-data/package> <jieba/dict.txt> [characters=4000]"""
import json,math,re,struct,sys
from pathlib import Path
import numpy as np
src,dic=Path(sys.argv[1]),Path(sys.argv[2]);limit=int(sys.argv[3]) if len(sys.argv)>3 else 4000
here=Path(__file__).resolve().parent;P=8
def resample(p):
    p=np.asarray(p,float);d=np.r_[0,np.hypot(*np.diff(p,axis=0).T)].cumsum()
    return np.c_[[np.interp(np.linspace(0,d[-1],P),d,c) for c in p.T]].T
freq={};words=[]
for line in dic.read_text('utf8').splitlines():
    w,n,*_=line.split(' ');n=int(n)
    if not re.fullmatch('[一-鿿]+',w):continue
    for c in w:freq[c]=freq.get(c,0)+n
    if 2<=len(w)<=4 and n>=20:words.append((w,n))
have=[c for c in freq if (src/f'{c}.json').exists()]
keep=sorted(have,key=lambda c:-freq[c])[:limit];ok=set(keep);top=math.log(freq[keep[0]]+1)
out=bytearray(struct.pack('<4sHH',b'PLS1',len(keep),P))
for c in keep:
    m=[resample(s) for s in json.loads((src/f'{c}.json').read_text('utf8'))['medians']]
    a=np.concatenate(m);lo=a.min(0);size=max(np.ptp(a,axis=0).max(),1)
    out+=struct.pack('<HBB',ord(c),len(m),round(255*math.log(freq[c]+1)/top))
    for s in m:
        q=(s-lo)/size;q[:,1]=(np.ptp(a[:,1])/size)-q[:,1]        # y grows downwards, as in video
        out+=np.clip(np.round(q*255),0,255).astype('u1').tobytes()
(here/'hanzi.bin').write_bytes(out)
words=sorted([(w,n) for w,n in words if set(w)<=ok],key=lambda x:(-x[1],x[0]))[:60000]
(here/'words.txt').write_text(''.join(f'{w} {round(10*math.log(n))}\n' for w,n in words),'utf8')
print(len(keep),'characters',len(out),'bytes;',len(words),'words')
