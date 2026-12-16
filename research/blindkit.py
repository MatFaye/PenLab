#!/usr/bin/env python3
"""PenLab 盲测工具。只需 Python 3 和 ffmpeg。
  prepare  私有登记表 -> public/（匿名视频 + 只有 ID 的清单）与 private/（答案，勿上传）
  lock     锁定某个系统的预测（锁后不可改）
  score    三个系统都锁定后才判分；中英文、单词、短句分开报
登记表列：file,answer,lang(en/zh),unit(word/phrase),writer,pen,camera,consent(yes)
预测表列：id,prediction,seconds   弃答时 prediction 留空
"""
import argparse,csv,hashlib,json,re,secrets,statistics as st,subprocess,sys,time,unicodedata
from pathlib import Path
SYSTEMS=('v53','offline_new','astra_native')
# 已公开答案或开发看过的片，按解码后画面内容比对（改名、换封装也能认出）
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def vhash(p):
    r=subprocess.run(['ffmpeg','-v','error','-i',str(p),'-map','0:v:0','-vf','scale=64:64,fps=5','-pix_fmt','gray','-f','md5','-'],capture_output=True,text=True)
    if r.returncode:sys.exit(f'无法读取视频 {p}: {r.stderr[:200]}')
    return r.stdout.strip()
def rows(p):
    with open(p,encoding='utf-8-sig',newline='') as f:return list(csv.DictReader(f))
def prepare(a):
    out=Path(a.out);pub,pri=out/'public',out/'private'
    if pub.exists() or pri.exists():sys.exit('输出目录已有内容，换一个目录。')
    R=rows(a.intake);seen={vhash(p) for p in a.seen};bad=[]
    for n,r in enumerate(R,2):
        if r['consent'].strip().lower()!='yes':bad.append(f'第{n}行：没有书写者授权')
        if r['lang'] not in('en','zh') or r['unit'] not in('word','phrase'):bad.append(f'第{n}行：lang/unit 填写有误')
        if not r['answer'].strip():bad.append(f'第{n}行：答案为空')
        src=Path(a.intake).parent/r['file']
        if not src.exists():bad.append(f'第{n}行：找不到 {r["file"]}')
        elif vhash(src) in seen:bad.append(f'第{n}行：{r["file"]} 是开发看过的片，只能做诊断')
    if bad:sys.exit('\n'.join(bad))
    pub.mkdir(parents=True);(pri/'check').mkdir(parents=True);secrets.SystemRandom().shuffle(R);ans=[]
    for r in R:
        i='B'+secrets.token_hex(4);dst=pub/f'{i}.mp4'
        # 去掉元数据，按显示比例转成方形像素，保留原声
        subprocess.run(['ffmpeg','-v','error','-i',str(Path(a.intake).parent/r['file']),'-map','0:v:0','-map','0:a:0?','-map_metadata','-1','-map_chapters','-1',
          '-vf',"scale='trunc(iw*max(sar,1)/2)*2':'trunc(ih*max(1/sar,1)/2)*2',setsar=1",'-c:v','libx264','-crf','16','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k',str(dst)],check=True)
        subprocess.run(['ffmpeg','-v','error','-i',str(dst),'-vf','fps=2,scale=240:-2,tile=6x5','-frames:v','1',str(pri/'check'/f'{i}.jpg')],check=True)
        ans.append({'id':i,**{k:r[k] for k in('answer','lang','unit','writer','pen','camera')},'source':r['file'],'sha256':sha(dst)})
    with open(pub/'manifest.csv','w',newline='',encoding='utf-8') as f:
        w=csv.writer(f);w.writerow(['id','video']);[w.writerow([x['id'],x['id']+'.mp4']) for x in sorted(ans,key=lambda x:x['id'])]
    (pri/'answers.json').write_text(json.dumps({'salt':secrets.token_hex(16),'clips':ans},ensure_ascii=False,indent=1),encoding='utf-8')
    print(f'{len(ans)} 条。答案指纹（可公开，用来证明答案没改过）：{sha(pri/"answers.json")}\n发出前请逐张看 private/check/，确认没有露出笔尖和字迹。')
