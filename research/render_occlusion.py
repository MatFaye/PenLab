"""Simulate a visible pen barrel with a completely occluded tip. No sound or text.
Usage: python render_occlusion.py /tmp/pen-occlusion dev
Generate only the first two words per writer, one lowercase and one uppercase.
"""
import json, math, sys, subprocess
from pathlib import Path
from PIL import Image, ImageDraw
import numpy as np

def render(path, i, xy, distances=(70,140)):
    pts = np.array(xy)
    pts -= (pts.max(0)+pts.min(0))/2
    pts *= min(1.,380/max(np.ptp(pts[:,0]),1),130/max(np.ptp(pts[:,1]),1))
    pts += [234,256]
    paper = Image.new('L',(1024,704),236)
    d = ImageDraw.Draw(paper)
    for y in range(28,704,44):
        d.line((0,y,1023,y),fill=204,width=2)
    proc = subprocess.Popen(['ffmpeg','-loglevel','error','-y','-f','rawvideo','-pix_fmt','gray','-s','1024x704',
        '-r','30','-i','-','-vf','scale=512:352:flags=area','-pix_fmt','yuv420p','-c:v','libx264','-threads','2',
        '-preset','veryfast','-crf','24','-g','30','-movflags','+faststart',str(path)],stdin=subprocess.PIPE)
    for k,(x,y) in enumerate(pts):
        # Slow rotation/scale change independent of stationary letters, no third-party images.
        a=.27+.075*math.sin(.053*k+i)+.035*math.cos(.023*k+.3*i)
        scale=1+.019*math.sin(.061*k+i*2)
        u,v=math.sin(a)*scale,-math.cos(a)*scale
        im=paper.copy(); draw=ImageDraw.Draw(im)
        def point(t,q=0):
            return (x+t*u-q*v,y+t*v+q*u)
        if k==0:
            marks=[dict(zip(('x','y'),map(round,point(t)))) for t in distances]
        def band(t1,t2,q1,q2,tone):
            draw.polygon([tuple(round(2*z) for z in point(t,q)) for t,q in
                          [(t1,q1),(t1,q2),(t2,q2),(t2,q1)]],fill=tone)
        # Only the shaft above 55 pixels is ever rendered.
        band(55,326,-12,12,83);band(55,326,-10,5,132);band(55,326,-7,-5,195)
        for t in distances:
            band(t-6,t+6,-12,12,24);band(t-4,t-2,-12,12,173)
        band(sum(distances)/2-8,sum(distances)/2+8,-8,-3,33);band(174,179,-12,12,68)
        proc.stdin.write(im.tobytes())
    proc.stdin.close()
    if proc.wait():raise RuntimeError(path)
    return marks,pts.tolist()

if __name__=='__main__':
    dest=Path(sys.argv[1]).resolve()
    split=sys.argv[2]
    assert split in ('dev','test')
    dest.mkdir(parents=True,exist_ok=True)
    with open('word-traces.ndjson') as inputs, (dest/(split+'.jsonl')).open('w') as f:
        for i,line in enumerate(inputs):
            if (i<100)!=(split=='dev') or i%10>=2:continue
            writer,word,pts=json.loads(line)
            name=f'clip{i:03}.mp4'
            marks,truth=render(dest/name,i,pts)
            print(json.dumps(dict(name=name,writer=writer,label=word,marks=marks,truth=truth)),file=f,flush=True)
