/* Blind prediction process. Arguments: directory containing ONLY anonymized MP4s,
   optional path to a comparison engine. No word, writer, length, timing or marker inputs. */
const fs=require('node:fs'),path=require('node:path'),{spawn,execFileSync}=require('node:child_process'),
  crypto=require('node:crypto'),assert=require('node:assert/strict');
const dir=path.resolve(process.argv[2]);
process.chdir(__dirname);
const sha=data=>crypto.createHash('sha256').update(data).digest('hex');
for(const line of fs.readFileSync('final.sha256','utf8').trim().split('\n')){
  const [digest,file]=line.split('  ');
  assert.equal(sha(fs.readFileSync(file)),digest,file);
}
const engine=process.argv[3]||'../docs/engine.js',fingerprint=sha(fs.readFileSync(engine));require(engine);
const model=require('./load_model.cjs')();
async function predict(name){
  const file=path.join(dir,name),w=512,h=352;
  const dim=execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height,r_frame_rate','-of','csv=p=0',file],{encoding:'utf8'}).trim();
  assert.equal(dim,'512,352,30/1');
  const tr=new Pen.Track(w,h),frame=Buffer.alloc(w*h);
  const film=spawn('ffmpeg',['-v','error','-threads','1','-i',file,'-threads','1','-pix_fmt','gray','-f','rawvideo','-'],{stdio:['ignore','pipe','inherit']});
  const done=new Promise(resolve=>film.on('close',resolve));let offset=0,n=0;
  for await(const data of film.stdout)for(let j=0;j<data.length;){
    const count=Math.min(frame.length-offset,data.length-j);data.copy(frame,offset,j,j+count);offset+=count;j+=count;
    if(offset===frame.length){tr.feed(frame,n++/30);offset=0}
  }
  assert.equal(await done,0);assert.equal(offset,0);assert(n>6&&n<=900);
  const out=await Pen.infer(model,tr.pts,null,{rotation:'auto'});
  const base=out.classifier==='compact'?await Pen.infer(model,tr.pts,null,{rotation:'auto',compact:false}):out;
  return {classifier:out.classifier||'standard',standard:base.candidates,id:name,sha256:sha(fs.readFileSync(file)),engine:fingerprint,n,kind:tr.pts[0].kind||'legacy',
    parts:out.spans.length,raw:out.raw,top:out.candidates,reason:out.quality?.reason||''};
}
(async()=>{
  const list=fs.readdirSync(dir).sort();
  assert(list.length&&list.every(name=>/^[0-9a-f]{16}\.mp4$/.test(name)));
  const shard=Number(process.env.PART||0),count=Number(process.env.PARTS||1);
  for(const name of list.filter((_,i)=>i%count===shard))console.log(JSON.stringify(await predict(name)));
})().catch(e=>{console.error(e);process.exitCode=1});
