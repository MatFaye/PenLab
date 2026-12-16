'use strict';
importScripts('engine.js','runner.js','robust.js','rod.js','hanzi.js','strict.js','strict-runner.js');
const session=new StrictRunner();
self.onmessage=async({data})=>{
  try{
    const value=await session.process(data);
    self.postMessage({value},data.op==='frame'?[value.data.buffer]:[]);
  }catch(e){self.postMessage({error:String(e.message)})}
};
self.postMessage({ready:true});
