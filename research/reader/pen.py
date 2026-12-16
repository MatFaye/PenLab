#!/usr/bin/env python3
"""看笔杆猜字的工具箱。工具只负责量和画，判断由看图的模型来做。步骤和判断标准见同目录 SKILL.md。

  python pen.py peek   视频 工作目录                     模糊缩略图，用来定裁切框，不会看清字
  python pen.py crop   视频 工作目录 --box 宽 高 x y      固定裁切，去掉纸面，给出核对图
  python pen.py track  工作目录                          几种跟踪器依次试，自检不过就换下一种
  python pen.py signal 工作目录                          所有信号画在一条时间轴上，并建议怎么切词
  python pen.py draw   工作目录 --words 起-止 ...         每个词画成按时间上色的笔画图
  python pen.py zoom   工作目录 --span 起-止              放大一两个字母，带时间标记
  python pen.py lock   工作目录 --text "..." [--hint ..] [--seen ..] [--guess ..]   锁定预测，之后才能开答案
  python pen.py score  工作目录 --answer "..."            锁定后判分

需要 ffmpeg、numpy、scipy、opencv-python-headless、matplotlib。全部在本机运行，视频不上传。"""
import argparse,hashlib,json,re,subprocess,sys,time
from pathlib import Path
import numpy as np
HERE=Path(__file__).resolve().parent;BAR=HERE if (HERE/'edges.py').exists() else HERE.parent/'barrel';sys.path.insert(0,str(BAR))
FF=['ffmpeg','-v','error','-y']
def sh(*a):subprocess.run([str(x) for x in a],check=True)
def load(d,n):return json.loads((d/n).read_text('utf8'))
def save(d,n,o):(d/n).write_text(json.dumps(o,ensure_ascii=False,indent=1),'utf8')
def span(s):
    m=re.fullmatch(r'([\d.]+)-([\d.]+)',s)
    if not m or float(m[2])<=float(m[1]):raise argparse.ArgumentTypeError('写成 起-止，例如 4.4-7.8')
    return float(m[1]),float(m[2])
def meta(v):
    o=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=width,height:format=duration','-of','json',str(v)]));s=o['streams'][0];return s['width'],s['height'],float(o['format']['duration'])
def peek(a):
    a.dir.mkdir(parents=True,exist_ok=True);w,h,T=meta(a.video);n=16;sh(*FF,'-i',a.video,'-vf',f'fps={n/T:.5f},scale=300:-2,gblur=sigma=1.2,tile=4x4:padding=4',  '-frames:v','1',a.dir/'peek.jpg')
    print(f'画面 {w}×{h}，{T:.1f} 秒。看 {a.dir}/peek.jpg：找出笔杆在哪、纸面从哪一行开始。\n缩略图里 1 像素 = 原画面 {w/300:.2f} 像素。裁切框要装下整个笔杆的活动范围，下边停在纸面之上。')
def crop(a):
    W,H,X,Y=a.box;w,h,T=meta(a.video)
    if X<0 or Y<0 or X+W>w or Y+H>h:sys.exit(f'裁切框超出画面 {w}×{h}')
    sh(*FF,'-i',a.video,'-vf',f'fps={12/T:.5f},crop={W}:{H}:{X}:{Y},scale=480:-2,tile=4x3:padding=4','-frames:v','1',a.dir/'crop.jpg')
    sh(*FF,'-i',a.video,'-vn','-ac','1','-ar','44100','-c:a','pcm_s16le',a.dir/'sound.wav')
    save(a.dir,'job.json',dict(video=str(Path(a.video).resolve()),box=a.box,size=[w,h],seconds=T,sha256=hashlib.sha256(Path(a.video).read_bytes()).hexdigest()))
    print(f'看 {a.dir}/crop.jpg：笔帽要一直在框里，纸面、笔尖和字都不能出现。有就重新裁，裁好之前不要看原画面。')
