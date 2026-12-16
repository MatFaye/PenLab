// Local-only entry point for new footage. The legacy path is for packaged demonstrations.
(function(root){
'use strict';
const tr=(zh,en)=>document.documentElement.lang==='en'?en:zh;
const panel=document.createElement('dialog');panel.id='studio';panel.setAttribute('aria-labelledby','stTitle');
document.body.append(panel);
let source,src,record,service,reader,views,controller,key,video,last,version=0;
function stop(){
  controller?.abort();controller=null;
  service?.close();service=null;reader?.close();reader=null;key=null;
}
function clear(){
  ++version;stop();
  if(video){video.ontimeupdate=video.onerror=video.onloadedmetadata=video.onclick=null;video.pause();video.removeAttribute('src');video.load()}
  if(src)URL.revokeObjectURL(src);
  video=src=source=record=last=views=null;
}
panel.onclose=clear;
function bridge(signal){
  let worker,main,receive,fail,started=false;
  const ready=new Promise(resolve=>{
    const fallback=()=>{worker?.terminate();worker=null;main=new StrictRunner();resolve()};
    try{
      worker=new Worker('strict-worker.js');
      worker.onmessage=({data})=>{
        if(data.ready){started=true;resolve();return}
        if(data.error)fail(Error(data.error));else receive(data.value);
      };
      worker.onerror=e=>{e.preventDefault();if(started)fail?.(Error('worker'));else fallback()};
    }catch{fallback()}
    signal.addEventListener('abort',resolve,{once:true});
  });
  return {
    async send(msg){
      await ready;ensure(signal);
      if(main)return main.process(msg);
      return new Promise((ok,no)=>{
        receive=ok;fail=no;worker.postMessage(msg,msg.op==='frame'?[msg.data.buffer]:msg.audio?[msg.audio.buffer]:[]);
      });
    },
    close(){worker?.terminate();fail?.(abort());main=null}
  };
}
function status(text,error=false){$('stStatus').textContent=text;$('stStatus').classList.toggle('bad',error)}
function explain(e){
  const errors={
    barrel:tr('笔杆跟踪丢失。请让更多笔杆入镜，或在首帧标出笔杆方向。','Barrel lost. Show more of the shaft or mark its axis in the first frame.'),
    strokes:tr('笔画为空、过多或坐标格式有误。','Missing, excessive or invalid strokes.'),
    grouping:tr('每字笔画数之和应等于总笔画数，且不能跨镜头。','Counts must match the total strokes and respect shot boundaries.'),
    words:tr('每词字母数之和应等于字母总数。','Word lengths must add up to the number of letters.'),
    motion:tr('没有检测到可用笔画。请检查裁切，或关闭声音后再试。','No usable strokes. Check the crop or try without audio.'),
    model:tr('模型尚未缓存，联网打开一次后再试。','Missing model. Open the app online once to cache it.'),
    small:tr('保留画面太小。请选取至少 64 像素的短边。','The cropped image needs at least 64 pixels on its shorter edge.'),
    time:tr('请在视频内选择 0.25 到 30 秒的片段。','Choose an interval of 0.25 to 30 seconds within the video.'),
    marks:tr('请沿笔杆从下往上选两个相距较远的点。','Mark two separated points from lower to upper shaft.'),
    depth:tr('外推距离请填 0 至 1080。','Choose a projection depth between 0 and 1080.')
  };
  status(errors[e.message]||tr('无法分析，请确认视频、时间范围及本地模型。','Check the video format, interval and local models.')+' ('+String(e.message).slice(0,95)+')',true);
}
function show(){
  panel.innerHTML=`
  <div class="stHead"><div><small>PENLAB　/　${tr('仅看笔杆 · 实验版','BARREL ONLY · BETA')}</small>
  <h2 id="stTitle">${record?tr('用笔画重新识别','Read saved strokes'):tr('选择可用画面','Choose the visible area')}</h2></div>
  <button id="stClose" aria-label="${tr('关闭','Close')}">×</button></div>
  <div class="stDesk ${record?'stSolo':''}">
  <fieldset id="stPreview" ${record?'hidden':''}>
    <div class="stMedia"><div id="stFrame"><video id="stFilm" playsinline muted preload="auto"></video><div id="stMask">${tr('不参与分析','Excluded')}</div></div></div>
    <div class="stRow"><button class="linkBtn" id="stPlay">${tr('播放 / 暂停','Play / pause')}</button><output id="stClock"></output></div>
    <input type="range" id="stSeek" aria-label="${tr('查看视频','Scrub video')}" min="0" step=".01" value="0">
    <label class="stRow" for="stCrop">${tr('保留画面上方','Keep top of frame')}<output id="stPct">40%</output></label>
    <input type="range" id="stCrop" min="10" max="100" step="1" value="40">
    <p>${tr('移动滑块，检查整个片段。若视频已裁好，可保留 100%。','Check the full interval with the slider. Keep 100% only for footage that is already safe.')}</p>
    <div class="stFields"><label>${tr('开始时间（秒）','Start (s)')}<input id="stFrom" type="number" min="0" step=".01" value="0"></label>
    <label>${tr('结束时间（秒）','End (s)')}<input id="stTo" type="number" min="0" step=".01"></label></div>
  </fieldset>
  <div>
    <fieldset id="stParams">
    <label>${tr('书写语言','Writing language')}<select id="stLang"><option value="en">${tr('英文','English')}</option><option value="zh">${tr('中文','Chinese')}</option></select></label>
    <div ${record?'hidden':''}>
      <label class="stConfirm"><input type="checkbox" id="stOK">${tr('已检查整段，保留区看不到笔尖、影子或字迹。','I checked the whole crop. The tip, shadows and ink are hidden throughout.')}</label>
      <label><input type="checkbox" id="stSound" checked>${tr('利用书写声切笔画','Use writing sounds to split strokes')}</label>
    </div>
    <details id="stExtra" ${record?'open':''}><summary>${tr('调整分组与方向','Adjust groups and orientation')}</summary>
    <label><input id="stCheck" type="checkbox" checked>${tr('比较不同切法和外推距离','Compare timing and projection variants')}</label>
    <label><input id="stQuick" type="checkbox">${tr('快速预览（主图 4 种画法，默认 12 种）','Quick preview (4 main styles, default 12)')}</label>
    <label id="stFreeLabel"><input id="stFree" type="checkbox">${tr('不用英文词表（姓名或自造词）','Skip dictionary for names or new words')}</label>
    <label>${tr('每字笔画数，留空自动估计','Strokes per character, blank for auto')}<input id="stGroups" placeholder="2 1 1 2" autocomplete="off"></label>
    <label id="stWordLabel">${tr('每词字母数，留空自动分词','Letters per word, blank for auto')}<input id="stWords" placeholder="5 5" autocomplete="off"></label>
    <div ${record&&!record.clip?'hidden':''}>
    <div class="stFields"><label>${tr('顺时针旋转（°）','Clockwise (°)')}<input type="number" id="stAngle" placeholder="${tr('自动','Auto')}"></label>
    <label>${tr('外推距离','Projection depth')}<input type="number" id="stDepth" min="0" max="1080" placeholder="${tr('自动','Auto')}"></label></div>
    <p class="stHint">${tr('画面宽度按 1080 计。距离从保留区下边界算起。','Distance below the crop, in units of 1/1080 of its width.')}</p>
    <button ${record?'hidden':''} class="linkBtn" id="stPick" >${tr('首帧标出笔杆方向','Mark the shaft in the first frame')}</button>
    <p id="stMarkNote" class="stHint"></p></div></details>
    </fieldset>
    <div class="stTools"><button class="primary" id="stGo" disabled>${tr('开始识别','Analyze')}</button><button id="stStop" class="outline" hidden>${tr('停止','Stop')}</button></div>
    <progress id="stBar" value="0" max="100" hidden></progress><div role="status" id="stStatus"></div>
    <p class="stHint">${tr('本机运算。画面只取分界线上方，模型无法判断遮挡是否完整。连笔、反光和说话声都可能影响结果。','Processed locally. Only the crop reaches the tracker. Check the mask yourself. Joined strokes, reflections and voices can affect the result.')}</p>
  </div></div>
  <div id="stResult" hidden>
    <small>${tr('候选结果 · 请复核','PREDICTION · REVIEW BEFORE USE')}</small><div id="stAnswer"></div>
    <p id="stOther"></p><p id="stMethod"></p>
    <p id="stRaw"></p><p id="stSecond"></p>
    <div id="stDrawing"><canvas id="stRender" width="1320" height="268" aria-label="${tr('识字模型使用的轨迹','Strokes used by OCR')}"></canvas>
    <p class="stHint" id="stRendered"></p></div>
    <details id="stCompare"><summary>${tr('查看不同切法的结果','Compare readings')}</summary>
      <p class="stHint">${tr('点按一行切换上图。三列依次为切法与外推距离、首选、原始读图与票数。','Select a row to change the plot. Columns show timing and depth, first choice, then direct reading and votes.')}</p>
      <div id="stViews"></div>
      <p class="stHint">${tr('每行是一次重画。票数只说明同一段视频对参数有多敏感，不代表正确概率。','Rows are redraws of one recording. Agreement measures sensitivity, not accuracy.')}</p>
    </details>
    <details id="stGlyphs"><summary>${tr('分字查看与导出说明','Individual strokes and export details')}</summary>
    <canvas id="stChart" width="1320" height="280" aria-label="${tr('分字显示的笔画轨迹','Estimated strokes by character')}"></canvas>
    <p id="stInfo"></p><p class="stHint" id="stNote"></p></details>
    <div class="stTools"><button class="primary" id="stSave">${tr('导出笔画 JSON','Save strokes JSON')}</button>
    <button class="outline" id="stFull">${tr('完整记录','Full JSON')}</button>
    <button class="outline" id="stCopy">${tr('复制给 AI','Copy for review')}</button></div>
    <textarea id="stManual" readonly hidden></textarea>
    <p class="stHint" id="stPrivacy">${tr('笔画文件只包含有序坐标。完整记录还含逐帧笔杆位置、音量特征和候选。分享前请检查内容。','Strokes contain ordered coordinates. The full record adds barrel poses, audio levels and predictions. Review before sharing.')}</p>
  </div>`;
  $('stClose').onclick=()=>{if(panel.close)panel.close();else{panel.removeAttribute('open');clear()}};
  last=null;key=null;if(panel.showModal)panel.showModal();else panel.setAttribute('open','');
  panel.scrollTop=0;
}
function plot(r){
  const c=$('stChart'),g=c.getContext('2d'),n=r.counts.length,cols=Math.min(n,Math.max(3,Math.floor(c.clientWidth/92)));
  const W=c.width/cols,H=Math.round(Math.min(W,340));c.height=H*Math.ceil(n/cols);
  let j=0;
  r.counts.forEach((count,i)=>{
    const x=W*(i%cols),y=H*Math.floor(i/cols),a=r.strokes.slice(j,j+count);j+=count;
    const u=a.flat().map(p=>p.x),v=a.flat().map(p=>p.y),l=Math.min(...u),t=Math.min(...v),w=Math.max(...u)-l,h=Math.max(...v)-t;
    const s=Math.min(W*.76/Math.max(.01,w),H*.68/Math.max(.01,h));
    g.strokeStyle='#e4eaf6';g.lineWidth=1.5;g.strokeRect(x,y,W,H);
    g.fillStyle='#596d93';g.font='500 '+Math.round(H*.115)+'px system-ui';g.fillText(i+1+'',x+H*.06,y+H*.15);
    g.lineWidth=H*.022;g.lineCap=g.lineJoin='round';
    for(const [k,stroke] of a.entries()){
      g.strokeStyle=['#234bef','#0c8877','#b46123','#6546b8'][k%4];g.beginPath();
      for(const p of stroke)g.lineTo(x+W/2+(p.x-l-w/2)*s,y+H*.54+(p.y-t-h/2)*s);
      if(stroke.length===1)g.lineTo(x+W/2+.1,y+H*.54);
      g.stroke();
    }
  });
}
function drawOCR(strokes,label,button){
  const c=$('stRender'),g=c.getContext('2d');
  const xs=strokes.flat().map(p=>p[0]),ys=strokes.flat().map(p=>p[1]);
  const left=Math.min(...xs),top=Math.min(...ys),w=Math.max(...xs)-left,h=Math.max(...ys)-top;
  const scale=Math.min((c.width-108)/Math.max(w,.001),(c.height-50)/Math.max(h,.001));
  const x=v=>(v-left-w/2)*scale+c.width/2,y=v=>(v-top-h/2)*scale+c.height/2;
  g.clearRect(0,0,c.width,c.height);
  g.fillStyle='#e0e7f6';
  for(let a=20;a<c.width;a+=32)for(let b=20;b<c.height;b+=32)g.fillRect(a,b,3,3);
  g.lineWidth=8;g.lineCap=g.lineJoin='round';
  for(const [i,stroke] of strokes.entries()){
    if(!stroke.length)continue;
    g.strokeStyle=i%2?'#147869':'#224ad7';g.beginPath();
    for(const [u,v] of stroke)g.lineTo(x(u),y(v));
    g.stroke();g.beginPath();g.arc(x(stroke[0][0]),y(stroke[0][1]),6.5,0,Math.PI*2);g.fillStyle='#ea763c';g.fill();
  }
  $('stRendered').textContent=label+tr('　橙点为每段起点。','　Orange dots mark starts.');
  for(const el of $('stViews').children)el.setAttribute('aria-pressed',String(el===button));
}
function display(r){
  last=r;$('stResult').hidden=false;
  $('stAnswer').textContent=r.candidates[0]||'—';
  $('stOther').textContent=r.candidates.slice(1).join('　·　');
  $('stRaw').textContent=tr('不查词表　','Without dictionary　')+(r.raw||'—');
  const lines=r.ocr?.lines||[];
  $('stMethod').classList.toggle('stWeak',!r.ocr||r.ocr.unstable);
  $('stMethod').textContent=!r.ocr?tr('OCR 未能读出，显示备用识别结果。','OCR unavailable or empty. Showing the secondary reading.'):
    'PP-OCRv6 · '+(lines.some(l=>l.dict)?tr('结合词表','Dictionary assisted'):tr('直接读图','Direct reading'))+
    (r.ocr.unstable?tr(' · 切法有分歧，请核对',' · Estimates disagree. Review the trace.'):'');
  $('stSecond').hidden=!r.ocr;
  $('stSecond').textContent=tr('轨迹模型参考　','Trajectory model　')+(r.secondary.candidates[0]||'—');
  $('stCompare').hidden=$('stDrawing').hidden=!lines.length;
  $('stCompare').open=false;
  $('stGlyphs').open=!lines.length;
  $('stGlyphs').ontoggle=()=>{if($('stGlyphs').open)plot(r)};
  const labels={core:tr('声音核心','Audio core'),audio:tr('声音区间','Audio span'),groups:tr('分组','Groups'),contacts:tr('分笔','Contacts'),depth:tr('外推','Depth'),import:tr('导入','Import')};
  $('stViews').textContent='';
  for(const [i,line] of lines.entries()){
    for(const [j,u] of line.views.entries()){
      const row=document.createElement('button');row.type='button';
      const label=labels[u.method]||u.method.replace('edge',tr('边界 ','Edge '));
      for(const item of [(lines.length>1?(i+1)+' · ':'')+label+(u.below!=null?' / '+u.below:''),u.words[0]||u.text||'—',(u.text||'—')+' · '+u.votes+'/'+u.of]){
        const el=document.createElement('span');el.textContent=item;row.append(el);
      }
      const first=u.words[0]||u.text||'—';
      const name=(lines.length>1?(i+1)+' · ':'')+label+(u.below!=null?' / '+u.below:'')+' → '+first;
      row.onclick=()=>drawOCR(views[i][j].strokes,name,row);
      row.setAttribute('aria-pressed','false');
      $('stViews').append(row);
    }
  }
  $('stInfo').textContent=tr('每字笔画数　','Strokes per character　')+r.counts.join(' · ')+tr('　共 ','　Total ')+r.strokes.length;
  const method={import:tr('导入笔画','Imported strokes'),audio:tr('声音分段','Audio timing'),motion:tr('无可用声音，仅按运动分段','Motion only, no usable audio')};
  $('stNote').textContent=method[r.gate]+(r.frames?'　·　'+r.frames+tr(' 帧',' frames')+'　·　'+tr('跟踪覆盖 ','Track coverage ')+Math.round(100*r.coverage)+'%':'')+tr('　各字独立缩放，颜色区分笔画。','　Each glyph is scaled separately. Color marks stroke boundaries.');
  if(lines.length){
    const line=lines[0],preferred=line.views.findIndex(u=>(u.words[0]||u.text).toLowerCase()===line.candidates[0].toLowerCase());
    $('stViews').children[Math.max(0,preferred)].click();
  }
  $('stManual').hidden=true;if($('stGlyphs').open)plot(r);
  $('stResult').scrollIntoView({block:'nearest'});
}
function bind(){
  const anchors=[];let selecting=false,loaded=!!record,busy=false;
  const allowed=()=>{$('stGo').disabled=busy||!loaded||!record&&!$('stOK').checked||selecting};
  const lock=b=>{
    busy=b;$('stPreview').disabled=$('stParams').disabled=b;$('stStop').hidden=$('stBar').hidden=!b;allowed();
  };
  const reset=(forget=false)=>{
    $('stOK').checked=false;allowMarks(false);if(forget){anchors.length=0;$('stMarkNote').textContent=''}
    $('stResult').hidden=true;allowed();
  };
  function allowMarks(a){selecting=a;video.style.cursor=a?'crosshair':'';allowed()}
  video=$('stFilm');
  $('stLang').onchange=()=>{$('stFreeLabel').hidden=$('stWordLabel').hidden=$('stLang').value==='zh';$('stResult').hidden=true};
  $('stOK').onchange=allowed;
  $('stParams').oninput=()=>{$('stResult').hidden=true};
  $('stSave').onclick=()=>save('penlab-strokes.json','application/json',JSON.stringify(last.strokes));
  $('stFull').onclick=()=>save('penlab-rod.json','application/json',JSON.stringify(last));
  $('stCopy').onclick=async()=>{
    const area=$('stManual'),hint=$('stPrivacy');
    const msg=tr('按顺序核对以下笔画，坐标向右、向下增大。请先独立给出候选，再列出可疑的分段。','Review these ordered strokes, with x right and y down. Give an independent reading, then flag doubtful boundaries.')+'\n'+JSON.stringify({lang:last.opts.lang,counts:last.counts,words:last.words,strokes:last.strokes});
    try{await navigator.clipboard.writeText(msg);hint.textContent=tr('已复制笔画与分组，不含原候选。','Strokes and grouping copied without predictions.')}
    catch{area.hidden=false;area.value=msg;area.select();hint.textContent=tr('请用系统复制。','Use the system copy command.')}
  };
  const resize=()=>{
    if(!video?.videoWidth||!$('stFrame'))return;
    const stage=$('stFrame').parentElement,scale=Math.min(stage.clientWidth/video.videoWidth,stage.clientHeight/video.videoHeight);
    $('stFrame').style.width=video.videoWidth*scale+'px';$('stFrame').style.height=video.videoHeight*scale+'px';
  };
  if(record){
    $('stLang').value=record.opts?.lang==='en'?'en':'zh';
    $('stGroups').value=Array.isArray(record.counts)?record.counts.join(' '):'';
    $('stWords').value=Array.isArray(record.words)?record.words.join(' '):'';
    if(record.opts){
      const o=record.opts;
      $('stCheck').checked=o.check!==false;$('stQuick').checked=!!o.quick;$('stFree').checked=!!o.free;
      if(record.clip){
        $('stAngle').value=o.rotation==='auto'?'':o.rotation||'';
        $('stDepth').value=o.depth??'';
        $('stGroups').value=o.grouping||'';$('stWords').value=o.words||'';
      }
    }
    $('stLang').onchange();status((record.strokes||record).length+tr(' 笔已载入，请核对分组。',' strokes loaded. Check grouping.'));
    allowed();
  }else{
    video.onloadedmetadata=()=>{
      if(!Number.isFinite(video.duration)||!video.videoWidth){explain(Error('time'));return}
      loaded=true;$('stSeek').max=video.duration;$('stTo').value=Math.min(30,video.duration).toFixed(2);
      $('stClock').textContent='0.00 / '+fmt(video.duration);resize();allowed();
    };
    video.onerror=()=>{if(video?.getAttribute('src'))explain(Error('video'))};
    const observe=typeof ResizeObserver==='function'?new ResizeObserver(resize):null;
    observe?.observe($('stFrame').parentElement);panel.addEventListener('close',()=>observe?.disconnect(),{once:true});
    video.ontimeupdate=()=>{$('stClock').textContent=video.currentTime.toFixed(2)+' / '+fmt(video.duration);$('stSeek').value=video.currentTime};
    $('stPlay').onclick=()=>{if(!selecting)video.paused?video.play().catch(explain):video.pause()};
    $('stSeek').oninput=()=>{if(!selecting){video.pause();video.currentTime=+$('stSeek').value}};
    $('stCrop').oninput=()=>{
      const pct=+$('stCrop').value;
      $('stPct').textContent=pct+'%';$('stMask').style.height=(100-pct)+'%';$('stMask').hidden=pct===100;reset(true);
    };
    $('stCrop').oninput();
    for(const id of ['stFrom','stTo'])$(id).oninput=()=>reset(true);
    $('stPick').onclick=()=>{
      if(!loaded)return;
      anchors.length=0;allowMarks(!selecting);
      video.pause();video.currentTime=+$('stFrom').value||0;
      $('stMarkNote').textContent=selecting?tr('请点选下方笔杆，再选上方笔杆。再按按钮可取消。','Tap the lower shaft, then the upper shaft. Press again to cancel.'):tr('已切换为自动跟踪。','Automatic tracking.');
      if(selecting)$('stFrame').scrollIntoView({block:'center'});
    };
    video.onclick=e=>{
      if(!selecting||busy||video.seeking)return;
      const m=video.getBoundingClientRect(),x=(e.clientX-m.left)/m.width,y=(e.clientY-m.top)/m.height;
      if(y>=+$('stCrop').value/100)return;
      if(anchors.length&&y>=anchors[0].y){explain(Error('marks'));return}
      anchors.push({x,y});
      if(anchors.length===2){allowMarks(false);$('stMarkNote').textContent=tr('已选择两个笔杆点。','Two shaft points selected.');status('')}
      else $('stMarkNote').textContent=tr('请点选上方笔杆。','Now tap the upper shaft.');
    };
    video.src=src;video.load();
  }
  $('stStop').onclick=()=>{stop();lock(false);status(tr('已停止','Stopped'))};
  $('stGo').onclick=async()=>{
    if(busy||!record&&!$('stOK').checked)return;
    const current=version;
    let signal;
    const bar=$('stBar');
    try{
      lock(true);video.pause();$('stResult').hidden=true;bar.value=0;
      const lang=$('stLang').value,opts={lang,grouping:$('stGroups').value,words:lang==='zh'?'':$('stWords').value,rotation:$('stAngle').value||'auto',depth:$('stDepth').value,
        quick:$('stQuick').checked,free:$('stFree').checked,check:$('stCheck').checked};
      const lo=+$('stFrom').value,hi=Math.min(video.duration,+$('stTo').value),pct=+$('stCrop').value,enable=$('stSound').checked;
      const k=JSON.stringify([lo,hi,pct,enable,anchors]);
      const cached=service&&key===k;
      if(!cached){stop();controller=new AbortController();service=bridge(controller.signal)}
      signal=controller.signal;
      let msg={op:'estimate',opts};
      if(record){msg={op:'import',data:record,opts}}
      else if(!cached){
        if(!(lo>=0&&hi-lo>=.25&&hi-lo<=30.00001))throw Error('time');
        const W=video.videoWidth,H=Math.floor(video.videoHeight*pct/100),s=Math.min(1,576/Math.max(W,H)),w=Math.round(W*s),h=Math.round(H*s);
        if(Math.min(w,h)<64)throw Error('small');
        const marks=anchors.map(a=>({x:a.x*w,y:a.y*video.videoHeight*h/H}));
        if(marks.length===2&&(marks[0].y-marks[1].y<8||Math.hypot(marks[1].x-marks[0].x,marks[1].y-marks[0].y)<20))throw Error('marks');
        status(tr('读取片段和声音…','Reading video and audio…'));
        const audio=sound(lo,hi,signal,source,video,src,enable).catch(()=>null);
        await service.send({op:'start',w,h,anchors:marks});ensure(signal);
        // Copy exactly the approved rows at 1:1 before filtering. A resizer must
        // never interpolate a pixel from just below the user's fixed boundary.
        const crop=document.createElement('canvas'),sample=document.createElement('canvas');
        crop.width=W;crop.height=H;sample.width=w;sample.height=h;
        const a=crop.getContext('2d',{alpha:false}),b=sample.getContext('2d',{alpha:false,willReadFrequently:true});
        const n=Math.round((hi-lo)*30);
        let data=new Uint8Array(w*h*2);
        try{
          for(let i=0;i<n;i++){
            ensure(signal);
            const t=lo+i/30,target=Math.min(hi-.0005,t+1/60);
            if(video.seeking||Math.abs(video.currentTime-target)>.00001||video.readyState<2){
              const ready=waitFor(video,'seeked',signal,15000);video.currentTime=target;await ready;
            }
            if(video.readyState<2)await waitFor(video,'loadeddata',signal);
            ensure(signal);a.drawImage(video,0,0,W,H,0,0,W,H);b.drawImage(crop,0,0,w,h);
            PenRod.pack(b.getImageData(0,0,w,h).data,data);
            const result=await service.send({op:'frame',data,time:t});
            data=result.data;ensure(signal);
            if(i%3===0||i+1===n){
              bar.value=93*(i+1)/n;status(tr('跟踪笔杆　','Tracking barrel　')+(i+1)+' / '+n);
              await new Promise(resolve=>setTimeout(resolve,0));
            }
          }
        }finally{crop.width=crop.height=sample.width=sample.height=0}
        const snd=await audio;ensure(signal);
        if(snd)Object.assign(msg,snd);
      }
      ensure(signal);bar.value=95;status(tr('正在组合笔画…','Reading strokes…'));
      const r=await service.send(msg);ensure(signal);key=k;
      const alt=r.trials?.[0]||r;
      r.secondary={raw:alt.raw,candidates:alt.candidates,depth:alt.depth};
      status(tr('正在载入本机识字模型…','Loading local OCR…'));
      try{
        const {Reader,design}=await import('./ocr/motion.js');ensure(signal);views=design(r,opts);
        if(!reader)reader=new Reader();
        r.ocr=await reader.read(r,opts,(i,n)=>{
          ensure(signal);bar.value=95+4*i/n;status(tr('重画并识别　','Reading rendered strokes　')+i+' / '+n);
        });
        ensure(signal);
        r.candidates=r.ocr.candidates;r.raw=r.ocr.raw;
      }catch(err){
        ensure(signal);reader?.close();reader=null;
        r.candidates=r.secondary.candidates;r.raw=r.secondary.raw;
        r.ocrError=String(err.message).slice(0,250);
      }
      bar.value=100;
      status('');$('stGo').textContent=tr('重新识别','Analyze again');
      $('stTitle').textContent=tr('笔画与识别结果','Strokes and readings');
      display({...r,opts,selection:record?null:{lo,hi,pct,enable,anchors:anchors.slice()}});
    }catch(e){
      if(current===version&&!signal?.aborted){stop();explain(e)}
    }finally{if(current===version&&(!signal?.aborted||!controller))lock(false)}
  };
}
root.PenStudio={
  video(f){clear();source=f;src=URL.createObjectURL(f);show();bind()},
  tryImport(text){
    if(text.length>2*1024*1024)return false;
    let data;try{data=JSON.parse(text)}catch{return false}
    if(!Array.isArray(data?.strokes)&&!(Array.isArray(data)&&Array.isArray(data[0])&&data[0][0]?.x!=null))return false;
    if($('transfer').open)$('transfer').close();
    const input=data.opts||{},clip=data.clip?PenStrict.checkedClip(data.clip):null;
    const opts={lang:input.lang,check:input.check!==false,quick:input.quick===true,free:input.free===true};
    for(const k of ['rotation','depth','grouping','words']){
      if(typeof input[k]==='string'||Number.isFinite(input[k]))opts[k]=String(input[k]).slice(0,2000);
    }
    fresh();clear();record={strokes:data.strokes||data,clip,opts};
    if(Array.isArray(data.counts)&&data.counts.length<=300&&data.counts.every(Number.isInteger))record.counts=data.counts;
    if(Array.isArray(data.words)&&data.words.length<=300&&data.words.every(Number.isInteger))record.words=data.words;
    show();bind();return true;
  }
};
})(globalThis);
