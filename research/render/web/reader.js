/* Offline handwriting reader for recovered pen strokes. Runs in a module worker and never touches the network after loading.
   const w=new Worker('reader.js',{type:'module'});
   w.postMessage({id:1,load:{base:'assets/',words:'../model/words.txt'}});
   w.postMessage({id:2,strokes:[[[x,y],...],...],letters:5});   letters: count from the sound, used as a hint, or omit for free text (Chinese, phrases)
   Reply: {id,text,votes,of,words,ms} or {id,error}. Strokes are in writing order, y down, with pen-up travel left out. */
import * as ort from './assets/ort.js';
const STYLES=[];for(const w of [4,7])for(const h of [64,110])for(const k of [.8,1,1.25])STYLES.push([w,h,k]);
let net,chars,byLength,az;
async function load({base='assets/',words}){
  const get=async(u,as)=>{const r=await fetch(u);if(!r.ok)throw Error('missing '+u);return r[as]()};
  const [wasm,model,list,lex]=await Promise.all([get(base+'ort.wasm','arrayBuffer'),get(base+'reader.onnx','arrayBuffer'),get(base+'chars.txt','text'),words?get(words,'text'):'']);
  ort.env.wasm.wasmBinary=wasm;ort.env.wasm.numThreads=1;                       // no cross-origin isolation in the app shells
  net=await ort.InferenceSession.create(new Uint8Array(model),{executionProviders:['wasm'],graphOptimizationLevel:'all'});
  chars=['',...list.split('\n').map(s=>s.replace(/\r$/,'')),' '];
  az=Array.from('abcdefghijklmnopqrstuvwxyz',c=>chars.flatMap((x,i)=>x===c||x===c.toUpperCase()?[i]:[]));
  byLength={1:Array.from('abcdefghijklmnopqrstuvwxyz')};for(const s of lex.split(/\s+/))if(/^[a-z]{2,12}$/.test(s))(byLength[s.length]??=[]).push(s);
}
// Same picture as read.py, drawn straight at the 48-pixel height the model expects.
function picture(strokes,[w,h,k]){
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;for(const s of strokes)for(const [x,y] of s){x0=Math.min(x0,x*k);x1=Math.max(x1,x*k);y0=Math.min(y0,y);y1=Math.max(y1,y)}
  const p=Math.max(14,h>>2),H=h+2*p,z=h/Math.max(y1-y0,1e-6),q=48/H,W=Math.min(1600,Math.max(48,Math.round((Math.max((x1-x0)*z,h)+2*p)*q)));
  const c=new OffscreenCanvas(W,48).getContext('2d',{willReadFrequently:true});c.fillStyle='#fff';c.fillRect(0,0,W,48);c.lineWidth=w*q;c.lineCap=c.lineJoin='round';c.strokeStyle='#000';
  for(const s of strokes){c.beginPath();s.forEach(([x,y],i)=>c[i?'lineTo':'moveTo'](((x*k-x0)*z+p)*q,((y-y0)*z+p)*q));c.stroke()}
  const d=c.getImageData(0,0,W,48).data,n=W*48,t=new Float32Array(3*n);for(let i=0;i<n;i++)t[i]=t[n+i]=t[2*n+i]=d[4*i]/127.5-1;
  return new ort.Tensor('float32',t,[1,3,48,W]);
}
function greedy(p,T,C){
  let s='',prev=0,sum=0,n=0;for(let t=0;t<T;t++){let b=0,v=-1;for(let c=0,o=t*C;c<C;c++)if(p[o+c]>v){v=p[o+c];b=c}if(b&&b!==prev){s+=chars[b];sum+=v;n++}prev=b}
  return [s,n?sum/n:0];
}
// Log probability of each word of one length under the model's frame-wise output.
function ctc(p,T,C,words,total){
  const L=words[0].length,q=new Float64Array(T*26),blank=new Float64Array(T),B=new Float64Array(L+1),N=new Float64Array(L+1);
  for(let t=0;t<T;t++){blank[t]=p[t*C]+1e-7;for(let a=0;a<26;a++){let s=1e-7;for(const i of az[a])s+=p[t*C+i];q[t*26+a]=s}}
  for(let w=0;w<words.length;w++){
    const s=words[w];B.fill(0);N.fill(0);B[0]=1;let lg=0;
    for(let t=0;t<T;t++){
      let z=0;
      for(let j=L;j>=0;j--){
        const n=j?q[t*26+s.charCodeAt(j-1)-97]*(N[j]+B[j-1]+(j>1&&s[j-1]===s[j-2]?0:N[j-1])):0;B[j]=blank[t]*(B[j]+N[j]);N[j]=n;z+=B[j]+n;
      }
      for(let j=0;j<=L;j++){B[j]/=z;N[j]/=z}lg+=Math.log(z);
    }
    total[w]+=lg+Math.log(B[L]+N[L]+1e-300);
  }
}
async function read({strokes,letters,styles}){
  const use=(strokes||[]).filter(s=>s.length>1);if(!use.length)return {text:'',votes:0,of:0,words:[]};
  const sets=letters?[-2,-1,0,1,2].map(d=>({d,words:byLength[letters+d]})).filter(s=>s.words).map(s=>({...s,total:new Float64Array(s.words.length)})):[],count={},best={},list=styles?styles.map(i=>STYLES[i]):STYLES;
  for(const st of list){
    const r=await net.run({[net.inputNames[0]]:picture(use,st)}),o=r[net.outputNames[0]],[,T,C]=o.dims,[s,v]=greedy(o.data,T,C);
    count[s]=(count[s]||0)+1;best[s]=Math.max(best[s]||0,v);for(const s of sets)ctc(o.data,T,C,s.words,s.total);o.dispose?.();
  }
  const text=Object.keys(count).sort((a,b)=>count[b]-count[a]||best[b]-best[a])[0];
  return {text,votes:count[text],of:list.length,words:sets.flatMap(({d,words,total})=>Array.from(total,(v,i)=>[v/list.length-1.5*Math.abs(d),words[i]]).sort((a,b)=>b[0]-a[0]).slice(0,5)).sort((a,b)=>b[0]-a[0]).slice(0,5).map(x=>x[1])};
}
let queue=Promise.resolve();
onmessage=({data})=>{queue=queue.then(async()=>{
  const t=performance.now();
  try{const r=data.load?(await load(data.load),{ready:true}):await read(data);postMessage({id:data.id,...r,ms:Math.round(performance.now()-t)})}
  catch(e){postMessage({id:data.id,error:String(e.message||e)})}
})};
