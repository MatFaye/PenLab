"""Draw the recovered pen path and let a ready-made offline OCR model read the picture. Nothing is trained here.
   pip install rapidocr==3.10.1 onnxruntime opencv-python numpy      (model: PP-OCRv6 rec small, 21 MB, Apache-2.0)
   python read.py ../barrel/clips/D1.mp4 ...     needs D1.barrel.json from ../barrel/track.py
   python read.py --figure                       the Chinese strokes traced from the article figure
   Fixed rules, no answers: 12 drawing styles averaged; letter count from the sound is a hint, not a rule; tip 140 px below the frame."""
import json,subprocess,sys
from pathlib import Path
import cv2,numpy as np,onnxruntime as ort,rapidocr
HERE=Path(__file__).resolve().parent;STYLES=[(w,h,k) for w in (4,7) for h in (64,110) for k in (.8,1.,1.25)]
net=ort.InferenceSession(str(next((Path(rapidocr.__file__).parent/'models').glob('PP-OCRv6_rec*.onnx'))),providers=['CPUExecutionProvider'])
chars=['']+net.get_modelmeta().custom_metadata_map['character'].splitlines()+[' ']
def draw(S,w,h,k):
    S=[s*[k,1] for s in S];a=np.concatenate(S);lo=a.min(0);z=h/max(np.ptp(a[:,1]),1e-6);p=max(14,h//4)
    im=np.full((h+2*p,max(int(np.ptp(a[:,0])*z),h)+2*p),255,np.uint8)
    for s in S:cv2.polylines(im,[np.int32(((s-lo)*z+p)*8)],False,0,w,cv2.LINE_AA,3)
    return cv2.cvtColor(im,cv2.COLOR_GRAY2BGR)
def probs(S):
    out=[]
    for st in STYLES:
        im=draw(S,*st);x=cv2.resize(im,(max(48,round(im.shape[1]*48/im.shape[0])),48)).astype('f4')/127.5-1
        p=net.run(None,{net.get_inputs()[0].name:x.transpose(2,0,1)[None]})[0][0]
        if abs(p[0].sum()-1)>.02:p=np.exp(p-p.max(1,keepdims=True));p/=p.sum(1,keepdims=True)
        out.append(p)
    return out
def greedy(p):
    i=p.argmax(1);keep=[j for j in range(len(i)) if i[j] and (j==0 or i[j]!=i[j-1])];return ''.join(chars[i[j]] for j in keep),float(np.mean([p[j].max() for j in keep])) if keep else 0.
AZ=[[i for i,c in enumerate(chars) if c in (l,l.upper())] for l in 'abcdefghijklmnopqrstuvwxyz'];WORDS={1:list('abcdefghijklmnopqrstuvwxyz')}
for w in (HERE/'../../docs/model/words.txt').read_text().split():WORDS.setdefault(len(w),[]).append(w)
def ctc(p,ws):
    """Log probability of every word of one length, all at once."""
    L=len(ws[0]);q=np.stack([p[:,a].sum(1) for a in AZ],1)+1e-7;b=p[:,0]+1e-7;X=np.array([[ord(c)-97 for c in w] for w in ws])
    same=np.c_[np.zeros(len(ws),bool),X[:,1:]==X[:,:-1]];B=np.zeros((len(ws),L+1));N=np.zeros_like(B);B[:,0]=1;lg=np.zeros(len(ws))
    for t in range(len(p)):
        M=np.zeros_like(N);M[:,1:]=q[t][X]*(N[:,1:]+B[:,:-1]+np.where(same,0,N[:,:-1]));B=b[t]*(B+N);N=M;z=B.sum(1)+N.sum(1)+1e-300;B/=z[:,None];N/=z[:,None];lg+=np.log(z)
    return lg+np.log(B[:,L]+N[:,L]+1e-300)
def rank(P,count,top=5,cost=1.5):
    """Best words near the counted length. A wrong cut changes the count by one, so nearby lengths stay in play."""
    out=[]
    for L in range(max(1,count-2),count+3):
        ws=WORDS.get(L)
        if ws:v=np.mean([ctc(p,ws) for p in P],0)-cost*abs(L-count);out+=[(v[i],ws[i]) for i in np.argsort(-v)[:top]]
    return [w for _,w in sorted(out,reverse=True)[:top]]
def path(clip):
    js="const d=require('../barrel/decode.cjs'),m=require('../load_model.cjs')();d(m,process.argv[1]).then(r=>console.log(JSON.stringify(r.spans||[])))"
    spans=json.loads(subprocess.check_output(['node','-e',js,str(clip.resolve())],cwd=HERE).decode().splitlines()[-1]);b=json.loads(clip.with_suffix('.barrel.json').read_text());t=np.array(b['t']);S=[]
    for s,e in spans:
        ks=[k for k in np.nonzero((t>=s/30)&(t<=e/30))[0] if b['axis'][k]];s0=next(a for a,z in b['shots'] if a<=ks[len(ks)//2]<=z);P,A=b['point'],b['axis']
        K=(b['height']+140-P[s0][1])/A[s0][1];p=np.array([np.add(P[k],np.multiply(K,A[k])) for k in ks if k>=s0]);u=A[s0+3];g=np.arctan2(u[1],u[0])-np.pi/4
        S.append(p@np.array([[np.cos(g),np.sin(g)],[-np.sin(g),np.cos(g)]]).T)
    if len(b['shots'])>2:                                              # joined takes have no real spacing
        x=0
        for i,p in enumerate(S):q=p-p.min(0);q[:,1]-=np.ptp(q[:,1])/2;S[i]=q+[x,0];x+=np.ptp(q[:,0])+25
    elif len(S)>2:                                                     # level one continuous line
        c=np.array([p.mean(0) for p in S]);g=np.arctan(np.polyfit(c[:,0],c[:,1],1)[0]);S=[p@np.array([[np.cos(g),np.sin(g)],[-np.sin(g),np.cos(g)]]).T for p in S]
    return S
if __name__=='__main__':
    if '--figure' in sys.argv:
        F={k:[np.array(s,float) for s in v] for k,v in json.loads((HERE/'figure_strokes.json').read_text('utf8'))['strokes'].items()}
        def put(S,x0,x1,y0,y1):
            a=np.concatenate(S);lo,d=a.min(0),np.maximum(np.ptp(a,axis=0),1e-6);return [(s-lo)/d*[x1-x0,y1-y0]+[x0,y0] for s in S]
        C=[put(F['第'],0,100,0,100),put(F['一'],0,100,44,56),put(F['贝'],0,48,0,100)+put(F['才'],52,100,0,100),put(F['纟'],0,42,0,100)+put(F['又'],46,100,0,52)+put(F['工'],46,100,56,100)]
        S=[s+[118*i,0] for i,c in enumerate(C) for s in c];G=[greedy(p)[0] for p in probs(S)];print('figure',max(set(G),key=G.count),G.count(max(set(G),key=G.count)),'/',len(G));sys.exit()
    for f in map(Path,sys.argv[1:]):
        S=path(f);P=probs(S);free=max(map(greedy,P),key=lambda x:x[1]);print(f.name,'| free reading',free[0],'| with word list',', '.join(rank(P,len(S))));cv2.imwrite(str(f.with_suffix('.read.png')),draw(S,7,110,1.))
