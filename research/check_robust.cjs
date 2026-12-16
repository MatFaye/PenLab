// Run after train_robust.py. Test JS inference against every held-out prediction aggregate.
const fs=require('node:fs'),cp=require('node:child_process'),assert=require('node:assert/strict');
process.chdir(__dirname);
require('../docs/robust.js');
const report=require('./writer-test.json'),model=new PenRobust.Robust(fs.readFileSync('../docs/model/robust.bin'));
const r=cp.execFileSync('python',['-c',`
import numpy as np,sys
f=np.load('datasets/writer-check.npz')
for name in ['clean','0.05','0.1','0.15']:
 sys.stdout.buffer.write(np.c_[f[name],f['labels']].astype('<f4').tobytes())
`],{maxBuffer:8<<20});
const features=new Float32Array(r.buffer.slice(r.byteOffset,r.byteOffset+r.length));
let k=0;
for(const [name,expected] of Object.entries(report.augmented)){
  const counts={exact_case:0,folded:0,folded_top5:0};
  for(let i=0;i<report.n;i++){
    const z=model.predict(features.subarray(k,k+94)),y=features[k+94];k+=95;
    const idx=z.slice(0,26).map((s,j)=>[s+z[j+26],j]).sort((a,b)=>b[0]-a[0]);
    counts.exact_case+=+(z.indexOf(Math.max(...z))===y);
    counts.folded+=+(idx[0][1]===y%26);
    counts.folded_top5+=+idx.slice(0,5).some(([s,j])=>j===y%26);
  }
  console.log(name,counts);assert.deepEqual(counts,expected);
}
assert.equal(k,features.length);