def check(rows,words=None):
    """只看测量本身，不看像不像词。返回 (合格, 说明, 指标)"""
    t=np.array([r['t'] for r in rows]);ok=np.array([r['ok'] for r in rows]);inside=np.zeros(len(t),bool)
    if words:
        for s,e in words:inside|=(t>=s)&(t<=e)
    elif ok.any():inside[np.argmax(ok):len(ok)-np.argmax(ok[::-1])]=True
    if not inside.any():return False,['没有量到笔'],dict(cover=0,gap=9,jump=9,edge=9)
    th=np.unwrap([np.arctan2(r['axis'][1],r['axis'][0]) for r in rows if r['ok']]);g=[r for r in rows if r['ok']];sg=[max(r['sg']) for r in g if r.get('sg')]
    run=longest=0
    for k in np.nonzero(inside)[0]:
        run=0 if ok[k] else run+1;longest=max(longest,run)
    m=dict(cover=float(ok[inside].mean()),gap=float(longest*np.median(np.diff(t))),jump=float(np.degrees(np.median(abs(np.diff(th,2))))) if len(th)>2 else 9,edge=float(np.median(sg)) if sg else None);why=[]
    if words and m['cover']<.9:why.append('写字时跟丢超过一成')
    if not words and m['cover']<.6:why.append('跟丢太多')
    if words and m['gap']>.2:why.append('连续丢失超过 0.2 秒')
    if m['jump']>1.2:why.append('笔杆方向逐帧乱跳')
    if m['edge'] is not None and m['edge']>1.2:why.append('边线不准')
    return not why,why,m
def edges(a,J):
    r=subprocess.run([sys.executable,str(BAR/'edges.py'),J['video'],'--crop',*map(str,J['box']),'--out',str(a.dir/'edges.json')],capture_output=True,text=True)
    return load(a.dir,'edges.json') if (a.dir/'edges.json').exists() else []
def flow(a,J):
    W,H,X,Y=J['box'];f=a.dir/'flow.mp4';sh(*FF,'-i',J['video'],'-vf',f'fps=30,crop={W}:{H}:{X}:{Y},scale=1080:-2:flags=lanczos','-an','-c:v','libx264','-crf','12','-preset','veryfast','-pix_fmt','yuv420p',f)
    r=subprocess.run([sys.executable,str(BAR/'track.py'),str(f)],capture_output=True,text=True)
    if r.returncode:return []
    b=load(a.dir,'flow.barrel.json');k=W/1080;return [dict(t=t,ok=p is not None and x is not None,cap=[p[0]*k+X,p[1]*k+Y] if p else None,axis=(np.array(x)/np.linalg.norm(x)*(-1 if x[1]>0 else 1)).tolist() if x else None) for t,p,x in zip(b['t'],b['point'],b['axis'])]
def track(a):
    J=load(a.dir,'job.json');R=[]
    for n,f in (('边线拟合',edges),('通用光流',flow)):                                      # 先试浅色笔，再试有花纹的笔
        rows=f(a,J);good,why,m=check(rows) if rows else (False,['没有跑起来'],dict(cover=0,gap=9,jump=9,edge=None));R.append((n,good));print(f"{n}：{'合格' if good else '不合格，'+'、'.join(why)}｜覆盖 {m['cover']:.0%}，方向抖动 {m['jump']:.2f}°"+(f"，边线残差 {m['edge']:.2f} px" if m['edge'] else ''))
        if good:save(a.dir,'track.json',dict(method=n,rows=rows));print('选用',n);overlay(a,J,rows,n=='边线拟合');return
    print('都不合格。不要硬往下读：先看 crop.jpg，换裁切框；还不行就请用户重拍（见 SKILL.md 的拍摄要求）。');sys.exit(2)
