'use strict';
importScripts('engine.js','runner.js');
const processor=new PenRunner();
self.onmessage=async e=>{
  const {id,task}=e.data;
  try {
    const data=await processor.run(task,progress=>postMessage({id,progress}));
    postMessage({id,data},data?.gray?[data.gray.buffer]:[]);
  } catch(err) {postMessage({id,error:String(err.message||err)})}
};
postMessage({ready:true});
