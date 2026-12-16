'use strict';
// File identity is local to this tab. Neither labels nor filenames enter the recognition engine.
(()=>{
  const sample=new WeakMap(),list=$('challengeList');
  let expected=null,nonce=0;
  for(let i=1;i<=10;i++){
    const label=String(i).padStart(2,'0');
    list.add(new Option('MP4  ·  '+label,label));
  }
  $('tryBlind').onclick=async()=>{
    if(file||imported||active)return;
    const n=++nonce,tag=list.value;
    $('tryBlind').disabled=list.disabled=true;
    try{
      const res=await fetch('challenge/'+tag+'.mp4');
      if(!res.ok)throw Error();
      const media=await res.blob();
      if(n!==nonce||file||imported||active)return;
      sample.set(media,tag);
      await openFile(media,'PenLab · '+tag);
    }catch{fail('无法加载示例视频，请重试。')}
    finally{$('tryBlind').disabled=list.disabled=false}
  };
  const summary=()=>{
    const tag=sample.get(file);
    $('unlock').hidden=!tag||!result;
    if(!tag)return;
    const word=expected?.file===file?expected.label:null;
    $('reveal').hidden=!!word;
    $('correct').hidden=!word;
    if(word){
      $('correctWord').textContent=word;
      $('verdict').textContent=result?.candidates?.[0]===word?'首选命中':result?.candidates?.includes(word)?'前五命中':'未命中';
    }
  };
  new MutationObserver(summary).observe($('answer'),{attributes:true,attributeFilter:['hidden']});
  new MutationObserver(summary).observe($('picks'),{childList:true});
  $('reveal').onclick=async()=>{
    const media=file,tag=sample.get(media);if(!tag||!result||active)return;
    $('reveal').disabled=true;
    try{
      // Answers are only fetched after the user asks to reveal the match.
      const response=await fetch('challenge/key.json');
      if(!response.ok)throw Error();
      const value=(await response.json())[tag];
      if(!/^[a-z]{2,12}$/.test(value))throw Error();
      if(file===media){expected={file:media,label:value};summary()}
    }catch{fail('无法读取答案，请重试。')}
    finally{$('reveal').disabled=false}
  };
  $('blindLog').onclick=()=>{
    const {schema,engine,clip,units,rows,db,options}=traceRecord();
    dialog('copy');
    $('transferTitle').textContent='无答案记录';
    $('transferHint').textContent='已移除候选、补充词、手动分段和字母数。其他人可以独立导入重算。';
    $('pasteBox').value=JSON.stringify({schema,engine,clip,units,rows,db,options:{...options,words:'',ranges:'',count:0}});
  };
})();
