'use strict';
const $=id=>document.getElementById(id), v=$('source'), canvas=document.createElement('canvas');
const ctx=canvas.getContext('2d',{willReadFrequently:true,alpha:false});
const markLabel=$('mark').innerHTML;
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n)),fmt=t=>t.toFixed(2)+' s', FPS=30;
let file=null,url='',active=null,pool=null,rows=[],result=null,anchors=[],picking=0,previous='',lastAudio='',playing=0;
let imported=null,recordPlay=0,latestOptions=null;
let started=0,ended=0,profile='',focusTime=0;
for(let n=2;n<=12;n++)$('count').add(new Option(n+' 个字母',n));
const fail=(msg='')=>{$('error').textContent=msg;$('error').hidden=!msg};
const progress=(name,percent,meta='')=>{
  $('stage').textContent=name;$('meta').textContent=meta;
  $('progress').firstElementChild.style.width=clamp(percent,0,100)+'%';
};
function abort(){return new DOMException('已停止','AbortError')}
function ensure(signal){if(signal.aborted)throw abort()}
function waitFor(el,ev,signal,ms=10000) {
  return new Promise((resolve,reject)=>{
    const done=err=>{clearTimeout(timer);el.removeEventListener(ev,ok);el.removeEventListener('error',bad);signal.removeEventListener('abort',stop);err?reject(err):resolve()};
    const ok=()=>done(),bad=()=>done(Error('无法解码该视频。请使用浏览器支持的格式，如 H.264 编码的 MP4。')),stop=()=>done(abort());
    const timer=setTimeout(()=>done(Error('视频解码超时。请让网页保持在前台，或缩短要分析的片段。')),ms);
    el.addEventListener(ev,ok);el.addEventListener('error',bad);signal.addEventListener('abort',stop);
    if(signal.aborted)stop();
  });
}
async function seek(time,signal){
  ensure(signal);time=clamp(time,0,Math.max(0,v.duration-.001));
  if(!v.seeking&&Math.abs(v.currentTime-time)<.0001&&v.readyState>=2)return;
  const ready=waitFor(v,'seeked',signal);v.currentTime=time;await ready;
  if(v.readyState<2)await waitFor(v,'loadeddata',signal);
}
function makePool() {
  let worker,local,id=0,pending=new Map(),ready,rejectReady,settled=false;
  const boot=new Promise((ok,no)=>{ready=ok;rejectReady=no});
  const stop=(err=abort())=>{
    worker?.terminate();worker=null;for(const p of pending.values())p.no(err);pending.clear();
    if(!settled){settled=true;rejectReady(err)}
  };
  const fallback=()=>{worker?.terminate();worker=null;local=new PenRunner(true);settled=true;ready()};
  try{
    worker=new Worker('worker.js');
    worker.onmessage=({data:m})=>{
      if(m.ready){settled=true;ready();return}
      const p=pending.get(m.id);if(!p)return;
      if(m.progress!==undefined){p.tick(m.progress);return}
      pending.delete(m.id);m.error?p.no(Error(m.error)):p.ok(m.data);
    };
    worker.onerror=e=>{
      e.preventDefault();
      if(!settled)fallback();else{stop(Error('后台计算中断，请重新分析。'));pool=null;previous=''}
    };
    setTimeout(()=>{if(!settled)fallback()},4500);
  }catch{fallback()}
  return {stop,async send(task,tick=()=>{}){
    await boot;
    if(local)return local.run(task,tick);
    if(!worker)throw abort();
    return new Promise((ok,no)=>{
      pending.set(++id,{ok,no,tick});
      worker.postMessage({id,task},task.gray?[task.gray.buffer]:task.audio?[task.audio.buffer]:[]);
    });
  }};
}
function enable(flag){
  $('stop').hidden=flag;$('adjust').disabled=!flag;$('loadCase').disabled=$('caseList').disabled=!flag;
  $('playback').disabled=$('time').disabled=!flag||(!file&&!imported);
  $('progress').hidden=flag;
}
function cancel(){
  v.pause();
  if(active){
    active.abort();active=null;pool?.stop();pool=null;previous='';
    progress('已取消',0,'可以调整片段后重新分析');enable(true);
  }
}
function fresh() {
  cancel();haltRecord();imported=null;latestOptions=null;
  $('work').classList.remove('restored');$('caseList').disabled=false;$('loadCase').disabled=false;$('history').hidden=true;
  $('audio').disabled=false;$('clear').textContent='移除视频';$('compare').hidden=true;
  $('prior').checked=$('compact').checked=true;$('ranges').value='';stopPicking();fail();v.pause();v.removeAttribute('src');v.load();
  if(url)URL.revokeObjectURL(url);
  $('name').removeAttribute('data-filename');file=null;url='';started=ended=focusTime=0;previous='';rows=[];anchors=[];lastAudio='';result=null;
  $('saveSvg').hidden=$('saveCsv').hidden=$('answer').hidden=$('dot').hidden=$('far').hidden=true;
  $('trace').innerHTML='';$('nothing').hidden=false;$('sampled').textContent='';
  $('words').value='';$('rotation').value='auto';$('count').value='0';$('extra').value='1';
  $('audio').checked=true;$('flip').checked=false;$('audioNote').textContent='';$('rescore').textContent='';
  $('time').value=0;$('elapsed').textContent='0.00 s';$('total').textContent='';$('duration').textContent='';
  $('guide').textContent='跟踪点没有跟着笔走时，在片段首帧重新点选。笔尖被挡住时可以选笔夹或笔杆上的标记。';
  $('tagline').textContent='选一段英文书写视频，查看估算轨迹和候选词。';
  $('legendText').textContent='蓝线为跟踪点的位移';
  $('intro').hidden=false;$('maskLab').hidden=false;$('caseInfo').hidden=true;$('robust').hidden=true;$('change').hidden=$('work').hidden=true;
  canvas.width=canvas.height=1;
  if(pool)pool.send({op:'release'}).catch(()=>{});
}
function options(){
  return {compact:$('compact').checked,prior:$('prior').checked,ranges:$('ranges').value.trim(),count:+$('count').value,rotation:$('rotation').value,flip:$('flip').checked,audio:$('audio').checked,words:$('words').value,extra:anchors.length>1?clamp(Number($('extra').value),0,8):0};
}
function interval() {
  const lo=+$('from').value,hi=+$('to').value;
  if(!Number.isFinite(lo+hi)||lo<0||hi>v.duration+.02||hi-lo<.21||hi-lo>30.001)throw Error('请在视频范围内选择 0.21 至 30 秒的片段。');
  return [lo,Math.min(hi,v.duration)];
}
const key=(a,b)=>JSON.stringify([a,b,anchors]);
function invalidate(){
  if(imported){$('rescore').textContent='保留已算好的轨迹，只重算候选。';return}
  let same=false;
  try{same=previous===key(...interval())}catch{}
  $('rescore').textContent=same?'保留已算好的轨迹，只重算候选。':'按当前片段和跟踪点重新计算。';
}
async function openFile(f,label){
  if(!label){fresh();return PenStudio.video(f)}
  fresh();file=f;url=URL.createObjectURL(f);
  const controller=active=new AbortController(),signal=controller.signal;
  $('work').hidden=$('change').hidden=false;$('intro').hidden=true;$('maskLab').hidden=true;
  $('name').toggleAttribute('data-filename',!!f.name&&!label);$('name').textContent=label||f.name||'书写视频';
  $('tagline').textContent='处理期间请保持页面在前台。';
  enable(false);anchorUI();progress('正在读取视频',1);
  try{
    const loaded=waitFor(v,'loadedmetadata',signal,18000);v.src=url;v.muted=true;v.load();
    await loaded;ensure(signal);
    if(!(v.duration>=.21&&Number.isFinite(v.duration)&&v.videoWidth>0&&v.videoHeight>0))throw Error('无法获取有效时长或画面。请换一段可播放的视频。');
    const scale=Math.min(1,576/Math.max(v.videoWidth,v.videoHeight));
    canvas.width=Math.round(v.videoWidth*scale);canvas.height=Math.round(v.videoHeight*scale);
    if(Math.min(canvas.width,canvas.height)<64)throw Error('画面过窄，跟踪需要至少 64 像素的短边。');
    $('duration').textContent=fmt(v.duration);
    $('from').value='0';$('to').value=String(Math.min(30,Math.round(v.duration*100)/100));
    for(const id of ['from','to'])$(id).max=String(v.duration);
    if(v.duration>30)$('guide').textContent='已自动选取前 30 秒。修改起点和终点可以分析其他片段，每次最多 30 秒。';
    if(v.readyState<2){
      const done=waitFor(v,'loadeddata',signal,18000);
      v.play().catch(()=>{});await done;ensure(signal);v.pause();
    }
    active=null;await run();
  }catch(e){if(!signal.aborted){active=null;fresh();fail(e.message)}}
}
function anchorUI(){
  $('second').hidden=!anchors.length;$('auto').hidden=!anchors.length;
  $('second').textContent=anchors.length>1?'重选第二点':'添加第二点';
  $('factor').hidden=anchors.length!==2;
  $('anchorNote').textContent=anchors[0]?.kind==='bands'?'自动双点外推':['自动定位','单点跟踪','双点外推'][anchors.length];
}
function stopPicking(){
  picking=0;$('tap').hidden=true;$('view').classList.remove('select');$('mark').innerHTML=markLabel;
}
async function pick(n) {
  if(active)return;
  if(picking===n){stopPicking();renderAt(v.currentTime);return}
  try {
    fail();v.pause();const [a]=interval();await seek(a+.004,new AbortController().signal);timeUI(a);
    picking=n;$('tap').textContent=n===1?'点选笔尖，或靠近笔尖的标记':'沿笔杆点选远离笔尖的第二个标记';
    $('mark').textContent='结束点选';$('tap').hidden=false;$('view').classList.add('select');
    $('view').scrollIntoView({block:'center',behavior:'smooth'});
    showDots(n===2?anchors[0]:null,null);
  } catch(err){fail(err.message)}
}
function box(){
  const b=v.getBoundingClientRect(),s=Math.min(b.width/v.videoWidth,b.height/v.videoHeight);
  const w=s*v.videoWidth,h=s*v.videoHeight;
  return {b,w,h,x:(b.width-w)/2,y:(b.height-h)/2};
}
function showDots(a,b) {
  const f=box();
  for(const [id,p] of [['dot',a],['far',b]]){
    const el=$(id);el.hidden=!p;
    if(p){el.style.left=f.x+p.x/canvas.width*f.w+'px';el.style.top=f.y+p.y/canvas.height*f.h+'px'}
  }
}
$('view').onclick=e=>{
  if(!picking||active||imported)return;
  const b=box(),x=(e.clientX-b.b.left-b.x)/b.w,y=(e.clientY-b.b.top-b.y)/b.h;
  if(x<0||x>1||y<0||y>1)return;
  const p={x:x*canvas.width,y:y*canvas.height};
  if(picking===2&&Math.hypot(anchors[0].x-p.x,anchors[0].y-p.y)<10){$('tap').textContent='两点太近，请选更远的标记';return}
  anchors=picking===1?[p]:[{x:anchors[0].x,y:anchors[0].y},p];stopPicking();anchorUI();showDots(...anchors);invalidate();
  $('controls').scrollIntoView({block:'nearest',behavior:'smooth'});
};
$('mark').onclick=()=>pick(1);$('second').onclick=()=>pick(2);
$('auto').onclick=()=>{anchors=[];$('extra').value='1';stopPicking();anchorUI();showDots();invalidate()};
$('from').onchange=()=>{anchors=[];$('ranges').value='';stopPicking();anchorUI();invalidate()};
$('adjust').addEventListener('input',invalidate);
// Large recordings go through an audio element, so reading one interval never copies the whole movie into JS.
async function streamedSound(lo,hi,signal,src=url){
  const C=window.AudioContext||window.webkitAudioContext;if(!C)return null;
  const ac=new C(),el=new Audio(),rate=ac.sampleRate;
  try{
    if(ac.state!=='running')await Promise.race([ac.resume(),new Promise(r=>setTimeout(r,800))]);
    if(ac.state!=='running')return null;
    const source=ac.createMediaElementSource(el),proc=ac.createScriptProcessor(2048,1,1);
    source.connect(proc);proc.connect(ac.destination);
    const audio=new Float32Array(Math.ceil((hi-lo)*rate));
    const load=waitFor(el,'loadedmetadata',signal,10000);el.preload='auto';el.src=src;await load;ensure(signal);
    if(lo>0){const done=waitFor(el,'seeked',signal);el.currentTime=lo;await done}
    await new Promise((ok,no)=>{
      let pos=0;const end=err=>{clearTimeout(timer);signal.removeEventListener('abort',stop);el.pause();err?no(err):ok()};
      const stop=()=>end(abort()),timer=setTimeout(()=>end(Error('音频超时')),Math.ceil((hi-lo)*1500)+5000);
      signal.addEventListener('abort',stop);el.onended=()=>end();
      proc.onaudioprocess=e=>{
        if(el.paused)return;
        const chunk=e.inputBuffer.getChannelData(0);
        const offset=Math.round((el.currentTime-lo)*rate)-chunk.length;
        if(!pos&&offset< -chunk.length/2)return;
        if(Math.abs(offset-pos)>chunk.length*2)pos=Math.max(0,offset);
        if(pos>=audio.length){end();return}
        audio.set(chunk.subarray(0,audio.length-pos),pos);pos+=chunk.length;
        if(pos>=audio.length)end();
      };
      el.play().catch(no);
    });
    return {audio,rate,offset:lo};
  }finally{el.pause();el.removeAttribute('src');el.load();ac.close().catch(()=>{})}
}
async function sound(lo,hi,signal,source=file,movie=v,src=url,use=$('audio').checked){
  if(!use)return null;
  try{
    const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
    if(!Offline||source.size>16*1024*1024||movie.duration>40)return await streamedSound(lo,hi,signal,src);
    const d=new Offline(1,1,24000);
    const bytes=await source.arrayBuffer();ensure(signal);
    const buf=await d.decodeAudioData(bytes);ensure(signal);
    const rate=buf.sampleRate,start=Math.round(lo*rate),end=Math.min(buf.length,Math.ceil(hi*rate));
    if(end-start<.1*rate)return null;
    const audio=new Float32Array(end-start);
    for(let ch=0;ch<buf.numberOfChannels;ch++){
      const values=buf.getChannelData(ch);
      for(let i=0;i<audio.length;i++)audio[i]+=values[start+i]/buf.numberOfChannels;
    }
    return {audio,rate,offset:lo};
  }catch(e){ensure(signal);return null}
}
// A compositor callback and the pixels visible to drawImage can differ by one frame.
// Keep at most one immutable VideoFrame, check its own timestamp and close it before
// processing. Use a paused seek when the browser cannot prove a live frame is on time.
function snapshotAt(t,signal){
  return new Promise(resolve=>{
    let ticket,timer;
    const end=picture=>{
      clearTimeout(timer);v.cancelVideoFrameCallback(ticket);
      signal.removeEventListener('abort',stop);resolve(picture);
    };
    const stop=()=>end(null);
    function sampleFrame(_,meta){
      if(meta.mediaTime<t-.003&&!v.ended){ticket=v.requestVideoFrameCallback(sampleFrame);return}
      let frame;
      try {
        frame=new VideoFrame(v);
        const pts=frame.timestamp/1e6;
        if(Math.abs(pts-t)<=.003 && Math.abs(pts-meta.mediaTime)<=.002){end(frame);return}
      } catch {}
      frame?.close();stop();
    }
    ticket=v.requestVideoFrameCallback(sampleFrame);
    timer=setTimeout(stop,450);signal.addEventListener('abort',stop);
  });
}
async function sample(lo,hi,signal) {
  const w=canvas.width,h=canvas.height,total=Math.max(1,Math.round((hi-lo)*FPS));
  const executor=pool;await executor.send({op:'start',w,h,anchors});ensure(signal);
  let gray=new Uint8Array(w*h),misses=0;
  let fast=typeof VideoFrame==='function'&&typeof v.requestVideoFrameCallback==='function'&&typeof v.cancelVideoFrameCallback==='function';
  let marker=0;
  for(let i=0;i<total;i++) {
    ensure(signal);
    const t=lo+i/FPS;
    let frame=null;
    if(i&&fast){
      if(v.paused){try{await v.play()}catch{fast=false}}
      ensure(signal);
      if(fast)frame=await snapshotAt(t,signal);
      if(!frame&&++misses>=3)fast=false;
    }
    if(frame){
      try {ensure(signal);ctx.drawImage(frame,0,0,w,h)}
      finally {frame.close()}
    }else{
      ensure(signal);v.pause();
      await seek(t+.004,signal);ensure(signal);
      ctx.drawImage(v,0,0,w,h);
    }
    Pen.mono(ctx.getImageData(0,0,w,h).data,gray);
    const packet=await executor.send({op:'frame',gray,t});ensure(signal);gray=packet.gray;
    if(!i&&!anchors.length&&packet.row.kind==='bands'&&packet.row.second){
      const a=packet.row,b=a.second;
      anchors=[{x:a.x,y:a.y,kind:'bands'},{x:b.x,y:b.y}];
      $('extra').value='1';anchorUI();
    }
    rows.push(packet.row);
    if(i===total-1||!i||performance.now()-marker>80){
      marker=performance.now();
      $('sampled').textContent=rows.length+' / '+total+' 个采样点';
      const pc=Math.round(100*(i+1)/total);
      progress('跟踪中 '+pc+'%',3+83*(i+1)/total,fast?'按时间轴采样':'逐帧定位中');
      showDots(packet.row,packet.row.second);draw(Pen.geometry(rows,options().extra),[],i);timeUI(t);
    }
  }
  v.pause();profile=total+' 个采样点 · '+w+' × '+h;
}
async function run(){
  if(active)return;
  if(imported)return rescoreLog();
  if(!file)return;
  let pair;
  try{pair=interval()}catch(e){fail(e.message);$('error').scrollIntoView({block:'center'});return}
  const [lo,hi]=pair,signature=key(lo,hi),cached=previous===signature&&pool;
  const controller=active=new AbortController(),signal=controller.signal;
  const opts=options();let audioPromise;
  try{
    fail();stopPicking();v.pause();enable(false);started=lo;ended=hi;
    $('tagline').textContent='分析期间请保持页面在前台。';$('work').scrollIntoView({block:'nearest'});
    $('time').min=lo;$('time').max=hi;$('total').textContent=fmt(hi);
    $('saveSvg').hidden=$('saveCsv').hidden=$('answer').hidden=true;
    if(!cached){
      previous='';rows=[];result=null;lastAudio='';$('trace').innerHTML='';$('nothing').hidden=false;
      $('legendText').textContent='蓝线为跟踪点的位移';$('sampled').textContent='';
      if(!pool)pool=makePool();
      progress('正在定位笔杆',2,'初始化跟踪器');
      if(opts.audio)audioPromise=sound(lo,hi,signal).catch(()=>null);
      await sample(lo,hi,signal);ensure(signal);previous=key(lo,hi);opts.extra=options().extra;
    }else if(opts.audio&&!lastAudio)audioPromise=sound(lo,hi,signal).catch(()=>null);
    progress('正在分析分段',87,'检查笔杆停顿与声音');
    const audio=await audioPromise;ensure(signal);
    if(audio)lastAudio='已提取音轨';
    $('audioNote').textContent=opts.audio?(lastAudio||'未取得可用音轨，使用画面'):'仅使用画面';
    progress('正在匹配字母与词库',90);
    const out=await pool.send({op:'estimate',opts,...audio},f=>{if(!signal.aborted)progress('正在匹配字母与词库',90+9*f)});
    ensure(signal);result=out;latestOptions=opts;
    await seek(Math.min(hi-.005,rows[rows.length-1].t),signal);ensure(signal);
    focusTime=hi;renderAt(hi);report();
    progress(result.quality.reason?'需要校准':'分析完成',100,profile);
    $('tagline').textContent='拖动进度条核对笔的运动，或调整下方参数重新分析。';
    $('saveSvg').hidden=$('saveCsv').hidden=false;
    $('sampled').textContent=rows.length+' 个采样点';
    invalidate();
  } catch(e){
    if(!signal.aborted){v.pause();progress('计算中断',0);fail(e.message||'无法分析视频。请重新选择片段。');$('error').scrollIntoView({block:'center'});if(rows.length!==Math.round((hi-lo)*FPS))previous=''}
  }finally{
    if(active===controller){active=null;enable(true)}
  }
}
function report(){
  const {candidates,raw,quality:q,method,spans,angle}=result;
  $('answer').hidden=false;fillEvidence();$('picks').replaceChildren();
  $('answerName').textContent=q.reason?'未给出候选':raw.length===1?'候选字母':'候选词';
  $('method').textContent=q.reason?'':method+' · '+spans.length+' 段';
  $('picks').hidden=!candidates.length;
  for(const word of candidates){
    const label=document.createElement('span');label.textContent=word;$('picks').append(label);
  }
  $('readout').textContent=q.reason?'请点选笔尖或笔杆上的标记，再重新分析。':
    (raw.length===1?'按字母模型得分排序。':'逐段首选为 '+raw+'，上方按整词匹配得分排序。')+' 轨迹旋转校正 '+Math.round(-angle)+'°。';
  $('warning').textContent=q.reason||(q.ok<.85?'部分帧跟踪不稳，请对照橙色标记检查。':method==='时间分段'||method==='位置分段'?'没有清晰的字母边界。指定字母数可以缩小搜索范围。':'');
  $('legendText').textContent=spans.length>1?'虚线表示分段间移动':'蓝线为估算轨迹';
}
function draw(p,spans,last,save=false){
  if(!p.length)return '';
  const xs=p.map(u=>u.x),ys=p.map(u=>u.y),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
  const s=Math.min(482/Math.max(x1-x0,5),193/Math.max(y1-y0,5),13);
  const x=i=>(270+s*(p[i].x-(x0+x1)/2)).toFixed(1),y=i=>(123+s*(p[i].y-(y0+y1)/2)).toFixed(1);
  const path=(a,b)=>{
    let d='';for(let i=a;i<=Math.min(b,last);i++)d+=(i===a?'M':'L')+x(i)+' '+y(i);
    return d;
  };
  let ink='',travel='',prev=0;
  if(!spans.length)ink=path(0,last);
  for(const [a,b] of spans){if(a>prev)travel+=path(prev,a);ink+=path(a,b);prev=b}
  if(spans.length&&last>prev)travel+=path(prev,last);
  let svg='<g fill="none" stroke-linecap="round" stroke-linejoin="round">';
  if(travel)svg+='<path stroke="#93a4c8" stroke-width="1.6" stroke-dasharray="4 6" d="'+travel+'"/>';
  if(ink)svg+='<path stroke="#2859ed" stroke-width="3.8" d="'+ink+'"/>';
  svg+='</g>';
  if(save)return svg;
  if(last>=0)svg+='<circle cx="'+x(last)+'" cy="'+y(last)+'" r="6" fill="#ff783b" stroke="white" stroke-width="2"/>';
  $('nothing').hidden=p.length>1;$('trace').innerHTML=svg;
}
function timeUI(t){
  $('elapsed').textContent=fmt(t);$('time').value=t;
}
function renderAt(t) {
  focusTime=t;timeUI(t);
  const i=clamp(Math.round((t-started)*FPS),0,rows.length-1),p=rows[i];
  if(!p)return;
  if(imported)drawHistory(i);else if(!picking)showDots(p,p.second);
  if(result)draw(result.points,result.spans,i);
}
function animate(){
  if(v.paused||active)return;
  if(v.currentTime>=ended){v.pause();renderAt(ended);return}
  renderAt(v.currentTime);playing=requestAnimationFrame(animate);
}
function playUI(on){$('stateIcon').setAttribute('href',on?'#pause':'#play');$('playback').setAttribute('aria-label',on?'暂停视频':'播放视频')}
v.addEventListener('pause',()=>{cancelAnimationFrame(playing);playUI(false)});
v.addEventListener('ended',()=>{if(!active)renderAt(ended)});
$('playback').onclick=async()=>{
  if(imported){toggleRecord();return}
  stopPicking();if(!v.paused){v.pause();return}
  if(v.currentTime>=ended-.065||v.currentTime<started)v.currentTime=started;
  try{await v.play();playUI(true);animate()}catch{fail('此视频无法播放，请换用浏览器可解码的视频格式。')}
};
$('time').oninput=()=>{if(imported){haltRecord();renderAt(+$('time').value);return}stopPicking();v.pause();v.currentTime=+$('time').value;renderAt(v.currentTime)};
window.addEventListener('resize',()=>{if(!active&&file){if(picking)showDots(picking===2?anchors[0]:null);else renderAt(focusTime)}});
function save(name,type,data) {
  if(location.hostname==='appassets.androidplatform.net' && window.PenLabFiles?.save){
    window.PenLabFiles.save(name,data);return;
  }
  const tmp=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');
  a.href=tmp;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(tmp),60000);
}
$('saveCsv').onclick=()=>{
  const values=rows.map((r,i)=>{
    const p=result.points[i],n=result.spans.findIndex(([a,b])=>i>=a&&i<=b);
    return [r.t,r.x,r.y,r.q,r.second?.x,r.second?.y,p.x,p.y,result.db?.[i],n<0?null:n+1].map(x=>x==null?'':Number(x.toFixed(5))).join(',');
  });
  save('penlab-track.csv','text/csv','time_s,anchor_x_px,anchor_y_px,template_score,second_x_px,second_y_px,rotated_x_px,rotated_y_px,band_dB,segment\n'+values.join('\n')+'\n');
};
$('saveSvg').onclick=()=>save('penlab-path.svg','image/svg+xml','<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 540 246" width="1080" height="492">'+draw(result.points,result.spans,rows.length-1,true)+'</svg>');
$('run').onclick=()=>{if(!active){$('work').scrollIntoView({block:'start'});run()}};
$('stop').onclick=()=>{if(v.readyState<2||!ended)fresh();else cancel()};
$('clear').onclick=fresh;
$('change').onclick=$('browse').onclick=()=>{$('file').value='';$('file').click()};
$('file').onchange=e=>{if(e.target.files[0])openFile(e.target.files[0])};
$('drop').onclick=e=>{if(!e.target.closest('button'))$('browse').click()};
for(const n of ['dragenter','dragover','dragleave','drop'])$('drop').addEventListener(n,e=>{
  e.preventDefault();$('drop').classList.toggle('over',n==='dragover'||n==='dragenter');
  if(n==='drop'&&e.dataTransfer.files[0]){const f=e.dataTransfer.files[0];if(/\.(json|csv|txt)$/i.test(f.name))readRecord(f);else openFile(f)}
});
$('demo').onclick=async()=>{
  $('demo').disabled=true;fail();
  try{
    const r=await fetch('assets/barrel.mp4');
    if(!r.ok)throw Error('无法加载示例视频，请重试。');
    const f=await r.blob();if(!file&&!imported)await openFile(f,'模拟书写视频');
  }catch(e){fail(e.message)}
  finally{$('demo').disabled=false}
};
window.addEventListener('pagehide',e=>{if(!e.persisted){cancel();pool?.stop();if(url)URL.revokeObjectURL(url)}});
