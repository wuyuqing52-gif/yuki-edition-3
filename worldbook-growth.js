/* Preserve the original 1920×1080 composition at every viewport size. */
(() => {
  const figures=[...document.querySelectorAll('.wb-figure')],viewer=document.querySelector('.wb-viewer');if(!viewer)return;
  const stage=viewer.querySelector('.wb-viewer-stage'),page=viewer.querySelector('.wb-viewer-page');let index=0,opener;
  function scale(figure){const canvas=figure.querySelector(':scope > .wb-canvas');if(canvas)canvas.style.transform=`scale(${figure.getBoundingClientRect().width/1920})`;}
  const resize=new ResizeObserver(entries=>entries.forEach(({target})=>scale(target)));figures.forEach(f=>{resize.observe(f);scale(f);});
  function fit(){if(!viewer.open)return;const w=Math.min(stage.clientWidth,stage.clientHeight*16/9);page.style.width=w+'px';page.style.height=w*9/16+'px';scale(page);}
  new ResizeObserver(fit).observe(stage);
  function show(value){index=Math.max(0,Math.min(figures.length-1,value));page.replaceChildren(figures[index].querySelector('.wb-canvas').cloneNode(true));page.querySelectorAll('img').forEach(im=>{im.loading='eager';});viewer.querySelector('[data-wb-prev]').disabled=index===0;viewer.querySelector('[data-wb-next]').disabled=index===figures.length-1;viewer.querySelector('[data-wb-page]').textContent=`${String(index).padStart(2,'0')} / 28`;fit();}
  figures.forEach((f,i)=>f.querySelector('[data-wb-zoom]').addEventListener('click',e=>{opener=e.currentTarget;show(i);viewer.showModal();document.body.classList.add('has-wb-viewer');fit();}));
  viewer.querySelector('[data-wb-close]').addEventListener('click',()=>viewer.close());viewer.querySelector('[data-wb-prev]').addEventListener('click',()=>show(index-1));viewer.querySelector('[data-wb-next]').addEventListener('click',()=>show(index+1));
  viewer.querySelector('[data-wb-fit]').addEventListener('click',e=>{const enlarged=viewer.classList.toggle('is-enlarged');e.currentTarget.textContent=enlarged?'适应窗口':'原尺寸';e.currentTarget.setAttribute('aria-pressed',String(enlarged));fit();});
  viewer.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();show(index+(e.key==='ArrowRight'?1:-1));}});viewer.addEventListener('close',()=>{document.body.classList.remove('has-wb-viewer');opener?.focus({preventScroll:true});});
})();
