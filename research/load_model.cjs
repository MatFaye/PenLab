const fs=require('node:fs');
module.exports=(withCompact=true)=>{
  const m=new Pen.Model(fs.readFileSync('../docs/model/letters.bin').buffer,fs.readFileSync('../docs/model/words.txt'),fs.readFileSync('../docs/model/freq.bin'));
  if(withCompact)m.fast=new Pen.Model(fs.readFileSync('../docs/model/compact.bin').buffer,null);
  return m;
};
