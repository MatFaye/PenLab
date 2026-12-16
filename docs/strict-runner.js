/* A worker and the cooperative fallback run the same tracker, weights and decoder. */
(function(root){
'use strict';
const next=()=>new Promise(f=>setTimeout(f,0));
async function get(path,text=false){
  const r=await fetch('model/'+path);if(!r.ok)throw Error('model');
  return text?r.text():r.arrayBuffer();
}
class StrictRunner{
  async model(lang){
    if(this.loaded===lang)return this.net;
    this.net=null;this.loaded=null;
    if(lang==='zh'){
      const [chars,words]=await Promise.all([get('zh/hanzi.bin'),get('zh/words.txt',true)]);
      this.net={reader:new PenStrokes.Reader(chars,words)};
    }else{
      const runner=new PenRunner();
      const [weights]=await Promise.all([get('robust.bin'),runner.load()]);
      this.net={robust:new PenRobust.Robust(weights),legacy:runner.model};
    }
    this.loaded=lang;return this.net;
  }
  async process(t){
    if(t.op==='start'){
      this.tr=new PenRod.RodTracker(t.w,t.h,t.anchors);this.db=null;return true;
    }
    if(t.op==='frame'){
      const row=this.tr.feed(t.data,t.time);return {row,data:t.data};
    }
    const net=await this.model(t.opts.lang);
    if(t.op==='import'&&t.data.clip){
      const clip=PenStrict.checkedClip(t.data.clip);
      return {...await PenStrict.run(net,clip,t.opts,next),clip};
    }
    if(t.op==='import')return PenStrict.fromStrokes(net,t.data,t.opts,next);
    if(t.audio)this.db=Pen.audiospans(t.audio,t.rate,t.offset,this.tr.pts);
    const clip={w:this.tr.w,h:this.tr.h,rows:this.tr.pts,db:this.db};
    return {...await PenStrict.run(net,clip,t.opts,next),clip};
  }
}
root.StrictRunner=StrictRunner;
})(globalThis);
