/* Run on PRE-CROPPED, consented clips only. Optional --out directory stores
   ordered stroke arrays and full machine results by ordinal, without filenames. */
const fs=require('node:fs'),path=require('node:path'),{spawn,execFileSync}=require('node:child_process');
const {size}=require('./display.cjs');
const args=process.argv.slice(2);
const opt=name=>{const i=args.indexOf(name);if(i>=0)return args.splice(i,2)[1]};
const lang=opt('--lang')||'en',grouping=opt('--groups'),words=opt('--words'),out=opt('--out'),rotation=opt('--rotation'),depth=opt('--depth');
const files=args.map(f=>path.resolve(f)),folder=out?path.resolve(out):null;
if(!files.length||!['en','zh'].includes(lang))throw Error('node research/rod_bench.cjs [--lang en|zh] [--out dir] <pre-masked clips>');
if(folder)fs.mkdirSync(folder,{recursive:true});
process.chdir(__dirname);
for(const f of ['engine','rod','robust','hanzi','strict'])require('../docs/'+f+'.js');
const bytes=f=>fs.readFileSync('../docs/model/'+f);
const model=lang==='zh'?{reader:new PenStrokes.Reader(bytes('zh/hanzi.bin'),bytes('zh/words.txt').toString())}
  :{legacy:require('./load_model.cjs')(),robust:new PenRobust.Robust(bytes('robust.bin'))};
async function predict(file,opts){
  const [w,h]=size(file),tr=new PenRod.RodTracker(w,h),frame=Buffer.alloc(w*h*4),buf=new Uint8Array(w*h*2);
  const stream=spawn('ffmpeg',['-v','error','-threads','2','-i',file,'-t','30','-vf','fps=30,scale='+w+':'+h+':flags=bilinear','-threads','2','-pix_fmt','rgba','-f','rawvideo','-'],{stdio:['ignore','pipe','inherit']});
  const done=new Promise((ok,no)=>{stream.on('close',ok);stream.on('error',no)});
  let k=0;
  for await(const d of stream.stdout){
    for(let i=0;i<d.length;){
      const n=Math.min(d.length-i,frame.length-k);
      d.copy(frame,k,i,i+n);k+=n;i+=n;
      if(k===frame.length){
        tr.feed(PenRod.pack(frame,buf),tr.pts.length/30);k=0;
      }
    }
  }
  if(await done||k!==0)throw Error('decode');
  let db=null;
  try{
    const a=execFileSync('ffmpeg',['-v','error','-i',file,'-t','30','-vn','-ar','24000','-ac','1','-f','f32le','-'],{maxBuffer:4<<20,stdio:['ignore','pipe','ignore']});
    if(a.length)db=Pen.audiospans(new Float32Array(a.buffer,a.byteOffset,a.length/4),24000,0,tr.pts);
  }catch{}
  const clip={w,h,rows:tr.pts,db};
  return {...await PenStrict.run(model,clip,opts),clip,opts};
}
(async()=>{
  for(const [i,file] of files.entries()){
    const id=String(i+1).padStart(3,'0');
    try{
      const r=await predict(file,{lang,grouping,words,rotation,depth});
      if(folder){
        for(const [key,value] of [['strokes',r.strokes],['rod',r]])fs.writeFileSync(path.join(folder,id+'-'+key+'.json'),JSON.stringify(value)+'\n');
      }
      const {raw,candidates,counts,words:groups,gate,frames,coverage,depth:dist}=r;
      console.log(JSON.stringify({id,frames,coverage,depth:dist,shots:r.shots.length,gate,counts,words:groups,raw,candidates}));
    }catch(e){console.log(JSON.stringify({id,error:e.message}));process.exitCode=1}
  }
})().catch(e=>{console.error(e);process.exitCode=1});
