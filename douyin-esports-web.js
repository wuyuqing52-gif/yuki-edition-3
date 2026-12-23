/* Native page scrolling, a quiet chapter bar, and preserved source geometry. */
(()=>{
 'use strict';
 const nav=document.querySelector('.ecw-nav');if(!nav)return;
 const links=[...nav.querySelectorAll('a')],chapters=links.map(a=>document.querySelector(a.hash));
 const compact=matchMedia('(max-width:760px)'),reduced=matchMedia('(prefers-reduced-motion:reduce)'),story=document.querySelector('.ecw-story');
 const beats=[...story.querySelectorAll('.ecw-unit')],visual=story.querySelector('.ecw-story-visual');
 let pending=false,current=0,lockedUntil=0,release;
 story.classList.add('is-enhanced');story.dataset.active='0';
 function storyLayout(){
  if(compact.matches||reduced.matches){
   (story.querySelector('.ecw-ai-stage')||visual).style.top='';
   story.style.removeProperty('--ecw-entry-offset');return;
  }
  const bar=(parseFloat(getComputedStyle(nav).top)||0)+nav.offsetHeight;
  const height=visual.getBoundingClientRect().height;
  story.style.setProperty('--ecw-entry-offset',Math.max(0,(beats[0].getBoundingClientRect().height-height)/2)+'px');
  (story.querySelector('.ecw-ai-stage')||visual).style.top=Math.max(bar+20,bar+(innerHeight-bar-height)/2)+'px';
  const second=beats[1];second.style.setProperty('--ecw-ai-copy-top',Math.max(bar,bar+(innerHeight-bar-second.getBoundingClientRect().height)/2)+'px');
 }
 function storyUpdate(){
  if(compact.matches||reduced.matches||performance.now()<lockedUntil)return;
  const bar=(parseFloat(getComputedStyle(nav).top)||0)+nav.offsetHeight,rect=story.getBoundingClientRect();
  if(rect.bottom<=bar||rect.top>=innerHeight)return;
  const center=bar+(innerHeight-bar)/2,second=beats[1].getBoundingClientRect(),mid=second.top+second.height/2;
  const next=current===0?(mid<center+80?1:0):(mid>center+160?0:1);
  if(next!==current){current=next;story.dataset.active=String(next);lockedUntil=performance.now()+650;clearTimeout(release);release=setTimeout(schedule,680);}
 }
 const demoHomes=[...document.querySelectorAll('.ecw-figure > .ec-canvas [data-esports]')].map(node=>({node,home:node.parentElement,kind:node.dataset.esports}));
 function mobileLayout(){
  for(const {node,home,kind} of demoHomes){
   if(document.querySelector('.ec-demo-viewer').contains(node))continue;
   const target=compact.matches?document.querySelector(`[data-ecw-demo-home="${kind}"]`):home;
   if(target&&node.parentElement!==target){if(compact.matches)target.replaceChildren(node);else target.append(node);}
  }
  storyLayout();schedule();
 }
 compact.addEventListener('change',mobileLayout);reduced.addEventListener('change',mobileLayout);
 document.querySelector('.ec-demo-viewer').addEventListener('close',()=>requestAnimationFrame(mobileLayout));
 new ResizeObserver(storyLayout).observe(visual);mobileLayout();
 // One original group per state (dark + light card). Copies are inert and only
 // bridge the loop; hover never stops the continuous presentation.
 document.querySelectorAll('[data-ecw-marquee]').forEach(gallery=>{
  const viewport=gallery.querySelector('.ecw-state-list'),track=gallery.querySelector('.ecw-state-track'),button=gallery.querySelector('[data-ecw-marquee-pause]');
  const originals=[...track.children];let copies=[],period=0,position=0,visible=false,ready=false,paused=false,focused=false,manualUntil=0,frame=0,last=0,timer;
  function layout(){
   const previous=period;period=copies.length?copies[0].offsetLeft-originals[0].offsetLeft:0;
   if(period&&previous&&previous!==period){viewport.scrollLeft=(viewport.scrollLeft/previous%1)*period;position=viewport.scrollLeft;track.style.transform='';}
   sync();
  }
  function build(){
   copies.forEach(copy=>copy.remove());copies=[];
   if(!reduced.matches){copies=originals.map(node=>{const copy=node.cloneNode(true);copy.setAttribute('aria-hidden','true');copy.inert=true;copy.dataset.ecwClone='';track.append(copy);return copy;});}
   gallery.classList.toggle('is-enhanced',!reduced.matches);layout();sync();
  }
  function running(){return visible&&ready&&!document.hidden&&!reduced.matches&&!paused&&!focused&&performance.now()>=manualUntil&&period>0;}
  function tick(time){
   frame=0;if(!running()){last=0;return;}
   if(last){
    position=(position+Math.min(time-last,50)*.026)%period;viewport.scrollLeft=position;
    // scrollLeft is rounded on some browsers; retain the fractional motion.
    track.style.transform=`translate3d(${viewport.scrollLeft-position}px,0,0)`;
   }
   last=time;frame=requestAnimationFrame(tick);
  }
  function sync(){
   if(running()){if(!frame){position=viewport.scrollLeft;last=0;frame=requestAnimationFrame(tick);}}
   else{cancelAnimationFrame(frame);frame=0;last=0;track.style.transform='';}
  }
  function manual(){manualUntil=performance.now()+3500;clearTimeout(timer);sync();timer=setTimeout(sync,3550);}
  button.addEventListener('click',()=>{paused=!paused;button.setAttribute('aria-pressed',String(paused));button.textContent=paused?'继续滚动':'暂停滚动';sync();});
  viewport.addEventListener('pointerdown',manual,{passive:true});viewport.addEventListener('wheel',manual,{passive:true});
  viewport.addEventListener('focusin',()=>{focused=true;sync();});viewport.addEventListener('focusout',()=>{focused=false;sync();});
  new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;sync();},{threshold:.05}).observe(viewport);
  new ResizeObserver(layout).observe(viewport);reduced.addEventListener('change',build);document.addEventListener('visibilitychange',sync);
  EsportsLoading.observe(gallery.closest('.ecw-unit'),()=>{build();EsportsLoading.images(gallery,'auto',true);return Promise.all([...track.querySelectorAll('img')].map(img=>img.decode().catch(()=>{}))).then(()=>{ready=true;sync();});});
 });
 // Inspect the original parallel flow, without hiding or replacing any screen.
 const stepButtons=[...document.querySelectorAll('[data-ecw-step]')];
 stepButtons[0]?.parentElement.classList.add('is-enhanced');
 stepButtons.forEach(button=>button.addEventListener('click',()=>{
  const selected=button.getAttribute('aria-pressed')!=='true';
  stepButtons.forEach(item=>item.setAttribute('aria-pressed',String(item===button&&selected)));
 }));
 stepButtons[0]?.parentElement.addEventListener('keydown',event=>{
  const index=stepButtons.indexOf(document.activeElement);
  if(event.key==='Escape')stepButtons.forEach(button=>button.setAttribute('aria-pressed','false'));
  if(index>=0&&['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){
   event.preventDefault();
   const next=event.key==='Home'?0:event.key==='End'?stepButtons.length-1:(index+(event.key==='ArrowRight'?1:-1)+stepButtons.length)%stepButtons.length;
   stepButtons[next].focus();
  }
 });
 const chart=document.querySelector('.ecw-unit-8 .ec-canvas [data-node-id="1426:34472"]');
 if(chart&&!reduced.matches){
  chart.classList.add('ecw-chart-waiting');
  const probe=document.createElement('span');probe.setAttribute('aria-hidden','true');probe.style.cssText='position:absolute;left:96px;top:365px;width:1728px;height:403.659px;opacity:0;pointer-events:none';chart.after(probe);
  let visible=false,decoded=false;
  const show=()=>{if(visible&&decoded){chart.classList.add('ecw-chart-shown');reveal.disconnect();probe.remove();}};
  const reveal=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;show();},{threshold:.15});
  reveal.observe(probe);EsportsLoading.observe(chart.closest('.ecw-unit'),()=>{EsportsLoading.images(chart,'auto',true);return Promise.all([...chart.querySelectorAll('img')].map(img=>img.decode())).then(()=>{decoded=true;show();}).catch(()=>{decoded=true;show();});});
  reduced.addEventListener('change',()=>{if(reduced.matches){chart.classList.add('ecw-chart-shown');reveal.disconnect();probe.remove();}});
 }
 function update(){
  pending=false;
  const top=parseFloat(getComputedStyle(nav).top)||0;
  nav.classList.toggle('is-stuck',nav.getBoundingClientRect().top<=top+.5);
  let chapterIndex=0;chapters.forEach((chapter,i)=>{if(chapter.getBoundingClientRect().top<=top+nav.offsetHeight+100)chapterIndex=i;});
  links.forEach((link,i)=>{if(i===chapterIndex)link.setAttribute('aria-current','location');else link.removeAttribute('aria-current');});
  storyUpdate();
 }
 function schedule(){if(!pending){pending=true;requestAnimationFrame(update);}}
 addEventListener('scroll',schedule,{passive:true});addEventListener('resize',()=>{storyLayout();schedule();});update();
})();
