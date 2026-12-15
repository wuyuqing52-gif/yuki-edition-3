(() => {
  'use strict';
  const source=document.querySelector('#ugc-pages');if(!source)return;
  const pages=JSON.parse(source.textContent),cards=[...document.querySelectorAll('.ugc-slide')];
  const live=document.querySelector('.ugc-live'),frame=live.querySelector('iframe');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)'),dialog=document.querySelector('.ugc-zoom'),zoomImage=dialog.querySelector('img');
  const visiblePages=cards.flatMap(c=>c.dataset.pages.split(',').map(Number));
  let active=null,playerReady=false,playerStarted=false,rendererSession='',rendererVersion=0,request=0,scheduled=false,muted=true,zoomPage=4,zoomOpener,forcePlayback=false;
  const interactive=card=>window.ugcInteractive?.get(card);
  const command=data=>frame.contentWindow?.postMessage({source:'momoyu-page',session:rendererSession,...data},location.origin);
  const current=card=>Number(card.dataset.currentPage);
  function position(){
    if(!active)return;
    const rect=active.getBoundingClientRect(),border=parseFloat(getComputedStyle(active).borderLeftWidth)||0;
    Object.assign(live.style,{left:`${rect.left+scrollX+border}px`,top:`${rect.top+scrollY+border}px`,width:`${rect.width-border*2}px`,height:`${rect.height-border*2}px`});
  }
  function render(){
    if(!active||dialog.open||active.dataset.kind!=='native'||(reduced.matches&&!forcePlayback))return;
    live.hidden=true;position();
    if(!playerStarted){
      playerStarted=true;rendererSession=String(++rendererVersion);
      frame.src=`/assets/momoyu-ugc/presentation/inline.html?inlinePage=${current(active)}&restartingSceneIndex=0&session=${rendererSession}&v=annotated-2`;
    }
    if(!playerReady)return;
    request++;active.dataset.playback='loading';command({command:'sound',muted});
    command({command:'show',page:current(active),request,entry:false,manualStep:Number(active.dataset.manualStep)||0});
  }
  function activate(card,options={}){
    const changed=active!==card;if(!changed&&!options.restart){position();return;}
    live.hidden=true;command({command:'stop'});if(active)interactive(active)?.pause();
    active=card;playerStarted=false;playerReady=false;forcePlayback=options.force===true;
    if(!card)return;
    position();
    const controller=interactive(card);
    if(controller){controller.sound(muted);controller.play(options.restart===true,forcePlayback);}
    else render();
  }
  function nearest(){
    scheduled=false;if(dialog.open)return;
    const top=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-height'))||70,center=top+(innerHeight-top)*.5;
    let best=null,distance=Infinity;
    for(const card of cards){const r=card.getBoundingClientRect();if(r.bottom<=top||r.top>=innerHeight)continue;const visible=Math.min(r.bottom,innerHeight)-Math.max(r.top,top);if(visible<Math.min(r.height*.3,150))continue;const d=Math.abs((r.top+r.bottom)/2-center);if(d<distance){distance=d;best=card;}}
    if(best!==active)activate(best);else position();
  }
  function schedule(){if(scheduled)return;scheduled=true;requestAnimationFrame(nearest);}
  addEventListener('scroll',schedule,{passive:true});addEventListener('resize',schedule,{passive:true});
  new ResizeObserver(schedule).observe(document.querySelector('.ugc-article'));
  reduced.addEventListener('change',()=>{if(active)activate(active,{restart:true});});
  addEventListener('message',event=>{
    if(event.origin!==location.origin||event.source!==frame.contentWindow||event.data?.source!=='momoyu-inline'||event.data.session!==rendererSession)return;
    const data=event.data;if(data.type==='ready'){playerReady=true;render();return;}
    if(data.request!==request||!active||data.page!==current(active)||dialog.open)return;
    if(data.type==='visible'||data.type==='complete'){
      position();live.hidden=false;active.dataset.playback=data.type;
    }
    if(data.type==='error'){live.hidden=true;active.dataset.playback='fallback';console.warn('Original presentation playback failed',data.message);}
  });
  function showZoom(page){
    zoomPage=visiblePages.includes(page)?page:visiblePages[0];
    const owner=cards.find(card=>current(card)===zoomPage&&interactive(card)?.snapshot);
    zoomImage.src=owner?interactive(owner).snapshot():pages[zoomPage-1].src;zoomImage.alt=`原稿第 ${zoomPage} 页`;
    const index=visiblePages.indexOf(zoomPage);dialog.querySelector('[data-zoom-prev]').disabled=index===0;dialog.querySelector('[data-zoom-next]').disabled=index===visiblePages.length-1;
  }
  cards.forEach(card=>{
    card.querySelector('[data-card-replay]')?.addEventListener('click',()=>activate(card,{restart:true,force:true}));
    card.querySelector('[data-card-sound]')?.addEventListener('click',()=>{
      muted=!muted;document.querySelectorAll('[data-card-sound]').forEach(button=>{button.textContent=muted?'开启声音':'关闭声音';button.setAttribute('aria-pressed',String(!muted));});
      if(active!==card)activate(card,{force:true});command({command:'sound',muted});interactive(card)?.sound(muted);
    });
    card.querySelector('[data-card-zoom]').addEventListener('click',event=>{
      zoomOpener=event.currentTarget;showZoom(current(card));command({command:'stop'});interactive(active)?.pause();live.hidden=true;dialog.showModal();document.body.classList.add('has-ugc-viewer');
    });
  });
  dialog.querySelector('[data-zoom-close]').addEventListener('click',()=>dialog.close());
  dialog.querySelector('[data-zoom-prev]').addEventListener('click',()=>showZoom(visiblePages[Math.max(0,visiblePages.indexOf(zoomPage)-1)]));
  dialog.querySelector('[data-zoom-next]').addEventListener('click',()=>showZoom(visiblePages[Math.min(visiblePages.length-1,visiblePages.indexOf(zoomPage)+1)]));
  dialog.querySelector('[data-zoom-fit]').addEventListener('click',event=>{const value=dialog.classList.toggle('is-enlarged');event.currentTarget.textContent=value?'适应窗口':'放大细节';event.currentTarget.setAttribute('aria-pressed',String(value));});
  dialog.addEventListener('close',()=>{
    document.body.classList.remove('has-ugc-viewer');zoomOpener?.focus({preventScroll:true});
    if(active){if(interactive(active))interactive(active).play();else activate(active,{restart:true,force:forcePlayback});}schedule();
  });
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){command({command:'stop'});interactive(active)?.pause();live.hidden=true;}
    else if(active){if(interactive(active))interactive(active).play();else activate(active,{restart:true});}
  });
  schedule();
})();