def load(d):return json.loads((Path(d)/'private/answers.json').read_text(encoding='utf-8'))['clips']
def lock(a):
    d=Path(a.dir)/'private';f=d/f'pred_{a.system}.csv';L=d/'locks.json';locks=json.loads(L.read_text()) if L.exists() else {}
    if a.system in locks:sys.exit('该系统已锁定，不能改。')
    P=rows(a.predictions);ids=[p['id'] for p in P];need={c['id'] for c in load(a.dir)}
    if len(ids)!=len(set(ids)) or set(ids)!=need:sys.exit(f'ID 不完整或重复：缺 {len(need-set(ids))}，多 {len(set(ids)-need)}，重复 {len(ids)-len(set(ids))}')
    for p in P:
        if float(p['seconds'])<0:sys.exit('耗时不能为负')
    f.write_bytes(Path(a.predictions).read_bytes());locks[a.system]={'sha256':sha(f),'locked_at':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime())};L.write_text(json.dumps(locks,indent=1));print('已锁定',a.system,locks[a.system])
def norm(s,lang):
    s=unicodedata.normalize('NFKC',s).lower();s=''.join(c if unicodedata.category(c)[0] in 'LNM' else ' ' for c in s);return re.sub(r'\s+','' if lang=='zh' else ' ',s).strip()
def dist(a,b):
    p=list(range(len(b)+1))
    for i,x in enumerate(a,1):
        q=[i]
        for j,y in enumerate(b,1):q.append(min(p[j]+1,q[-1]+1,p[j-1]+(x!=y)))
        p=q
    return p[-1]
def score(a):
    d=Path(a.dir)/'private';L=json.loads((d/'locks.json').read_text()) if (d/'locks.json').exists() else {};miss=[s for s in SYSTEMS if s not in L]
    if miss:sys.exit('还没锁定，拒绝判分：'+', '.join(miss))
    C=load(a.dir);ok={}
    for s in SYSTEMS:
        f=d/f'pred_{s}.csv'
        if sha(f)!=L[s]['sha256']:sys.exit(f'{s} 的预测在锁定后被改过，拒绝判分')
        ok[s]={p['id']:p for p in rows(f)}
    for lang,unit in sorted({(c['lang'],c['unit']) for c in C}):
        G=[c for c in C if (c['lang'],c['unit'])==(lang,unit)];print(f'\n## {lang} / {unit}（{len(G)} 条）\n| 系统 | 首选全对 | CER | 弃答 | 耗时中位/P90（秒） |\n|---|---|---|---|---|');hit={}
        for s in SYSTEMS:
            h=[];e=n=ab=0;T=[]
            for c in G:
                p=ok[s][c['id']];t=norm(c['answer'],lang);y=norm(p['prediction'],lang);ab+=not y;h.append(bool(y) and y==t);e+=dist(t,y);n+=len(t);T.append(float(p['seconds']))
            hit[s]=h;T.sort();print(f'| {s} | {sum(h)}/{len(G)} | {e/n:.1%} | {ab}/{len(G)} | {st.median(T):.1f} / {T[min(len(T)-1,int(.9*len(T)))]:.1f} |')
        w=sum(x and not y for x,y in zip(hit['offline_new'],hit['astra_native']));l=sum(y and not x for x,y in zip(hit['offline_new'],hit['astra_native']))
        print(f'纯离线新版对原生 Astra：只有离线对 {w} 条，只有原生对 {l} 条 → {"未输" if w>=l else "输"}')
    print('\n弃答计入“首选全对”的分母，CER 按整段漏写算。')
if __name__=='__main__':
    P=argparse.ArgumentParser(description=__doc__,formatter_class=argparse.RawDescriptionHelpFormatter);S=P.add_subparsers(required=True)
    p=S.add_parser('prepare');p.add_argument('intake');p.add_argument('out');p.add_argument('--seen',nargs='*',default=[]);p.set_defaults(f=prepare)
    p=S.add_parser('lock');p.add_argument('dir');p.add_argument('system',choices=SYSTEMS);p.add_argument('predictions');p.set_defaults(f=lock)
    p=S.add_parser('score');p.add_argument('dir');p.set_defaults(f=score);a=P.parse_args();a.f(a)
