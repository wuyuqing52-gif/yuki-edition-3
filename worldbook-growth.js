/* Preserve the original 1920×1080 composition at every viewport size. */
(() => {
  const figures=[...document.querySelectorAll('.wb-figure')],viewer=document.querySelector('.wb-viewer');if(!viewer)return;
  const stage=viewer.querySelector('.wb-viewer-stage'),page=viewer.querySelector('.wb-viewer-page');let index=0,opener;
  const reduced=matchMedia('(prefers-reduced-motion:reduce)'),demos=new Map();let frame=0;
  function paint(d,percent){
    if(d.percent===percent)return;d.percent=percent;const complete=percent===100;
    d.root.dataset.wbProgress=String(percent);d.root.classList.toggle('is-wb-progress-complete',complete);
    d.root.querySelectorAll('[data-wb-progress-status]').forEach(p=>p.textContent=`作品提炼${complete?'完成':'中'} · ${percent}%`);
    const button=d.root.querySelector('[data-wb-progress-complete]');if(button)button.disabled=!complete;
  }
  function active(d){return !reduced.matches&&!document.hidden&&d.visible&&d.root.isConnected&&(!viewer.open||viewer.contains(d.root));}
  function refresh(){
    let running=false;for(const d of demos.values()){const on=active(d);d.root.classList.toggle('is-wb-progress-paused',!on);if(!on)d.last=null;else running=true;}
    if(running&&!frame)frame=requestAnimationFrame(tick);
  }
  function tick(now){
    frame=0;let running=false;
    for(const d of demos.values()){
      if(!active(d)){d.last=null;continue;}running=true;
      if(d.last!==null)d.elapsed+=now-d.last;d.last=now;
      // Six seconds per cycle: 0.25s at 14%, 4.25s growth, 1.5s completed.
      const t=d.elapsed%6000;paint(d,t>=4500?100:14+Math.floor(86*Math.max(0,t-250)/4250));
    }
    if(running)frame=requestAnimationFrame(tick);
  }
  const visibility=new IntersectionObserver(entries=>{for(const e of entries){const d=demos.get(e.target);if(d)d.visible=e.isIntersecting;}refresh();},{threshold:0});
  function mount(scope){scope.querySelectorAll('[data-wb-progress-demo]').forEach(root=>{
    if(demos.has(root))return;const d={root,elapsed:0,last:null,percent:null,visible:false};demos.set(root,d);paint(d,reduced.matches?100:14);visibility.observe(root);
  });}
  function unmount(scope){for(const [root] of demos){if(scope.contains(root)){visibility.unobserve(root);demos.delete(root);}}refresh();}
  reduced.addEventListener('change',()=>{for(const d of demos.values()){d.elapsed=0;d.last=null;paint(d,reduced.matches?100:14);}refresh();});
  document.addEventListener('visibilitychange',refresh);mount(document);
  document.addEventListener('click',e=>{
    const button=e.target.closest('[data-wb-progress-complete]');if(!button||button.disabled)return;
    const source=button.closest('.wb-figure'),i=source?figures.indexOf(source):index,target=figures[i+1];
    if(viewer.open)viewer.close();target?.scrollIntoView({behavior:reduced.matches?'auto':'smooth',block:'start'});
  });
  function scale(figure){const canvas=figure.querySelector(':scope > .wb-canvas');if(canvas)canvas.style.transform=`scale(${figure.getBoundingClientRect().width/1920})`+(figure.dataset.wbgStart?` translateY(${-Number(figure.dataset.wbgStart)}px)`:'');}
  const resize=new ResizeObserver(entries=>entries.forEach(({target})=>scale(target)));figures.forEach(f=>{resize.observe(f);scale(f);});
  function fit(){if(!viewer.open)return;const w=Math.min(stage.clientWidth,stage.clientHeight*16/9);page.style.width=w+'px';page.style.height=w*9/16+'px';scale(page);}
  new ResizeObserver(fit).observe(stage);
  function show(value){index=Math.max(0,Math.min(figures.length-1,value));unmount(page);const source=figures[index].querySelector('template[data-wbg-original]')?.content.querySelector('.wb-canvas')||figures[index].querySelector('.wb-canvas');page.replaceChildren(source.cloneNode(true));page.querySelectorAll('img').forEach(im=>{im.loading='eager';});mount(page);viewer.querySelector('[data-wb-prev]').disabled=index===0;viewer.querySelector('[data-wb-next]').disabled=index===figures.length-1;viewer.querySelector('[data-wb-page]').textContent=`${figures[index].id.replace('wb-page-','')} / ${figures.at(-1).id.replace('wb-page-','')}`;fit();refresh();}
  figures.forEach((f,i)=>f.querySelector('[data-wb-zoom]').addEventListener('click',e=>{opener=e.currentTarget;show(i);viewer.showModal();document.body.classList.add('has-wb-viewer');fit();refresh();}));
  document.addEventListener('wbg:layout',()=>{for(const [root] of demos)if(!root.isConnected){visibility.unobserve(root);demos.delete(root);}mount(document);refresh();});
  viewer.querySelector('[data-wb-close]').addEventListener('click',()=>viewer.close());viewer.querySelector('[data-wb-prev]').addEventListener('click',()=>show(index-1));viewer.querySelector('[data-wb-next]').addEventListener('click',()=>show(index+1));
  viewer.querySelector('[data-wb-fit]').addEventListener('click',e=>{const enlarged=viewer.classList.toggle('is-enlarged');e.currentTarget.textContent=enlarged?'适应窗口':'原尺寸';e.currentTarget.setAttribute('aria-pressed',String(enlarged));fit();});
  viewer.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();show(index+(e.key==='ArrowRight'?1:-1));}});viewer.addEventListener('close',()=>{unmount(page);page.replaceChildren();document.body.classList.remove('has-wb-viewer');opener?.focus({preventScroll:true});refresh();});
})();
