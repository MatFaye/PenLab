"""Turn the public camera clips into the real task: barrel and hand only.
   Everything below one fixed line is removed. The line never moves, so it cannot reveal the tip.
   git clone https://github.com/riri-y/unwritten-benchmark ; python make_clips.py unwritten-benchmark out/
   Answers are public. Use these for diagnosis, never as a blind score."""
import subprocess,sys
from pathlib import Path
CLIPS={'D1':('standard: above/above',470),'D2':('cursive: above/above',405),'D3':('live: above/above-1',454),
       'L1':('standard: letter a/a-1',498),'L2':('cursive: letter a/a-2c',432),'L3':('retrace letter: a/a-3r',430)}
src,out=Path(sys.argv[1])/'samples',Path(sys.argv[2]);out.mkdir(parents=True,exist_ok=True)
for name,(clip,line) in CLIPS.items():
    # 1080x1920 restores the display shape of the two 640x480 files with SAR 27:64.
    subprocess.run(['ffmpeg','-v','error','-y','-i',str(src/f'{clip}.mp4'),'-vf',f'scale=1080:1920:flags=bicubic,setsar=1,crop=1080:{2*line}:0:0',
        '-map_metadata','-1','-c:v','libx264','-crf','14','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k',str(out/f'{name}.mp4')],check=True)
    print(name,line,'/ 960')
