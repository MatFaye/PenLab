/* Decode the anonymous demo and regenerate the display track using the production code. */
const {execFileSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
process.chdir(__dirname);
require('../docs/engine.js');
const model=require('./load_model.cjs')();
const video=async(id,anchors=[])=>{
 const trial=id==='trial',name=(trial||id==='barrel'?'../docs/assets/':'../docs/challenge/')+id+'.mp4';
 const [w,h]=trial?[576,324]:[512,352];
 const bytes=execFileSync('ffmpeg',['-v','error','-i',name,'-threads','1','-vf','scale='+w+':'+h,'-pix_fmt','gray','-f','rawvideo','-'],{maxBuffer:100e6});
 const tr=new Pen.Track(w,h,anchors);
 for(let i=0;i<bytes.length;i+=w*h)tr.feed(bytes.subarray(i,i+w*h),i/w/h/30);
 const r=await Pen.infer(model,tr.pts,null,{rotation:'auto'});
 return {w,h,rows:tr.pts,spans:r.spans,raw:r.raw,candidates:r.candidates,points:r.points,angle:r.angle};
};
module.exports=video;
if(require.main===module)(async()=>{
 for(const id of process.argv.slice(2)){
 const d=await video(id);console.log(id,d.spans.map(a=>a.join('-')).join(' '),d.angle.toFixed(1),d.raw,d.candidates[0],JSON.stringify(d.rows[0]));
 fs.writeFileSync(path.join(root,'research','track-'+id+'.json'),JSON.stringify(d));
 }
})();
