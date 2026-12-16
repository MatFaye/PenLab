/* node run.cjs clip.mp4 ...   Runs the shipped engine on real clips the way a browser shows them. Never reads an answer. */
const fs=require('node:fs'),path=require('node:path'),{spawn,execFileSync}=require('node:child_process');
const files=process.argv.slice(2).map(f=>path.resolve(f));
process.chdir(path.join(__dirname,'..'));require('../../docs/engine.js');
// Browsers apply the sample aspect ratio before drawing to a canvas. Reading stored pixels alone squashes such clips.
function size(file){
  const s=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height,sample_aspect_ratio:stream_side_data=rotation','-of','json',file])).streams[0];
  const [n,d]=(s.sample_aspect_ratio||'1:1').split(':').map(Number),k=n>0&&d>0?n/d:1;
  let W=k>=1?Math.round(s.width*k):s.width,H=k>=1?s.height:Math.round(s.height/k);
  if(Math.abs((s.side_data_list||[]).find(x=>x.rotation)?.rotation||0)%180===90)[W,H]=[H,W];
  const z=Math.min(1,576/Math.max(W,H));return [Math.round(W*z),Math.round(H*z)];
}
async function load(file){
  const [w,h]=size(file),tr=new Pen.Track(w,h),raw=Buffer.alloc(w*h*4),gray=new Uint8Array(w*h);
  const p=spawn('ffmpeg',['-v','error','-i',file,'-t','30','-vf',`fps=30,scale=${w}:${h}:flags=bilinear`,'-pix_fmt','rgba','-f','rawvideo','-'],{stdio:['ignore','pipe','inherit']});
  const done=new Promise(r=>p.on('close',r));let o=0;
  for await(const d of p.stdout)for(let j=0;j<d.length;){
    const c=Math.min(raw.length-o,d.length-j);d.copy(raw,o,j,j+c);o+=c;j+=c;
    if(o===raw.length){Pen.mono(raw,gray);tr.feed(gray,tr.pts.length/30);o=0}
  }
  if(await done)throw Error('ffmpeg failed: '+file);
  let db=null;
  try{const a=execFileSync('ffmpeg',['-v','error','-i',file,'-t','30','-vn','-ar','24000','-ac','1','-f','f32le','-'],{maxBuffer:8<<20,stdio:['ignore','pipe','ignore']});
    if(a.length)db=Pen.audiospans(new Float32Array(a.buffer.slice(a.byteOffset,a.byteOffset+a.length)),24000,0,tr.pts)}catch{}
  return {w,h,rows:tr.pts,db};
}
module.exports={load,size};
if(require.main===module)(async()=>{
  const model=require('../load_model.cjs')(),sec=s=>s.map(x=>x.map(k=>(k/30).toFixed(2)).join('–')).join(' ');
  for(const f of files){
    const c=await load(f),r=await Pen.infer(model,c.rows,c.db,{rotation:'auto'});
    console.log(`${path.basename(f)} ${c.w}x${c.h} target=${c.rows[0].kind} | ${r.raw} → ${r.candidates.join(', ')} | ${r.method||r.quality.reason} ${sec(r.spans||[])}`);
  }
})().catch(e=>{console.error(e);process.exitCode=1});
