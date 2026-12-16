/* Node 18+ and ffmpeg. Decode one grayscale frame at a time. No web service. */
const fs=require('node:fs'),{spawn,execFileSync}=require('node:child_process'),assert=require('node:assert/strict');
const {createInterface}=require('node:readline');
process.chdir(__dirname);require('./../docs/engine.js');
const model=require('./load_model.cjs')();
async function scoreVideo(file,check=false){
  const [W,H]=execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height','-of','csv=p=0',file],{encoding:'utf8'}).trim().split(',').map(Number);
  const scale=Math.min(1,576/Math.max(W,H)),w=Math.round(W*scale),h=Math.round(H*scale);
  const tr=new Pen.Track(w,h),chunk=Buffer.alloc(w*h);
  const proc=spawn('ffmpeg',['-loglevel','error','-i',file,'-t','30','-vf','fps=30,scale='+w+':'+h,'-pix_fmt','gray','-f','rawvideo','-'],{stdio:['ignore','pipe','inherit']});
  const done=new Promise(r=>proc.on('close',r));
  let offset=0,peak=0;
  for await (const data of proc.stdout){
    for(let j=0;j<data.length;){
      const count=Math.min(chunk.length-offset,data.length-j);
      data.copy(chunk,offset,j,j+count);j+=count;offset+=count;
      if(offset===chunk.length){tr.feed(chunk,tr.pts.length/30);offset=0;peak=Math.max(peak,process.memoryUsage().heapUsed)}
    }
  }
  assert.equal(await done,0);assert(tr.pts.length);
  let db=null;
  try{
    const raw=execFileSync('ffmpeg',['-loglevel','error','-i',file,'-t','30','-vn','-ar','24000','-ac','1','-f','f32le','-'],{maxBuffer:4*1024*1024,stdio:['ignore','pipe','ignore']});
    db=Pen.audiospans(new Float32Array(raw.buffer,raw.byteOffset,raw.length/4),24000,0,tr.pts);
  }catch{}
  const r=await Pen.infer(model,tr.pts,db,{rotation:'auto'});
  console.log(JSON.stringify({file,frames:tr.pts.length,peakHeap:peak,anchor:tr.pts[0],spans:r.spans,method:r.method,raw:r.raw,top5:r.candidates,quality:r.quality}));
  if(check) {
    assert.equal(r.candidates[0],'math');
    assert.equal(r.spans.length,4);
    const rev=await Pen.infer(model,[...tr.pts].reverse(),null,{rotation:'auto'});
    assert.notEqual(rev.candidates[0],r.candidates[0]);
    const blank=new Pen.Track(w,h);
    for(let i=0;i<900;i++)blank.feed(chunk,i/30);
    assert.equal((await Pen.infer(model,blank.pts,null)).candidates.length,0);
    const q=Pen.geometry([{x:10,y:15,q:.8,second:{x:15,y:5,q:.7}}],2);
    assert.deepEqual([q[0].x,q[0].y,q[0].q],[0,35,.7]);
    const cropped=await Pen.infer(model,tr.pts.slice(7,96),null,{rotation:'auto',count:1});
    assert.equal(cropped.candidates[0],'m');
    console.log('OK: simulation, reversed order, static control, two-point geometry, first letter');
  }
}
(async()=>{
  if(process.argv.includes('--uji')){
    let n=0,c=0;
    for await(const line of createInterface({input:fs.createReadStream('test-traces.ndjson')})){
      const [p,y]=JSON.parse(line);
      const z=model.score(p.map(([x,y])=>({x,y})));
      n++;c+=z.indexOf(Math.max(...z))===y;
    }
    assert.equal(n,2080);assert.equal(c,1849);console.log('UJI',c,n);
  }
  const files=process.argv.slice(2).filter(f=>f!=='--uji');
  if(!files.length){await scoreVideo('../docs/assets/trial.mp4',true);await scoreVideo('../docs/assets/barrel.mp4',true);}
  for(const f of files)await scoreVideo(f);
})().catch(err=>{console.error(err);process.exitCode=1});
