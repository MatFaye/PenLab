'use strict';
// The same execution path is used with or without Worker support.
globalThis.PenRunner=class {
  constructor(cooperate=false){this.cooperate=cooperate}
  async load(){
    if(!this.model){
      const get=async path=>{
        const r=await fetch('model/'+path);
        if(!r.ok)throw Error('未能取回字母模型或词库。请检查网络后重试。');
        return r.arrayBuffer();
      };
      const [weights,dict,frequency,compact]=await Promise.all([get('letters.bin'),get('words.txt'),get('freq.bin'),get('compact.bin')]);
      const next=new Pen.Model(weights,new Uint8Array(dict),new Uint8Array(frequency));
      next.fast=new Pen.Model(compact,null);
      this.model=next;
    }
  }
  async run({op,w,h,anchors,gray,t,audio,rate,offset,opts,rows,db},progress){
    if(op==='start'){
      this.tr=new Pen.Track(w,h,anchors);this.db=null;return true;
    }
    if(op==='frame'){
      const row=this.tr.feed(gray,t);return {row,gray};
    }
    if(op==='restore'){this.tr={pts:rows};this.db=db;return true}
    if(op==='estimate'){
      if(audio)this.db=Pen.audiospans(audio,rate,offset,this.tr.pts);
      await this.load();
      const result=await Pen.infer(this.model,this.tr.pts,this.db,opts,progress,this.cooperate);
      // Sensitivity is independent of the main ranking. Keep the requested geometry unchanged.
      if(opts.extra>0&&this.tr.pts[0]?.second&&result.spans.length){
        result.sensitivity=[];
        for(const f of [.75,1.25]){
          const extra=Math.min(8,opts.extra*f);
          const trial=await Pen.infer(this.model,this.tr.pts,this.db,{...opts,extra},()=>{},this.cooperate);
          result.sensitivity.push({extra,first:trial.candidates[0]||null});
        }
      }
      return {...result,db:this.db};
    }
    if(op==='release'){this.tr=null;this.db=null;return true}
  }
};
