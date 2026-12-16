/* Only the illustration uses the precomputed track. Inference is always from
 * the video or an explicitly selected record, never from this replay. */
(()=>{
  const el=id=>document.getElementById(id);
  if(['app.penlab.example','appassets.androidplatform.net'].includes(location.hostname)){
    document.documentElement.classList.add('bundled');
    document.querySelectorAll('a[target="_blank"]').forEach(a=>a.removeAttribute('target'));
  }
  const paths=Array.from(el('ink').children),pencil=el('pencil'),range=el('scrub');
  const {xy,angle,spans}=motionData;
  const last=xy.length-1;
  let current=last,handle=0;
  function render(i){
    if(i===current && +range.value===i)return;
    current=i;
    const [x,y]=xy[i];
    pencil.setAttribute('transform','translate('+x+' '+y+') rotate('+angle[i]+')');
    for(let k=0;k<paths.length;k++){
      const [a,b]=spans[k];
      paths[k].setAttribute('d',i<a?'':('M'+xy.slice(a,Math.min(i,b)+1).join(' ')));
    }
    range.value=i;
    el('clock').textContent=(i/30).toFixed(2)+' s';
  }
  function stop(){
    cancelAnimationFrame(handle);handle=0;
    el('pIcon').setAttribute('d','M7 4L20 12L7 20Z');
  }
  function play(){
    if(handle){stop();return}
    if(current===last)render(0);
    const start=performance.now()-1000*current/30;
    function move(t){
      if(document.hidden||el('intro').hidden){stop();return}
      const i=Math.max(0,Math.min(last,Math.floor((t-start)*.03)));
      render(i);if(i===last)stop();else handle=requestAnimationFrame(move);
    }
    el('pIcon').setAttribute('d','M5 4H10V20H5ZM14 4H19V20H14Z');
    handle=requestAnimationFrame(move);
  }
  range.oninput=()=>{stop();render(+range.value)};
  el('preview').onclick=play;
  el('diagram').addEventListener('click',play);
  const update=()=>{
    const busy=el('intro').hidden;
    document.body.classList.toggle('processing',busy);el('activeHeading').hidden=!busy;
    if(busy)stop();
  };
  new MutationObserver(update).observe(el('intro'),{attributes:true,attributeFilter:['hidden']});
  update();
})();
