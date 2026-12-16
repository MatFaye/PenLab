'use strict';
const schema='penlab.trace/1',limit=2*1024*1024;
const machine={release:'5.4.0',model:'UJI-RBF-26 + compact UJI/UCI175',compactSHA256:'c70d1e6cae1796452033160f50d36a644229f6caf1f4a1dd15f9a3cd415548b9',feature:'16 arclength points + 15 deltas',sampleHz:30,
  modelSHA256:'9a323d5280b20e29ee796fc7e47d97e9df558f7a8632eb3cea762a165ea91782',
  wordsSHA256:'2063a8eb74a77cdc8f639d13a6afd68fa87ae17065b0435b3aa86fa5ee4b36df',
  priorSHA256:'c5430091f6f9ca1ba5da50728cd10eb8785954bc8655343da0baa5ac96b725d9'};
const eng=()=>document.documentElement.lang==='en';
const sec=n=>Number(n.toFixed(4));
function traceRecord(){
  const {method,candidates,raw,scores,perLetter,quality,angle,spans,db}=result;
  const clip={width:canvas.width,height:canvas.height,start:started,end:ended};
  const kind={'摩擦声分段':'audio','停顿分段':'pauses','手动分段':'manual','位置分段':'position','时间分段':'time','单字母':'letter'};
  return {schema,engine:machine,created:new Date().toISOString(),clip,options:latestOptions,
    units:{t:'source seconds',xy:'resized pixels, x right, y down',q:'template agreement, not probability',db:'band energy in dB, 2.4-9 kHz',
      spans:'inclusive, zero-based sample indices',angle:'clockwise degrees of estimated writing axis',perLetter:'top 5 log model supports per span',rankScore:'mean log support with optional word prior and length penalty'},
    anchors,rows,db:db||null,output:{classifier:result.classifier||null,sensitivity:result.sensitivity||[],method:kind[method]||null,candidates,raw,spans,angle,quality,scores,perLetter}};
}
function badRecord(){throw Error('记录无效。请选择 PenLab 导出的 JSON 或跟踪 CSV，并检查时间、坐标及数据长度。')}
function fromCSV(s){
  const lines=s.trim().split(/\r?\n/),head=lines.shift().replace(/^\ufeff/,'').split(',');
  if(!head.includes('time_s')||!head.includes('anchor_x_px')||!head.includes('anchor_y_px'))badRecord();
  const db=[],r=[];
  for(const line of lines){
    const cells=line.split(','),get=k=>{const v=cells[head.indexOf(k)];return v==null||v.trim()===''?null:Number(v)};
    const b={t:get('time_s'),x:get('anchor_x_px'),y:get('anchor_y_px'),q:get('template_score')??1};
    if(get('second_x_px')!==null)b.second={x:get('second_x_px'),y:get('second_y_px'),q:1};
    r.push(b);if(get('band_dB')!==null)db.push(get('band_dB'));
  }
  if(!r.length||r.length>900)badRecord();
  const dimension=k=>Math.max(64,Math.ceil(Math.max(...r.map(v=>Math.max(v[k],v.second?.[k]||0))))+1);
  return {schema,fromCSV:true,clip:{width:dimension('x'),height:dimension('y'),start:r[0].t,end:r[r.length-1].t+1/30},
    rows:r,db:db.length?db:null,options:{audio:!!db.length,extra:0}};
}
// Whitelist scalar fields. A saved answer is only used for comparison, never as input to inference.
function readData(text){
  if(!text||text.length>limit)badRecord();
  const s=text.trim().replace(/^\x60{3}(?:json|csv)?\s*/i,'').replace(/\s*\x60{3}$/,'');
  let raw;
  try{raw=s.startsWith('{')?JSON.parse(s):fromCSV(s)}catch{badRecord()}
  const within=(n,a,b)=>Number.isFinite(n)&&n>=a&&n<=b;
  const valid=p=>p&&within(p.x,0,576)&&within(p.y,0,576)&&within(p.q,0,1);
  if(raw?.schema!==schema||!Array.isArray(raw.rows)||raw.rows.length<6||raw.rows.length>900||!raw.clip)badRecord();
  const {width,height,start,end}=raw.clip;
  if(![width,height].every(x=>Number.isInteger(x)&&within(x,64,576))||!within(start,0,1e7)||!within(end,start+.15,start+30.01)||Math.abs((end-start)*30-raw.rows.length)>1.1)badRecord();
  const pts=raw.rows.map((r,i)=>{
    if(!valid(r)||!within(r.t,start+i/30-.001,start+i/30+.001)||!!r.second!==!!raw.rows[0].second||r.second&&!valid(r.second))badRecord();
    const pt={x:r.x,y:r.y,q:r.q,t:r.t,cut:r.cut===true,kind:['manual','tip','mark','bands'].includes(r.kind)?r.kind:'manual'};
    if(r.second)pt.second={x:r.second.x,y:r.second.y,q:r.second.q};
    return pt;
  });
  const db=raw.db??null;
  if(db!==null&&(!Array.isArray(db)||db.length!==pts.length||db.some(d=>!within(d,-180,80))))badRecord();
  const opts=raw.options||{},count=opts.count??0,extra=opts.extra??0,rotation=String(opts.rotation??'auto');
  if(!Number.isInteger(count)||!within(count,0,12)||!within(extra,0,8)||!['auto','90','-90','0','180'].includes(rotation))badRecord();
  const words=opts.words??'',ranges=opts.ranges??'';
  if(typeof words!=='string'||words.length>2000||typeof ranges!=='string'||ranges.length>400)badRecord();
  const old=raw.output?.candidates;
  const prior=Array.isArray(old)&&old.length<=5&&old.every(w=>typeof w==='string'&&/^[a-z]{1,12}$/.test(w))?old:null;
  return {pts,db,width,height,start,end,prior,isCSV:raw.fromCSV===true,opts:{count,extra,rotation,words,ranges,flip:opts.flip===true,audio:opts.audio!==false,prior:opts.prior!==false,compact:opts.compact!==false}};
}
function reviewText(){
  const d=traceRecord(),out=d.output,en=eng();
  const title=en?'PenLab · Independent trace review':'PenLab · 独立核对笔迹';
  const task=en?'Infer the text from motion before looking at the saved answer. Check segmentation and orientation. State where the evidence is weak.':'请先独立根据轨迹判断书写内容，再核对末尾候选。检查分段和书写方向，并说明证据不足的部分。';
  const detail=en?'Each row gives time in seconds, then 16 evenly spaced points on the corrected path in pixels. The x axis points right and y points down.':'每行先给秒数，再给方向校正后的 16 个等弧长采样点，单位是画面像素，横轴向右、纵轴向下。';
  const pieces=out.spans.map(([a,b],i)=>{
    const p=result.points.slice(a,b+1),len=[0];
    for(let j=1;j<p.length;j++)len.push(len[j-1]+Math.hypot(p[j].x-p[j-1].x,p[j].y-p[j-1].y));
    let l=1;
    const dots=Array.from({length:16},(_,k)=>{
      const t=len[len.length-1]*k/15;
      while(l<len.length-1&&len[l]<t)l++;
      const q=p[l-1],r=p[l],f=(t-len[l-1])/Math.max(1e-9,len[l]-len[l-1]);
      return [q.x+(r.x-q.x)*f,q.y+(r.y-q.y)*f].map(t=>t.toFixed(1)).join(',');
    });
    return (i+1)+' ['+sec(rows[a].t)+'–'+sec(rows[b].t)+' s] '+dots.join(' ');
  });
  return [title,task,detail,'v'+machine.release+' | '+rows.length+' samples | '+d.clip.width+' × '+d.clip.height+' | '+(out.method||'—'),
    JSON.stringify({...latestOptions,words:undefined}),'',...pieces,'',en?'Saved output for comparison':'以下是原计算结果，供最后核对',
    'raw: '+(out.raw||'—'),'top: '+out.candidates.join(' / '),'custom lexicon: '+(latestOptions.words||'—'),
    'extrapolation sensitivity: '+JSON.stringify(out.sensitivity),
    'per-letter top 5: '+(out.perLetter||[]).map(z=>z.map(a=>a[0]).join('')).join(' | '),
    en?'Scores are uncalibrated. No original video is included.':'得分未经概率校准，内容不含原视频。'].join('\n');
}
function fillEvidence(){
  $('modelInfo').textContent=result.classifier==='compact'?'短笔画模型 · UJI + UCI 175':result.classifier==='standard'?'基础模型 · UJI':'';
  $('compare').hidden=true;
  $('robust').hidden=!result.sensitivity;
  if(result.sensitivity){
    const a=result.sensitivity[0],b=result.sensitivity[1];
    $('robust').textContent='外推距离敏感性  '+[a,{extra:latestOptions.extra,first:result.candidates[0]},b].map(d=>d.extra.toFixed(2)+'×  '+(d.first||'—')).join('  /  ');
  }
  if(imported?.prior){
    const same=JSON.stringify(imported.prior)===JSON.stringify(result.candidates);
    $('compare').textContent=(same?'与导入时的候选一致。':'候选与导入时不同。')+' '+(imported.prior.join(' · ')||'—');$('compare').hidden=false;
  }else if(imported?.isCSV){
    $('compare').textContent='CSV 没有保存原始参数，已用默认参数重算。';$('compare').hidden=false;
  }
  $('evidence').hidden=!result.spans.length;
  $('review').disabled=!result.spans.length;
  $('breakdown').replaceChildren();
  result.spans.forEach(([a,b],i)=>{
    const btn=document.createElement('button'),idx=document.createElement('b'),times=document.createElement('span'),list=document.createElement('code');
    idx.textContent=String(i+1);times.textContent=rows[a].t.toFixed(2)+'–'+rows[b].t.toFixed(2)+' s';
    list.textContent=result.perLetter[i].map(z=>z[0]).join('  ');
    btn.append(idx,times,list);
    btn.onclick=()=>{haltRecord();v.pause();if(!imported)v.currentTime=rows[b].t;renderAt(rows[b].t);$('trace').scrollIntoView({block:'center'})};
    $('breakdown').append(btn);
  });
  if(!imported&&rows[0].kind==='bands'){
    $('compare').textContent='已自动跟踪两条色带。默认笔尖到近端色带的距离等于两带间距，可在下方调整比例。';
    $('compare').hidden=false;
  }
  if(!imported&&rows[0].kind==='mark'&&anchors.length===0&&result.spans.length)
    $('compare').textContent='自动选择了笔杆标记。若轨迹变形，可手动指定两个点再外推。',$('compare').hidden=false;
}
function drawHistory(i) {
  const w=canvas.width,h=canvas.height;
  const path=rows.slice(0,i+1).map((p,j)=>(j?'L':'M')+p.x.toFixed(2)+' '+p.y.toFixed(2)).join('');
  $('motion').setAttribute('viewBox','0 0 '+w+' '+h);
  $('motion').innerHTML='<path d="'+path+'" stroke="#88caff" stroke-width="3"/><circle cx="'+rows[i].x+'" cy="'+rows[i].y+'" r="7" fill="#ff8853" stroke="white"/>';
}
function haltRecord(){if(recordPlay){cancelAnimationFrame(recordPlay);recordPlay=0;playUI(false)}}
function toggleRecord(){
  if(recordPlay){haltRecord();return}
  const at=focusTime>=ended-.04?started:focusTime,t=performance.now();playUI(true);
  const advance=()=>{
    const now=at+(performance.now()-t)/1000;renderAt(Math.min(now,ended));
    if(now>=ended){haltRecord();return}
    recordPlay=requestAnimationFrame(advance);
  };
  recordPlay=requestAnimationFrame(advance);
}
async function rescoreLog(){
  const controller=active=new AbortController(),signal=controller.signal;
  haltRecord();fail();enable(false);progress('正在匹配字母与词库',10);
  try{
    if(!pool)pool=makePool();
    const opts=options(),db=imported.db;
    await pool.send({op:'restore',rows,db});ensure(signal);
    const r=await pool.send({op:'estimate',opts},p=>{if(!signal.aborted)progress('正在匹配字母与词库',15+84*p)});
    ensure(signal);result=r;latestOptions=opts;renderAt(ended);report();
    progress(r.quality.reason?'需要校准':'分析完成',100,profile);
    $('saveSvg').hidden=$('saveCsv').hidden=false;invalidate();
  }catch(e){if(!signal.aborted){fail(e.message);progress('计算中断',0);$('error').scrollIntoView({block:'center'})}}
  finally{if(active===controller){active=null;enable(true)}}
}
async function restoreRecord(d) {
  fresh();imported=d;rows=d.pts;started=d.start;ended=d.end;canvas.width=d.width;canvas.height=d.height;
  anchors=rows[0].second?[rows[0],rows[0].second]:rows[0].kind==='manual'?[rows[0]]:[];
  $('work').classList.add('restored');$('work').hidden=$('change').hidden=$('history').hidden=false;
  $('intro').hidden=true;$('maskLab').hidden=!d.bench;
  if(d.bench){
    $('caseInfo').hidden=false;$('caseInfo').textContent='选点坐标  '+anchors.map(a=>'('+a.x+', '+a.y+')').join('   ·   ');
  }
  $('name').textContent=d.bench?'PenLab · '+['A','B','C','D','E','F'][d.bench-1]:d.isCSV?'PenLab · CSV':'PenLab · JSON';$('duration').textContent=fmt(ended-started);
  $('clear').textContent='移除记录';$('tagline').textContent='已从记录恢复跟踪点，可以直接重算。';
  $('guide').textContent='修改分段、字母数、词频或方向后重新分析。重新选点需要导入原视频。';
  $('time').min=started;$('time').max=ended;$('total').textContent=fmt(ended);$('from').value=started;$('to').value=ended;
  for(const id of ['count','rotation','words','ranges','extra'])$(id).value=d.opts[id];
  for(const id of ['audio','flip','prior','compact'])$(id).checked=d.opts[id];
  $('audio').disabled=!d.db;if(!d.db)$('audio').checked=false;
  $('audioNote').textContent=d.db?'记录包含声音特征':'仅使用画面';
  $('factor').hidden=anchors.length<2;
  profile=rows.length+' 个采样点 · '+d.width+' × '+d.height;
  $('sampled').textContent=rows.length+' 个采样点';
  await rescoreLog();
  $('work').scrollIntoView({block:'start'});
}
function dialog(mode){
  const input=mode==='import';
  $('transferTitle').textContent=input?'导入记录':mode==='review'?'给 AI 核对':'复制记录';
  $('pasteBox').readOnly=!input;
  $('pasteBox').value=input?'':mode==='review'?reviewText():JSON.stringify(traceRecord());
  $('transferHint').textContent=input?'粘贴完整 JSON、跟踪 CSV，或直接选择文件。导入会替换当前分析。':mode==='review'?'摘要包含逐段轨迹和原候选，可贴给其他 AI 核对。完整复算请用 JSON。':'复制后可在另一台设备的 PenLab 里粘贴并重算。';
  $('transferStatus').textContent='';$('pickLog').hidden=$('applyLog').hidden=!input;$('doCopy').hidden=input;
  if($('transfer').showModal)$('transfer').showModal();else $('transfer').setAttribute('open','');if(input)$('pasteBox').focus();
}
async function readRecord(f){
  try{
    if(f.size>limit)badRecord();
    const text=await f.text();if(PenStudio.tryImport(text))return;
    const d=readData(text);if($('transfer').open)$('transfer').close();
    await restoreRecord(d);
  }catch(e){if($('transfer').open)$('transferStatus').textContent=e.message;else fail(e.message)}
}
$('applyLog').onclick=()=>{
  try{if(PenStudio.tryImport($('pasteBox').value))return;const d=readData($('pasteBox').value);$('transfer').close();restoreRecord(d)}
  catch(e){$('transferStatus').textContent=e.message}
};
$('pickLog').onclick=()=>{$('logFile').value='';$('logFile').click()};
$('logFile').onchange=e=>{if(e.target.files[0])readRecord(e.target.files[0])};
$('saveLog').onclick=()=>save('penlab-'+new Date().toISOString().replace(/[^0-9]/g,'').slice(0,14)+'.json','application/json',JSON.stringify(traceRecord(),null,2));
$('importLog').onclick=$('readLog').onclick=()=>dialog('import');
$('copyLog').onclick=()=>dialog('copy');$('review').onclick=()=>dialog('review');
$('doCopy').onclick=async()=>{
  try{await navigator.clipboard.writeText($('pasteBox').value);$('transferStatus').textContent='已复制。'}
  catch{$('pasteBox').focus();$('pasteBox').select();$('pasteBox').setSelectionRange(0,$('pasteBox').value.length);$('transferStatus').textContent='已选中内容，请使用系统复制。'}
};
$('useCuts').onclick=()=>{if(result)$('ranges').value=result.spans.map(([a,b])=>rows[a].t.toFixed(3)+'-'+rows[b].t.toFixed(3)).join(' ');invalidate()};
$('clearCuts').onclick=()=>{$('ranges').value='';invalidate()};
$('loadCase').onclick=async()=>{
  if(active)return;
  const index=Number($('caseList').value);
  if(![1,2,3,4].includes(index))return;
  const old=file,prev=imported;
  $('loadCase').disabled=$('caseList').disabled=true;
  try{
    const response=await fetch('traces/'+index+'.json');
    if(!response.ok)throw Error('无法加载示例视频，请重试。');
    const data=readData(await response.text());
    if(file!==old||imported!==prev||active)return;
    data.bench=index;await restoreRecord(data);
  }catch(err){fail(err.message)}
  finally{if(!active)$('loadCase').disabled=$('caseList').disabled=false}
};