def overlay(a,J,rows,exact=True):
    import cv2
    W,H,X,Y=J['box'];k=np.linspace(0,len(rows)-1,400).astype(int);k=[i for i in k if rows[i]['ok']];k=[k[i] for i in np.linspace(0,len(k)-1,9).astype(int)];c=cv2.VideoCapture(J['video']);T=[]
    for i in k:
        c.set(cv2.CAP_PROP_POS_FRAMES,i) if exact else c.set(cv2.CAP_PROP_POS_MSEC,rows[i]['t']*1000);ok,F=c.read()
        if not ok:continue
        F=F[Y:Y+H,X:X+W].copy();p=np.array(rows[i]['cap'])-[X,Y];u=np.array(rows[i]['axis']);cv2.line(F,tuple(int(v) for v in p),tuple(int(v) for v in p-230*u),(0,0,255),2,cv2.LINE_AA);cv2.circle(F,tuple(int(v) for v in p),6,(0,255,0),2);cv2.putText(F,f"{rows[i]['t']:.1f}s",(8,26),0,.8,(0,255,255),2);T.append(cv2.resize(F,(480,round(480*H/W))))
    while len(T)%3:T.append(np.zeros_like(T[0]))
    cv2.imwrite(str(a.dir/'track.jpg'),np.vstack([np.hstack(T[i:i+3]) for i in range(0,len(T),3)]));print(f'看 {a.dir}/track.jpg：红线要压在笔杆中线上，绿圈在笔帽。叠图比上面的数字可靠。')
def rows_of(a):
    o=load(a.dir,'track.json');g=[r for r in o['rows'] if r['ok']];return o,g,np.array([r['t'] for r in g]),np.array([r['cap'] for r in g],float),np.array([r['axis'] for r in g],float)
def plt_():
    import matplotlib;matplotlib.use('Agg');import matplotlib.pyplot as p;return p
