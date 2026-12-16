/* Input contract: only constant-cropped frames, or ordered strokes without images.
   All cutoffs below are in 30 Hz analysis frames. No filename or answer inputs. */
(function(root){
'use strict';
const median=PenRod.median,alpha=PenRobust.alphabet,deg=Math.PI/180;
const quant=(a,p)=>a.slice().sort((x,y)=>x-y)[Math.floor((a.length-1)*p)];
const box=p=>{
  const x=p.map(v=>v.x),y=p.map(v=>v.y),l=Math.min(...x),r=Math.max(...x),t=Math.min(...y),b=Math.max(...y);
  return {l,r,t,b,x:(l+r)/2,y:(t+b)/2,w:r-l,h:b-t,size:Math.hypot(r-l,b-t)};
};
function shots(rows,rotation){
  const s=[];
  for(let i=0;i<rows.length;i++){
    const r=rows[i];if(!r.valid||Math.abs(r.ay)<.1)continue;
    if(!s.length||r.cut||s.at(-1).b<i-1)s.push({a:i,b:i});else s.at(-1).b=i;
  }
  return s.filter(({a,b})=>b-a>=5).map(({a,b})=>{
    const base=rows.slice(a,Math.min(a+5,b+1));
    const angle=rotation==null||rotation==='auto'?median(base.map(v=>Math.atan2(-v.ay,v.ax)/deg))+45:Number(rotation);
    if(!Number.isFinite(angle))throw Error('rotation');
    return {a,b,angle};
  });
}
function project({w,h,rows},shots,depth){
  const track=Array(rows.length).fill(null);
  for(const [j,{a,b,angle}] of shots.entries()){
    const r=rows[a],k=(h+depth*w/1080-r.y)/r.ay;
    const c=Math.cos(angle*deg)*324/w,s=Math.sin(angle*deg)*324/w;
    for(let i=a;i<=b;i++){
      const v=rows[i],x=v.x-r.x+k*(v.ax-r.ax),y=v.y-r.y+k*(v.ay-r.ay);
      track[i]={x:c*x-s*y,y:s*x+c*y,q:v.q,t:v.t,shot:j};
    }
  }
  return track;
}
// Adjacent audible samples give strokes. Silence or very little contrast switches to motion only.
function segment(track,shots,db){
  const lo=db?.length?quant(db,.20):0,hi=db?.length?quant(db,.88):0;
  const sound=hi-lo>=6&&hi>-95,th=lo+.45*(hi-lo),parts=[];
  for(const [shot,{a,b}] of shots.entries()){
    const spans=[];
    if(sound){
      let last=null;
      for(let i=a;i<=b;i++)if(db[i]>th&&(i<b&&db[i+1]>th||i>a&&db[i-1]>th)){
        if(!last||i-last[1]>2){last=[i,i];spans.push(last)}else last[1]=i;
      }
    }else{
      const p=track.slice(a,b+1);
      for(const [l,r] of Pen.pauses(p))spans.push([a+l,a+r]);
      if(!spans.length&&box(p).size>5)spans.push([a,b]);
    }
    for(let j=0;j<spans.length;j++){
      const [l,r]=spans[j];
      const start=Math.max(a,l-1,(spans[j-1]?.[1]??a-2)+2);
      const end=Math.min(b,r+2,(spans[j+1]?.[0]??b+2)-2);
      if(end<=start)continue;
      parts.push({a:start,b:end,first:l,last:r,shot,points:track.slice(start,end+1).map(({x,y})=>({x,y}))});
    }
  }
  return {parts,gate:sound?'audio':'motion',threshold:sound?th:null};
}
function sequence(parts,opts){
  const groups=[],zh=opts.lang==='zh',sizes=String(opts.grouping||'').trim();
  if(sizes){
    let i=0;
    for(const part of sizes.split(/[\s,，]+/)){
      const k=Number(part);
      if(!Number.isInteger(k)||k<1||i+k>parts.length||parts[i].shot!==parts[i+k-1].shot)throw Error('grouping');
      groups.push(parts.slice(i,i+k));i+=k;
    }
    if(i!==parts.length)throw Error('grouping');
  }else{
    for(const p of parts){
      const g=groups.at(-1),prev=g?.at(-1);
      let join=false;
      if(prev&&prev.shot===p.shot){
        const first=box(g.flatMap(x=>x.points)),second=box(p.points);
        const gap=p.first-prev.last,scale=Math.max(.01,first.size,second.size);
        const inside=second.x>=first.l-.13*scale&&second.x<=first.r+.13*scale;
        const near=second.l-first.r<.19*scale&&second.r-first.l>-.15*scale;
        const brief=prev.first!=null&&p.first!=null&&gap<=7;
        // Short takes and densely edited takes often encode one isolated glyph.
        const short=gap>=0&&p.last-g[0].first<52&&gap<21;
        if(zh)join=g.length<32&&(gap<=15||!Number.isFinite(gap))&&(near||g.length===1&&gap<=4);
        else {
          const dot=inside&&gap<=18&&second.size<first.size*.45&&second.b<first.y;
          const cross=inside&&gap<=18&&first.h>2*first.w&&second.w>2*second.h;
          join=brief||dot||cross||short&&opts.takes;
        }
      }
      if(join)g.push(p);else groups.push([p]);
    }
  }
  if(!groups.length||groups.length>80)throw Error('strokes');
  const breaks=new Set(),words=String(opts.words||'').trim();
  if(!zh&&words){
    let n=0;
    for(const v of words.split(/[\s,，]+/)){
      if(!Number.isInteger(+v)||+v<1)throw Error('words');
      n+=+v;if(n<groups.length)breaks.add(n);
    }
    if(n!==groups.length)throw Error('words');
  }else if(!zh){
    const boxes=groups.map(g=>box(g.flatMap(x=>x.points)));
    const size=median(boxes.map(x=>x.size))||1;
    for(let i=1;i<boxes.length;i++){
      const u=groups[i-1].at(-1),v=groups[i][0];
      if(v.shot===u.shot&&(boxes[i].l-boxes[i-1].r>size*.66||v.first-u.last>26))breaks.add(i);
    }
  }
  const out=[];
  for(let i=0;i<groups.length;i++){
    if(i===0||breaks.has(i))out.push([]);
    out.at(-1).push(groups[i]);
  }
  return {counts:groups.map(g=>g.length),words:out.map(w=>w.length),out};
}
function smooth(p){
  return p.map((v,i)=>{const a=p[i-1]||v,b=p[i+1]||v;return {x:(a.x+2*v.x+b.x)/4,y:(a.y+2*v.y+b.y)/4}});
}
function character(model,g){
  const p=g.flatMap(x=>x.points),a=smooth(p);
  const variants=[p,a,...(p.length>=9?[smooth(p.slice(1,-1)),smooth(p.slice(0,-2))]:[])];
  const z=Array(52).fill(0);
  for(const v of variants)model.robust.score(v).forEach((s,i)=>z[i]+=s/variants.length);
  const log=z.slice(0,26).map((s,i)=>Math.log(Math.max(1e-9,s+z[i+26])));
  if(p.length>=4&&model.legacy){
    const svm=Pen.windowScores(p.length<=25?model.legacy.fast:model.legacy,p,0,p.length-1,p.length<=25);
    for(let i=0;i<26;i++)log[i]=Math.log(.6*Math.exp(svm[i])+.4*Math.exp(log[i]));
  }
  const cased=i=>alpha[z[i+26]>Math.max(z[i],.08)?i+26:i];
  const best=log.map((s,i)=>[cased(i),s]).sort((a,b)=>b[1]-a[1]).slice(0,5);
  return {log,cased,best};
}
function latin(model,groups){
  const c=groups.map(g=>character(model,g)),n=c.length,raw=c.map(b=>b.best[0][0]).join('');
  if(n===1)return {raw,options:c[0].best.map(([text,score])=>({text,score})),letters:[c[0].best]};
  const list=model.legacy&&n<=12?Pen.bestWords(model.legacy,c.map(x=>x.log),[],.7):[];
  const rawScore=c.reduce((a,b)=>a+b.best[0][1],0);
  // The literal spelling can win even when no dictionary entry matches.
  if(!list.some(x=>x.word===raw.toLowerCase()))list.push({word:raw.toLowerCase(),score:rawScore-(list.length?1.4+1.15*n:0)});
  list.sort((a,b)=>b.score-a.score);
  const options=list.map(({word,score})=>({text:Array.from(word,(l,i)=>c[i].cased(l.charCodeAt(0)-97)).join(''),score}));
  return {raw,options,letters:c.map(x=>x.best)};
}
async function read(model,parts,opts={},yieldStep=async()=>{}){
  const {counts,words,out}=sequence(parts,opts);
  if(opts.lang==='zh'){
    const lists=[];
    for(const g of out[0]){
      if(g.length>44)throw Error('grouping');
      lists.push(model.reader.read(g.map(p=>p.points),10));await yieldStep();
    }
    if(lists.some(l=>!l.length))return {counts,words,raw:'',candidates:[],perChar:lists,score:null};
    const result=model.reader.phrase(lists);
    return {counts,words,raw:lists.map(a=>a[0].char).join(''),candidates:result.map(a=>a.text),perChar:lists,score:result[0].score/lists.length};
  }
  let beam=[{text:'',score:0}],raw=[],perChar=[];
  for(const g of out){
    const r=latin(model,g);raw.push(r.raw);perChar.push(...r.letters);
    beam=beam.flatMap(b=>r.options.map(c=>({text:(b.text?b.text+' ':'')+c.text,score:b.score+c.score}))).sort((a,b)=>b.score-a.score).slice(0,5);
    await yieldStep();
  }
  return {counts,words,raw:raw.join(' '),candidates:beam.map(x=>x.text),perChar,score:beam[0].score/counts.length};
}
function validated(strokes){
  if(!Array.isArray(strokes)||!strokes.length||strokes.length>300)throw Error('strokes');
  let size=0;
  return strokes.map(p=>{
    if(!Array.isArray(p)||!p.length||(size+=p.length)>24000)throw Error('strokes');
    return {shot:0,points:p.map(v=>{
      if(!v||![v.x,v.y].every(x=>Number.isFinite(x)&&Math.abs(x)<1e7))throw Error('strokes');
      return {x:v.x,y:v.y};
    })};
  });
}
async function fromStrokes(model,data,opts={},step){
  const parts=validated(data.strokes||data);
  if(!opts.grouping&&Array.isArray(data.counts))opts={...opts,grouping:data.counts.join(' ')};
  if(!opts.words&&Array.isArray(data.words))opts={...opts,words:data.words.join(' ')};
  return {...await read(model,parts,opts,step),strokes:parts.map(p=>p.points),gate:'import'};
}
async function run(model,clip,opts={},step){
  const s=shots(clip.rows,opts.rotation);
  // A continuous line provides a second orientation cue in addition to the shaft.
  // Use only horizontal progress sustained over several distinct writing bursts.
  if((!opts.rotation||opts.rotation==='auto')&&s.length===1&&clip.db){
    const u=project(clip,s,140),centres=Pen.soundCuts(clip.db).map(([a,b])=>u.slice(a,b+1).filter(Boolean)).filter(p=>p.length).map(box);
    if(centres.length>=4){
      const slopes=[];
      for(let i=0;i<centres.length-2;i++)for(let k=i+2;k<centres.length;k++){
        const x=centres[k].x-centres[i].x,y=centres[k].y-centres[i].y;
        slopes.push(Math.atan2(y,x)/deg);
      }
      const shift=median(slopes);
      if(Math.abs(shift)<45&&centres.at(-1).x-centres[0].x>median(centres.map(v=>v.size))*1.5)s[0].angle-=shift;
    }
  }
  const ok=clip.rows.filter(v=>v.q>=.63&&v.valid).length/clip.rows.length;
  if(!s.length||ok<.45)throw Error('barrel');
  const choices=opts.depth!=null&&opts.depth!==''?[Number(opts.depth)]:opts.lang==='zh'?[140]:[140,60,220,300];
  const trials=[];
  for(const depth of choices){
    if(!Number.isFinite(depth)||depth<0||depth>1080)throw Error('depth');
    const track=project(clip,s,depth);
    const {parts,gate,threshold}=segment(track,s,clip.db);
    if(!parts.length||parts.every(p=>box(p.points).size<1.8))continue;
    let r;
    try{r=await read(model,parts,{...opts,takes:s.length>2||clip.rows.length<75},step)}
    catch(e){
      if(!trials.length||!['grouping','words'].includes(e.message))throw e;
      continue;
    }
    trials.push({...r,depth,gate,threshold,spans:parts.map(({a,b,first,last,shot})=>({a,b,first,last,shot})),strokes:parts.map(v=>v.points)});
  }
  if(!trials.length)throw Error('motion');
  // Independently choose the second opinion. OCR always receives the default
  // physical projection and grouping, never a selection based on letter scores.
  const main=trials[0];
  trials.sort((x,y)=>y.score-x.score);
  return {...main,secondDepth:trials[0].depth,version:'penlab-rod-2',shots:s,coverage:ok,frames:clip.rows.length,
    trials:trials.map(({depth,score,raw,candidates,counts})=>({depth,score,raw,candidates,counts}))};
}
function checkedClip(data){
  const {rows,w,h,db}=data;
  const validSize=x=>Number.isInteger(x)&&x>=64&&x<=576;
  const bad=()=>{throw Error('strokes')};
  if(!validSize(w)||!validSize(h)||!Array.isArray(rows)||rows.length<6||rows.length>901)bad();
  if(db!=null&&(!Array.isArray(db)||db.length!==rows.length||db.some(x=>!Number.isFinite(x)||Math.abs(x)>400)))bad();
  const pts=rows.map((r,i)=>{
    if(r?.kind!=='barrel')bad();
    const {t,x,y,ax,ay,q,used,cut,valid}=r;
    if(![t,x,y,ax,ay,q,used].every(a=>Number.isFinite(a)&&Math.abs(a)<1e7)||Math.abs(t-rows[0].t-i/30)>.002)bad();
    if(typeof valid!=='boolean'||typeof cut!=='boolean')bad();
    return {t,x,y,ax,ay,q,used,cut,valid,kind:'barrel'};
  });
  return {rows:pts,w,h,db};
}
root.PenStrict={run,checkedClip,read,sequence,shots,project,segment,fromStrokes};
})(globalThis);
