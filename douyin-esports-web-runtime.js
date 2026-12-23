/* Keep original geometry and keep the live controls when moving between views. */
(()=>{
 'use strict';
 const figures=[...document.querySelectorAll('.ec-figure')],viewer=document.querySelector('.ec-viewer'),demoViewer=document.querySelector('.ec-demo-viewer');if(!viewer)return;
 const stage=viewer.querySelector('.ec-viewer-stage'),page=viewer.querySelector('.ec-viewer-page'),demoStage=demoViewer.querySelector('.ec-demo-stage'),scroll=demoViewer.querySelector('.ec-demo-scroll'),demos=new Map();
 let index=0,opener,heldCanvas=null,heldDemo=null,demoOpener;
 const names={teams:'组建战队',schedule:'安排赛程',rating:'评星写评',duel:'填写比分',group:'勾选晋级'};
 const preparing=new WeakMap();
 function prepare(el){
  if(!el)return Promise.reject(new Error('No demo'));
  if(demos.has(el))return Promise.resolve(demos.get(el));if(preparing.has(el))return preparing.get(el);
  const promise=EsportsLoading.script('motion').then(async()=>{const poster=el.querySelector('.ecw-demo-poster');if(poster){poster.loading='eager';await poster.decode().catch(()=>{});}const api=EsportsMotion.mount(el);demos.set(el,api);return api;}).catch(error=>{preparing.delete(el);throw error;});preparing.set(el,promise);return promise;
 }
 document.querySelectorAll('[data-esports]').forEach(el=>EsportsLoading.observe(el.closest('.ecw-unit'),()=>prepare(el)));
 const scale=f=>{const c=f.querySelector(':scope > .ec-canvas');if(c)c.style.transform=`scale(${f.getBoundingClientRect().width/1920}) translateY(-${f.dataset.ecwStart||0}px)`;};
 const resize=new ResizeObserver(entries=>entries.forEach(e=>scale(e.target)));figures.forEach(f=>{resize.observe(f);scale(f);});
 function fit(){if(!viewer.open)return;const w=Math.min(stage.clientWidth,stage.clientHeight*16/9);page.style.width=w+'px';page.style.height=w*9/16+'px';scale(page);}
 new ResizeObserver(fit).observe(stage);
 function restoreCanvas(){if(!heldCanvas)return;heldCanvas.home.prepend(heldCanvas.el);scale(heldCanvas.home);heldCanvas=null;}
 let showing=0;
 async function show(i){
  const ticket=++showing;restoreCanvas();index=Math.max(0,Math.min(figures.length-1,i));
  const originals=await EsportsLoading.json('originals');if(ticket!==showing)return;
  const template=document.createElement('template');template.innerHTML='<div class="ec-canvas">'+originals[index].html+'</div>';
  page.replaceChildren(template.content.firstElementChild);page.querySelectorAll('img').forEach(im=>im.loading='eager');
  viewer.querySelector('[data-ec-prev]').disabled=index===0;viewer.querySelector('[data-ec-next]').disabled=index===figures.length-1;
  viewer.querySelector('[data-ec-title]').textContent=figures[index].getAttribute('aria-label');viewer.querySelector('[data-ec-number]').textContent=`${index+1} / ${figures.length}`;fit();
 }
 document.querySelectorAll('.ec-page-tools').forEach(tools=>{const f=document.getElementById(tools.dataset.ecPage);tools.querySelector('[data-ec-zoom]')?.addEventListener('click',e=>{opener=e.currentTarget;show(figures.indexOf(f));viewer.showModal();document.body.classList.add('has-ec-viewer');fit();});tools.querySelector('[data-ec-replay]')?.addEventListener('click',()=>f.querySelectorAll('[data-esports]').forEach(el=>prepare(el).then(api=>api.replay()).catch(()=>{})));tools.querySelectorAll('[data-ec-demo]').forEach(button=>button.addEventListener('click',()=>{const el=f.querySelector(`[data-esports="${button.dataset.ecDemo}"]`);demoOpener=button;heldDemo={el,home:el.parentElement};demoStage.append(el);demoViewer.querySelector('[data-ec-demo-title]').textContent=names[button.dataset.ecDemo];demoViewer.showModal();document.body.classList.add('has-ec-viewer');prepare(el).then(api=>api.interact?.()).catch(()=>{});requestAnimationFrame(()=>{scroll.scrollLeft=Math.max(0,(demoStage.scrollWidth-scroll.clientWidth)/2);});}));});
 viewer.querySelector('[data-ec-close]').addEventListener('click',()=>viewer.close());viewer.querySelector('[data-ec-prev]').addEventListener('click',()=>show(index-1));viewer.querySelector('[data-ec-next]').addEventListener('click',()=>show(index+1));viewer.querySelector('[data-ec-fit]').addEventListener('click',e=>{const on=viewer.classList.toggle('is-enlarged');e.currentTarget.textContent=on?'适应窗口':'原尺寸';e.currentTarget.setAttribute('aria-pressed',String(on));fit();});
 viewer.addEventListener('keydown',e=>{if(e.target.closest('[data-esports],input,textarea,select'))return;if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();show(index+(e.key==='ArrowRight'?1:-1));}});
 viewer.addEventListener('close',()=>{showing++;restoreCanvas();page.replaceChildren();document.body.classList.remove('has-ec-viewer');opener?.focus({preventScroll:true});});
 demoViewer.querySelector('[data-ec-demo-close]').addEventListener('click',()=>demoViewer.close());demoViewer.querySelector('[data-ec-demo-replay]').addEventListener('click',()=>{if(heldDemo)prepare(heldDemo.el).then(api=>api.replay()).catch(()=>{});});demoViewer.addEventListener('close',()=>{if(heldDemo){heldDemo.home.append(heldDemo.el);heldDemo=null;}document.body.classList.remove('has-ec-viewer');demoOpener?.focus({preventScroll:true});});
})();
