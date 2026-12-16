"""第二种跟踪器：浅色笔、深色背景。直接拟合笔杆的两条边线（亚像素）和笔帽端点，不依赖笔身花纹，跟丢后能自己恢复。
只用手以上、两侧都是深色的那一截；裁切固定，不含笔尖、影子和纸面。

python edges.py 原片 --crop 宽 高 x y --out clip.edges.json
每帧输出：cap 笔帽端点，axis 朝笔帽的方向，w 笔杆宽度，taper 宽度沿轴的变化，sg 两条边线的残差（像素），坐标都在原画面里。"""
import argparse,cv2,numpy as np,subprocess,json
PASS=['-fps_mode','passthrough'] if b'fps_mode' in subprocess.run(['ffmpeg','-hide_banner','-h','long'],capture_output=True).stdout else ['-vsync','passthrough']      # 旧版 ffmpeg 没有 fps_mode
_p=argparse.ArgumentParser(description=__doc__,formatter_class=argparse.RawDescriptionHelpFormatter);_p.add_argument('clip');_p.add_argument('--crop',type=int,nargs=4,required=True);_p.add_argument('--out',required=True);_a=_p.parse_args()
V=_a.clip;W,H,X0,Y0=_a.crop
pts=[float(x.split(',')[0]) for x in subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','frame=best_effort_timestamp_time','-of','csv=p=0',V]).decode().split()]
p=subprocess.Popen(['ffmpeg','-v','error','-i',V,'-vf',f'crop={W}:{H}:{X0}:{Y0}',*PASS,'-f','rawvideo','-pix_fmt','bgr24','-'],stdout=subprocess.PIPE)
def rob(x,y,w0=None,it=25,fl=.05):
    X=np.c_[np.ones(len(x)),x];w=np.ones(len(x));z=np.array([np.median(y),0.])
    for _ in range(it):
        d=abs(y-X@z);s=max(fl,1.48*np.median(d));w=1/(1+(d/(2.*s))**2)**2;z=np.linalg.lstsq(X*w[:,None]**.5,y*w**.5,rcond=None)[0]
    d=abs(y-X@z);return z,1.48*np.median(d),int((w>.3).sum())
R=[];HW=44;st=.25;sv=np.arange(-HW,HW+.01,st);C0=len(sv)//2
for k in range(len(pts)):
    raw=p.stdout.read(W*H*3)
    if len(raw)<W*H*3:break
    F=np.frombuffer(raw,np.uint8).reshape(H,W,3);f=F.astype('f4');B,G_,Rd=f[...,0],f[...,1],f[...,2];wh=np.clip(B-1.2*np.clip(Rd-B,0,None),0,255);lum=f.max(2)
    m=(wh>125).astype(np.uint8);m=cv2.morphologyEx(m,cv2.MORPH_OPEN,np.ones((11,11)));m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((9,9)));n,l,s_,c_=cv2.connectedComponentsWithStats(m);best=None
    for i in range(1,n):
        if s_[i,4]<2500:continue
        ys,xs=np.nonzero(l==i);c=np.array([xs.mean(),ys.mean()]);w,v=np.linalg.eigh(np.cov(np.c_[xs,ys].T))
        if np.sqrt(w[1]/w[0])>2.2 and (best is None or s_[i,4]>best[0]):best=(s_[i,4],c,v[:,1],(np.c_[xs,ys]-c)@v[:,1])
    r=dict(t=pts[k],ok=False);R.append(r)
    if not best:continue
    _,c,a,pr=best
    if a[1]>0:a=-a;pr=-pr
    top=np.percentile(pr,99.8);c=c+top*a;good=True                          # c≈笔帽
    for it in range(4):
        nn=np.array([-a[1],a[0]]);d=np.arange(34,260,2.);P=c-d[:,None]*a;q=P[:,None]+sv[None,:,None]*nn
        q1,q2=q[...,0].astype('f4'),q[...,1].astype('f4');ins=((q1>1)&(q1<W-2)&(q2>1)&(q2<H-2)).all(1);g=cv2.remap(G_,q1,q2,1);o=cv2.remap(lum,q1,q2,1)
        half=23;mid=np.percentile(g[:,C0-40:C0+41],75,axis=1);E=[]
        for j,sg in ((0,-1),(1,1)):
            out=(o[:,:24] if j==0 else o[:,-24:]).max(1);use=ins&(out<95)       # 外侧 6 px 是深色才用
            x=[];y=[]
            for i in np.nonzero(use)[0]:
                row=g[i][::1 if j==0 else -1][:C0];bg=np.median(row[:24]);lv=bg+.45*(mid[i]-bg);b=np.nonzero((row[:-1]<lv)&(row[1:]>=lv))[0]
                if not len(b):continue
                b=b[0];u=b+(lv-row[b])/(row[b+1]-row[b]+1e-6);x.append(d[i]);y.append(-HW+u*st if j==0 else HW-u*st)
            if len(x)<14:good=False;break
            E.append((*rob(np.array(x),np.array(y)),min(x),max(x)))
        if not good:break
        z0,z1=E[0][0],E[1][0];mc=(z0+z1)/2;c=c+mc[0]*nn;a=a-mc[1]*nn;a/=np.linalg.norm(a)
    if not good:continue
    nn=np.array([-a[1],a[0]]);wd=z1[0]-z0[0];S=np.arange(-30,30,.25);tp=[]
    for of in np.linspace(-.3,.3,13)*wd:
        q=c+of*nn+S[:,None]*a;g=cv2.remap(G_,q[None,:,0].astype('f4'),q[None,:,1].astype('f4'),1,borderMode=cv2.BORDER_REPLICATE)[0];bg=np.median(g[-20:]);lv=bg+.45*(np.median(g[:30])-bg);b=np.nonzero((g[:-1]>=lv)&(g[1:]<lv))[0];tp.append((of,S[b[-1]]+.25*(g[b[-1]]-lv)/(g[b[-1]]-g[b[-1]+1]) if len(b) else np.nan))
    tp=np.array(tp);o=np.isfinite(tp[:,1])
    if o.sum()<9:continue
    z=np.polyfit(tp[o,0],tp[o,1],2);cap=c+z[2]*a
    r.update(ok=True,cap=(cap+[X0,Y0]).tolist(),axis=a.tolist(),e0=[float(x) for x in z0-mc],e1=[float(x) for x in z1-mc],c=(c+[X0,Y0]).tolist(),w=float(wd),taper=float(-(z1[1]-z0[1])),sg=[float(E[0][1]),float(E[1][1])],n=[E[0][2],E[1][2]],span=[float(max(E[0][3],E[1][3])),float(min(E[0][4],E[1][4]))])
json.dump(R,open(_a.out,'w'));ok=np.array([r['ok'] for r in R]);t=np.array([r['t'] for r in R]);print(len(R),'帧，量到',ok.sum());d=np.diff(np.r_[0,ok,0].astype(int));print('连续段',[(round(float(t[a]),1),round(float(t[b-1]),1)) for a,b in zip(np.nonzero(d==1)[0],np.nonzero(d==-1)[0])])
K=[r for r in R if r['ok']];w=np.array([r['w'] for r in K]);tp=np.array([r['taper'] for r in K]);sg=np.array([r['sg'] for r in K]);print('宽度',np.percentile(w,[2,50,98]).round(2),'taper',np.percentile(tp,[5,50,95]).round(4),'残差',np.median(sg,0).round(2),'宽度二阶差',np.median(abs(np.diff(w,2))).round(3),'taper二阶差',np.median(abs(np.diff(tp,2))).round(4),'帽端二阶差',np.median(abs(np.diff([r['cap'] for r in K],2,axis=0)),0).round(2))
