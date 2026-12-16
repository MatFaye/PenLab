/* Website only. The packaged hosts already ship their own local assets. */
(()=>{
  if (document.documentElement.classList.contains('bundled')) return;
  const slot = document.querySelector('.lead .kicker');
  const label = document.createElement('span');
  label.style.cssText = 'font:500 12px/1.45 system-ui,sans-serif;letter-spacing:0;color:#53617b;white-space:normal';
  slot.style.flexWrap = 'wrap';
  slot.append(label);
  label.setAttribute('role', 'status');
  const strings = {
    loading:['正在准备离线版…', 'Saving for offline use…'],
    ready:['可离线使用', 'Ready offline'],
    online:['未缓存，请保持联网', 'Online use only'],
    update:['关闭所有标签页后更新', 'Close all PenLab tabs to update']
  };
  let state = 'loading';
  function paint(next=state) {
    state = next;
    label.style.color = next==='ready' ? '#256555' : '#53617b';
    label.textContent = strings[next][document.documentElement.lang==='en'?1:0];
  }
  new MutationObserver(()=>paint()).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  if (!window.isSecureContext || !('serviceWorker' in navigator)) { paint('online'); return; }
  const sw = navigator.serviceWorker;
  paint();
  let sequence = 0;
  async function check(){
    const worker = sw.controller;
    if (!worker) return;
    const id = ++sequence;
    const channel = new MessageChannel();
    const timer = setTimeout(()=>{if(id===sequence)paint('online');channel.port1.close()},8000);
    channel.port1.onmessage = e=>{
      clearTimeout(timer);
      channel.port1.close();
      if (id === sequence) paint(e.data===true ? 'ready' : 'online');
    };
    worker.postMessage('penlab:ready',[channel.port2]);
  }
  sw.addEventListener('controllerchange',check);
  window.addEventListener('pageshow',check);
  async function setup() {
    try {
      const reg = await sw.register('./sw.js',{scope:'./',updateViaCache:'none'});
      function watch() {
        const next = reg.installing;
        if (!next) return;
        next.addEventListener('statechange',()=>{
          if(next.state==='redundant' && !sw.controller)paint('online');
          if(next.state==='installed' && sw.controller && reg.waiting)paint('update');
        });
      }
      reg.addEventListener('updatefound',watch);
      watch();
      if (sw.controller) await check();
      if (reg.waiting && sw.controller) paint('update');
    } catch { paint('online'); }
  }
  setTimeout(()=>{if(state==='loading')paint('online')},90000);
  setup();
  window.addEventListener('online',()=>{if(state==='online')setup()});
})();
