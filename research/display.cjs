/* ffmpeg autorotates decoded frames. Respect display geometry before applying the same long-edge cap as the browser. */
const {execFileSync}=require('node:child_process');
function displaySize(s,max=576){
  const [a,b]=String(s.sample_aspect_ratio||'1:1').split(':').map(Number);
  const sar=a>0&&b>0?a/b:1;
  let w=s.width*Math.max(1,sar),h=s.height/Math.min(1,sar);
  const angle=(s.side_data_list||[]).find(x=>Number.isFinite(x.rotation))?.rotation??Number(s.tags?.rotate||0);
  if(Math.abs(angle)%180===90)[w,h]=[h,w];
  const scale=Math.min(1,max/Math.max(w,h));
  return [Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale))];
}
function size(file,max=576){
  const meta=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height,sample_aspect_ratio:stream_side_data=rotation:stream_tags=rotate','-of','json',file]));
  return displaySize(meta.streams[0],max);
}
module.exports={size,displaySize};
