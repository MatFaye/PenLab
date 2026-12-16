/* No pixel, file, transcript, candidate or previous OCR output is sent to the OCR worker.
   All hypotheses derive from pose, timing and optional user settings. */
import {layout} from './layout.js';
const QUICK=[1,4,7,10];
export function shaft(clip,shots){
  const {rows,w,h}=clip,s=1080/w;
  return {height:h*s,t:rows.map((_,i)=>i/30),shots:shots.map(v=>[v.a,v.b]),
    point:rows.map(r=>[s*r.x,s*r.y]),axis:rows.map(r=>r.valid?[s*r.ax,s*r.ay]:null)};
}
const mapXY=strokes=>strokes.map(p=>p.map(v=>[v.x,v.y]));
function intervals(r,opts){
  const split=r.spans.map(v=>[v.a,v.b]);
  const grouped=[];let i=0;
  for(const n of r.counts){
    const first=r.spans[i],last=r.spans[i+n-1];
    grouped.push([first.a,last.b]);i+=n;
  }
  // A dot or a crossbar is a separate pen contact even if grouping joins it to a stem.
  // A second rendering tests whether a brief dropout was really a lift.
  const sound=r.gate==='audio'?Pen.soundCuts(r.clip.db):[];
  const consistent=sound.length===grouped.length&&sound.every(([a,b],k)=>a<=grouped[k][1]&&b>=grouped[k][0]);
  const continuous=r.shots.length===1;
  const english=opts.lang==='en'&&!opts.grouping;
  const main=english?(continuous&&consistent?sound:grouped):split;
  const core=r.spans.map(v=>[v.first,v.last]);
  return {main,split,core,grouped,method:main===sound?'audio':main===split?'contacts':'groups'};
}
export function design(r,opts){
  const zh=opts.lang==='zh',locked=opts.depth!=null&&opts.depth!=='',depth=locked?Number(opts.depth):140;
  const quick=opts.quick?QUICK:undefined;
  const jobs=[],lengths=zh?[r.counts.length]:r.words;
  const track=r.clip?shaft(r.clip,r.shots):null,timing=track?intervals(r,opts):null;
  let g=0,first=0;
  for(const length of lengths){
    const count=r.counts.slice(g,g+length).reduce((a,b)=>a+b,0);
    const letters=zh||opts.free||length>12?undefined:length;
    const plans=[],seen=new Set();
    const add=(method,strokes,styles,spans,below)=>{
      if(!strokes.length)return;
      const key=JSON.stringify(strokes);if(seen.has(key))return;
      seen.add(key);
      plans.push({method,strokes,styles,letters,spans,below});
    };
    if(track){
      const take=src=>src.slice(first,first+count);
      const spans=timing.main===timing.split?take(timing.main):timing.main.slice(g,g+length);
      const draw=(p,d)=>layout(track,p,{below:d,rotation:opts.rotation||'auto',level:!zh&&length>=3});
      add(timing.method,draw(spans,depth),quick,spans,depth);
      if(opts.check!==false){
        // Preserve disconnected strokes. Test a tighter audio gate, keeping all decisions in the log.
        const alt=timing.main===timing.split?take(timing.core):take(timing.split);
        add(timing.main===timing.split?'core':'contacts',draw(alt,depth),QUICK,alt,depth);
        if(r.gate==='audio'&&timing.main!==timing.split){
          const core=take(timing.core);
          add('core',draw(core,depth),QUICK,core,depth);
        }
        // Symmetric uncertainty in the audio/video edge timing at 30 Hz.
        // Do not join adjacent characters or leak pixels across cuts.
        if(r.gate==='audio'&&!zh&&timing.main!==timing.split){
          for(const pad of [-2,-1,1,2]){
            const candidate=spans.map(([a,b],i)=>{
              const shot=r.shots.find(v=>v.a<=a&&v.b>=b);
              if(!shot)return [a,b];
              const left=Math.max(shot.a,(timing.main[g+i-1]?.[1]??-1)+1);
              const right=Math.min(shot.b,(timing.main[g+i+1]?.[0]??r.frames)-1);
              return [Math.max(left,a-pad),Math.min(right,b+pad)];
            });
            if(candidate.some(([a,b],i)=>b-a<3||i&&a<=candidate[i-1][1]))continue;
            add('edge'+(pad>0?'+':'')+pad,draw(candidate,depth),QUICK,candidate,depth);
          }
        }
        if(!locked)for(const d of [60,300])add('depth',draw(spans,d),QUICK,spans,d);
      }
    }else add('import',mapXY(r.strokes.slice(first,first+count)),quick);
    if(!plans.length)throw Error('strokes');
    jobs.push(plans);g+=length;first+=count;
  }
  return jobs;
}
// Compare correlated hypotheses. Count first choices, then break ties by weighted reciprocal rank.
// Raw readings stay available even outside the lexicon. No scores from the fallback enter this vote.
function vote(views){
  const scores=new Map(),literal=new Map(),wins=new Map();
  for(const r of views){
    const weight=r===views[0]?2:1;
    const options=r.words.length?r.words:r.readings.map(v=>v[0]);
    for(const [i,word] of options.entries()){
      if(!word.trim())continue;
      if(!i&&r.words.length)wins.set(word,(wins.get(word)||0)+1);
      const contribution=r.words.length?1/(i+1):r.readings[i][1]/r.of;
      scores.set(word,(scores.get(word)||0)+weight*contribution);
    }
    for(const [s,n] of r.readings)if(s.trim())literal.set(s,(literal.get(s)||0)+weight*n/r.of);
  }
  const ranked=m=>[...m].sort((a,b)=>b[1]-a[1]).map(s=>s[0]);
  const raw=ranked(literal)[0]||'',words=ranked(scores).sort((a,b)=>(wins.get(b)||0)-(wins.get(a)||0)),top=words[0]||'';
  const dict=!!views[0].words.length,weight=views.length+1;
  // Mixed case and names survive when the direct renderings agree.
  if(dict&&/^[a-zA-Z]+$/.test(raw)){
    if(top===raw.toLowerCase()&&literal.get(raw)/weight>=.5)words[0]=raw;
    else if(!words.includes(raw.toLowerCase())&&literal.get(raw)/weight>=.8)words.unshift(raw);
  }
  const candidates=[...new Set(words)].slice(0,5);
  const agreed=views.filter(v=>(v.words[0]||v.text).toLowerCase()===candidates[0]?.toLowerCase()).length;
  return {candidates,raw,agreed,views,dict};
}
export class Reader{
  constructor(){
    this.id=0;
    this.worker=new Worker(new URL('./reader.js',import.meta.url),{type:'module'});
    this.worker.onmessage=({data})=>{
      if(data.id!==this.id)return;
      if(data.error)this.reject(Error(data.error));else this.resolve(data);
    };
    this.worker.onerror=e=>{e.preventDefault();this.reject?.(Error(e.message||'worker'))};
  }
  call(payload){
    const id=++this.id;
    return new Promise((ok,no)=>{
      const timer=setTimeout(()=>{this.worker.terminate();no(Error('OCR timeout'))},240000);
      this.resolve=v=>{clearTimeout(timer);ok(v)};
      this.reject=e=>{clearTimeout(timer);no(e)};
      this.worker.postMessage({id,...payload});
    });
  }
  close(){this.worker.terminate();this.reject?.(new DOMException('Stopped','AbortError'))}
  async read(r,opts,tick=()=>{}){
    if(!this.loaded){
      await this.call({load:{base:'assets/',words:'../../model/words.txt'}});this.loaded=true;
    }
    const jobs=design(r,opts),total=jobs.flat().length,lines=[];let k=0;
    for(const plans of jobs){
      const views=[];
      for(const plan of plans){
        tick(++k,total);
        const {id,...reply}=await this.call({strokes:plan.strokes,letters:plan.letters,styles:plan.styles});
        views.push({...reply,method:plan.method,spans:plan.spans,below:plan.below});
      }
      const line=vote(views);
      if(!line.candidates.length)throw Error('empty OCR');
      lines.push(line);
    }
    const first=lines.map(l=>l.candidates[0]);
    const candidates=[first.join(' ')];
    for(let j=1;j<5;j++)for(const [i,l] of lines.entries())if(l.candidates[j]&&candidates.length<5){
      const alt=first.slice();alt[i]=l.candidates[j];candidates.push(alt.join(' '));
    }
    return {engine:'PP-OCRv6_rec_small / fp16 / ort-web 1.31.1',revision:'4b7f7c7+PenLab.1',
      lines,candidates,raw:lines.map(l=>l.raw).join(' '),unstable:lines.some(l=>l.agreed<=l.views.length/2)};
  }
}