def signal(a):
    from scipy.io import wavfile
    from scipy.signal import butter,sosfiltfilt
    o,g,t,c,u=rows_of(a);al=np.array([r['t'] for r in o['rows']]);T=al[-1];P=plt_();f,x=plt_().subplots(4,1,figsize=(26,13),sharex=True)
    tip=c[:,0]-u[:,0]/np.where(abs(u[:,1])>.2,u[:,1],np.nan)*(c[:,1]-load(a.dir,'job.json')['size'][1])        # 轴线和画面底边的交点，看左右移动
    v=np.r_[0,np.hypot(*np.diff(c,axis=0).T)/np.maximum(np.diff(t),1e-3)];gap=np.r_[False,np.diff(t)>.12]
    for k,(y,n) in enumerate(((tip,'left-right'),(-c[:,1],'cap height'),(np.degrees(np.arctan2(-u[:,1],u[:,0])),'angle'))):
        q=y.copy();q[gap]=np.nan;x[k].plot(t,q,'.-',ms=2,lw=.8);x[k].set_ylabel(n);x[k].grid(alpha=.4);lo,hi=np.nanpercentile(q,[2,98]);x[k].set_ylim(lo-.15*(hi-lo),hi+.15*(hi-lo))
    sr,s=wavfile.read(a.dir/'sound.wav');s=sosfiltfilt(butter(4,[2000,12000],'band',fs=sr,output='sos'),s/32768);h=int(.005*sr);e=10*np.log10((s[:len(s)//h*h].reshape(-1,h)**2).mean(1)+1e-11);x[3].plot(np.arange(len(e))*.005,e,lw=.5);x[3].set_ylabel('sound');x[3].grid(alpha=.4);x[3].set_xticks(np.arange(0,T+.5,.5))
    # 建议切词：0.4 秒内笔帽净位移很大算挪手；挪手之间落定超过 0.4 秒算一项
    F=np.arange(0,T,1/30);C=np.array([np.interp(F,t,c[:,j]) for j in (0,1)]).T;miss=np.array([abs(t-z).min()>.12 for z in F]);d=np.array([np.hypot(*(C[min(len(F)-1,i+6)]-C[max(0,i-6)])) for i in range(len(F))]);th=max(60,4*np.median(d[~miss]));mv=(d>th)|miss;S=[];s0=None
    for i in range(len(F)+1):
        if i<len(F) and not mv[i]:s0=i if s0 is None else s0
        elif s0 is not None:
            if F[i-1]-F[s0]>.4:S.append((round(float(F[s0]),2),round(float(F[i-1]),2)))
            s0=None
    for s0,e0 in S:
        for k in range(4):x[k].axvspan(s0,e0,color='gold',alpha=.18)
    f.tight_layout();f.savefig(a.dir/'signal.png',dpi=62);save(a.dir,'words.json',S)
    print('建议的切法',' '.join(f'{p}-{q}' for p,q in S));print(f'看 {a.dir}/signal.png：黄色是建议的词。夹在两次大抬手之间的短段也可能是一个词；停着不动的悬停要去掉。不对就自己改，再传给 draw。')
def pose(a,words):
    o=load(a.dir,'track.json')
    if o['method']!='边线拟合':return None
    J=load(a.dir,'job.json');subprocess.run([sys.executable,str(BAR/'pose.py'),J['video'],str(a.dir/'edges.json'),'--crop',*map(str,J['box']),'--words',*[f'{s}-{e}' for s,e in words],'--width',str(J['size'][0]),'--out',str(a.dir/'pose.json')],check=True,capture_output=True);return load(a.dir,'pose.json')
def canvas(w,a0,a1,tilt,size,lab,lw):
    import cv2
    t=np.array(w['t']);m=(t>=a0)&(t<=a1);X=np.array(w['x']);U=np.array(w['up'])-tilt*(X-X.mean());X,U,L,t=X[m],U[m],np.array(w['lift'])[m],t[m];W,H=size;im=np.full((H,W,3),255,np.uint8)
    if len(t)<4:return im
    on=~L if (~L).sum()>3 else np.ones(len(t),bool);lo=np.array([X[on].min(),-U[on].max()]);hi=np.array([X[on].max(),-U[on].min()]);z=min((W-90)/max(hi[0]-lo[0],1),(H-90)/max(hi[1]-lo[1],1));P=(np.c_[X,-U]-lo)*z+45
    for k in range(len(t)-1):
        col=[int(v) for v in cv2.applyColorMap(np.uint8([[255*k//len(t)]]),cv2.COLORMAP_TURBO)[0,0]];p,q=(tuple(int(v*8) for v in P[j]) for j in (k,k+1))
        if L[k]:cv2.line(im,p,q,[int(178+.3*v) for v in col],2,cv2.LINE_AA,3)
        else:cv2.line(im,p,q,col,lw,cv2.LINE_AA,3)
    for k in range(0,len(t),lab):cv2.putText(im,f'{t[k]:.2f}'.lstrip('0'),tuple(int(v) for v in P[k]),0,.4,(70,70,70),1,cv2.LINE_AA)
    cv2.rectangle(im,(0,0),(W-1,H-1),(150,150,150),1);return im
def draw(a):
    import cv2
    words=a.words or load(a.dir,'words.json');good,why,m=check(load(a.dir,'track.json')['rows'],words);print('写字时的自检：'+('合格' if good else '不合格，'+'、'.join(why))+f"｜覆盖 {m['cover']:.0%}")
    save(a.dir,'words.json',words);w=pose(a,words)
    if w is None:sys.exit('这条用的是通用光流，没有印字可对齐，暂时画不出可靠的上下方向。请改拍浅色笔配深色背景，或用 ../render/read.py。')
    R=[]
    for i,x in enumerate(w):
        s=[];k=None
        for j,v in enumerate(x['lift']+[True]):
            if not v:k=j if k is None else k
            elif k is not None:
                if j-k>=4:s.append(f"{x['t'][k]:.2f}-{x['t'][j-1]:.2f}")
                k=None
        print(f"第 {i+1} 词 {x['start']}-{x['end']}s：{len(s)} 笔 ",' '.join(s));r=np.hstack([canvas(x,0,1e9,c,(620,330),8,5) for c in a.tilt]);cv2.putText(r,f"{i+1}: {x['start']}-{x['end']}s",(10,22),0,.6,(0,0,200),2);R.append(r)
    for n in range(0,len(R),4):cv2.imwrite(str(a.dir/f'draw{n//4+1}.png'),np.vstack(R[n:n+4]))
    print(f"看 {a.dir}/draw*.png：蓝到红是先后顺序，粗线落笔，细线抬笔，数字是秒。左右两列是不同倾角 {a.tilt}；横画应当水平，竖画应当竖直，按这个挑，不要按像不像词挑。")
def zoom(a):
    import cv2
    s,e=a.span;w=next((x for x in load(a.dir,'pose.json') if x['start']-.2<=s and e<=x['end']+.2),None)
    if not w:sys.exit('这个时间段不在 draw 用过的词里，先用 draw 重新切')
    cv2.imwrite(str(a.dir/'zoom.png'),np.hstack([canvas(w,s,e,c,(900,520),3,7) for c in a.tilt]));print(f'看 {a.dir}/zoom.png')
def lock(a):
    if (a.dir/'LOCK.json').exists():sys.exit('已经锁定过，不能改。要重来请换一个工作目录，并说明这条不再是盲测。')
    J=load(a.dir,'job.json');o=dict(clip_sha256=J['sha256'],prediction=a.text,hints=a.hint or '无',seen_by_eye=a.seen or '',filled_by_grammar=a.guess or '',locked_at=time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime()));save(a.dir,'LOCK.json',o);print('已锁定',o['locked_at'],'SHA-256',hashlib.sha256((a.dir/'LOCK.json').read_bytes()).hexdigest()[:16],'。公开仓库只写这个哈希。现在可以开答案了。')
def score(a):
    if not (a.dir/'LOCK.json').exists():sys.exit('还没锁定预测，不能判分')
    L=load(a.dir,'LOCK.json');n=lambda s:re.sub(r'[^\w一-鿿 ]','',s.lower()).split();p,q=n(L['prediction']),n(a.answer);x,y=' '.join(p),' '.join(q);D=list(range(len(y)+1))
    for i,c in enumerate(x,1):
        E=[i]
        for j,d in enumerate(y,1):E.append(min(D[j]+1,E[-1]+1,D[j-1]+(c!=d)))
        D=E
    hit=sum(u==v for u,v in zip(p,q)) if len(p)==len(q) else len(set(p)&set(q));print(f"整段{'全对' if p==q else '不全对'}｜词 {hit}/{len(q)}｜字符错误率 {D[-1]/max(1,len(y)):.0%}｜提示：{L['hints']}"+('' if L['hints']=='无' else '（不算完全盲测）'))
if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__,formatter_class=argparse.RawDescriptionHelpFormatter);s=p.add_subparsers(dest='cmd',required=True)
    for n,f in (('peek',peek),('crop',crop),('track',track),('signal',signal),('draw',draw),('zoom',zoom),('lock',lock),('score',score)):
        q=s.add_parser(n);q.set_defaults(run=f)
        if n in ('peek','crop'):q.add_argument('video')
        q.add_argument('dir',type=Path)
        if n=='crop':q.add_argument('--box',type=int,nargs=4,required=True)
        if n=='draw':q.add_argument('--words',type=span,nargs='+')
        if n in ('draw','zoom'):q.add_argument('--tilt',type=float,nargs='+',default=[.1,.35])
        if n=='zoom':q.add_argument('--span',type=span,required=True)
        if n=='lock':q.add_argument('--text',required=True);q.add_argument('--hint');q.add_argument('--seen');q.add_argument('--guess')
        if n=='score':q.add_argument('--answer',required=True)
    a=p.parse_args();a.run(a)
