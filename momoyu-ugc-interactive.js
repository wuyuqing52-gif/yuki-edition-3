/* Original slide artwork split into independent layers for the annotated interactions. */
(() => {
  'use strict';
  const base='/assets/momoyu-ugc/interactive/';
  const source=p=>`/assets/momoyu-ugc/slide-${String(p).padStart(2,'0')}-1920.webp`;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const controllers=new Map();
  const box=(el,x,y,w,h)=>Object.assign(el.style,{left:`${x/19.2}%`,top:`${y/10.8}%`,width:`${w/19.2}%`,height:`${h/10.8}%`});
  function picture(parent,name,x=0,y=0,w=1920,h=1080) {
    const el=new Image();el.src=name.startsWith('/')?name:base+name+'.webp';el.alt='';el.draggable=false;el.className='ugc-art-layer';box(el,x,y,w,h);parent.append(el);return el;
  }
  function automatic(card,build) {
    const stage=document.createElement('div');stage.className='ugc-art-stage';stage.hidden=true;stage.setAttribute('aria-hidden','true');card.append(stage);
    const rate=card.dataset.kind==='recording'?1.4:1;
    const tracks=[],videos=[];let built=false,started=false,active=false,generation=0;
    const timeline=(el,frames,duration)=>{
      const animation=el.animate(frames,{duration,fill:'both',easing:'linear'});animation.playbackRate=rate;animation.pause();animation.currentTime=0;tracks.push(animation);return animation;
    };
    const ensure=()=>{if(!built){build(stage,timeline,videos);built=true;}};
    const final=()=>{ensure();tracks.forEach(a=>a.finish());videos.forEach(v=>{v.pause();v.style.visibility='hidden';});stage.hidden=false;card.dataset.playback='complete';card.dataset.currentPage=card.dataset.pages.split(',').at(-1);};
    async function play(restart=false,force=false) {
      active=true;ensure();
      if(reduced.matches&&!force){final();return;}
      const token=++generation;
      if(restart){card.dataset.currentPage=card.dataset.pages.split(',')[0];tracks.forEach(a=>{a.pause();a.currentTime=0;});videos.forEach(v=>{v.currentTime=0;v.style.visibility='';});started=false;}
      await Promise.all([...stage.querySelectorAll('img')].map(im=>im.decode().catch(()=>{})));
      if(!active||token!==generation)return;
      stage.hidden=false;card.dataset.playback='playing';
      tracks.forEach(a=>{if(a.playState!=='finished')a.play();});
      videos.forEach(v=>{v.playbackRate=rate;if(!v.ended)v.play().catch(()=>{});});
      if(!started){started=true;Promise.all(tracks.map(a=>a.finished)).then(()=>{if(started){card.dataset.playback='complete';card.dataset.currentPage=card.dataset.pages.split(',').at(-1);}}).catch(()=>{});}
      if(tracks.every(a=>a.playState==='finished'))card.dataset.playback='complete';
    }
    const api={play,pause(){active=false;generation++;tracks.forEach(a=>{if(a.playState==='running')a.pause();});videos.forEach(v=>v.pause());},sound(muted){videos.forEach(v=>{v.muted=muted;});},final};
    controllers.set(card,api);
  }
  function reveal(animate,el,start,end,total,axis='opacity') {
    const a=axis==='wipe'?{clipPath:'inset(0 100% 0 0)'}:{opacity:0};
    const b=axis==='wipe'?{clipPath:'inset(0 0 0 0)'}:{opacity:1};
    animate(el,[{...a,offset:0},{...a,offset:start/total},{...b,offset:end/total},{...b,offset:1}],total);
  }
  function pan(card) {
    const list=card.dataset.pages.split(',').map(Number),last=list.at(-1),shift=last===17?768:454,y=last===17?450:350,h=last===17?414:730;
    const viewport=document.createElement('div');viewport.className='ugc-horizontal';box(viewport,0,y,1920,h);viewport.tabIndex=0;viewport.setAttribute('role','region');viewport.setAttribute('aria-label','原稿横向流程，可左右滑动');card.append(viewport);
    const im=new Image();im.src=base+`pan-${last}.webp`;im.alt='';im.draggable=false;im.style.width=`${(1920+shift)/19.2}%`;viewport.append(im);
    let callout;if(last===17){callout=picture(card,'pan-17-callout',0,864,1920,216);callout.style.opacity='0';}
    const prev=card.querySelector('[data-card-prev]'),next=card.querySelector('[data-card-next]');
    function sync(){const max=viewport.scrollWidth-viewport.clientWidth,progress=max?viewport.scrollLeft/max:0;prev.disabled=progress<.01;next.disabled=progress>.99;card.dataset.currentPage=String(list[progress<.5?0:1]);if(callout)callout.style.opacity=String(Math.max(0,(progress-.7)/.3));card.dataset.playback='manual';}
    const step=direction=>viewport.scrollTo({left:direction>0?viewport.scrollWidth:0,behavior:reduced.matches?'instant':'smooth'});
    viewport.addEventListener('scroll',sync,{passive:true});prev.addEventListener('click',()=>step(-1));next.addEventListener('click',()=>step(1));
    card.addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();step(e.key==='ArrowRight'?1:-1);}});
    // Touch/trackpad use native overflow scrolling. Mouse dragging follows the same strip.
    let drag;
    viewport.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse')return;drag={x:e.clientX,left:viewport.scrollLeft};viewport.setPointerCapture(e.pointerId);});
    viewport.addEventListener('pointermove',e=>{if(drag)viewport.scrollLeft=drag.left+drag.x-e.clientX;});
    viewport.addEventListener('pointerup',()=>{drag=null;});viewport.addEventListener('pointercancel',()=>{drag=null;});
    new ResizeObserver(sync).observe(viewport);sync();
    controllers.set(card,{play(){},pause(){},sound(){}});
  }
  // Button-driven states keep videos independent from progression through the presentation.
  function fadeTo(el,opacity,duration) {
    const from=Number(getComputedStyle(el).opacity);
    el.getAnimations().forEach(a=>a.cancel());el.style.opacity=String(opacity);
    if(from!==opacity)el.animate([{opacity:from},{opacity}],{duration:reduced.matches?0:duration,easing:'ease-in-out'});
  }
  function competitor(card) {
    const stage=document.createElement('div');stage.className='ugc-art-stage';stage.setAttribute('aria-hidden','true');card.append(stage);
    const background=picture(stage,'competitor-base');
    const video=document.createElement('video');video.className='ugc-art-layer ugc-competitor-video';
    video.src='/assets/momoyu-ugc/presentation/assets/media/3f9b23a5b7bb1be9.mp4';video.poster=base+'competitor-poster.webp';video.muted=true;video.playsInline=true;video.preload='metadata';box(video,1333,286,320,711);stage.append(video);
    const analysis=picture(stage,'competitor-analysis',1098,280,822,800);analysis.style.opacity='0';analysis.style.clipPath='polygon(9.98% 0,100% 0,100% 100%,0 100%,0 70.375%,9.98% 70.375%)';
    const thought=picture(stage,'competitor-thought',1100.1488,837.8746,805,169);thought.style.opacity='0';thought.dataset.thought='';
    const prev=card.querySelector('[data-card-prev]'),next=card.querySelector('[data-card-next]');
    let step=0,active=false;
    card.dataset.manualStep='0';card.dataset.playback='manual';
    async function select(value){
      value=Math.max(0,Math.min(2,value));if(step===value)return;
      step=value;card.dataset.manualStep=String(step);prev.disabled=step===0;next.disabled=step===2;
      await Promise.all([analysis,thought].map(im=>im.decode().catch(()=>{})));if(step!==value)return;
      fadeTo(video,step===0?1:0,500);fadeTo(analysis,step>=1?1:0,500);fadeTo(thought,step===2?1:0,400);
      if(step===0){video.currentTime=0;if(active)video.play().catch(()=>{});}else video.pause();
    }
    next.addEventListener('click',()=>select(step+1));prev.addEventListener('click',()=>select(step-1));
    card.addEventListener('keydown',event=>{if(event.key==='ArrowRight'){event.preventDefault();select(step+1);}if(event.key==='ArrowLeft'){event.preventDefault();select(step-1);}});
    controllers.set(card,{snapshot(){
      if(step===2||!background.complete)return base+'competitor-final.webp';
      if(step===1)return base+'competitor-analysis-full.webp';
      const canvas=document.createElement('canvas');canvas.width=1920;canvas.height=1080;const ctx=canvas.getContext('2d');ctx.drawImage(background,0,0,1920,1080);
      if(video.readyState>=2){ctx.beginPath();ctx.roundRect(1333,286,320,711,16);ctx.clip();ctx.drawImage(video,1333,286,320,711);}
      return canvas.toDataURL('image/webp',.95);
    },play(){active=true;if(step===0&&!reduced.matches&&!video.ended)video.play().catch(()=>{});},pause(){active=false;video.pause();},sound(muted){video.muted=muted;}});
  }
  function exploration(card) {
    const stage=document.createElement('div');stage.className='ugc-art-stage';stage.setAttribute('aria-hidden','true');card.append(stage);
    picture(stage,source(24));
    const backgrounds=[source(24),source(25),base+'exploration-save.webp',base+'exploration-result.webp'];
    const layers=[],images=[],videos=[];let step=0,active=false,selection=0;
    backgrounds.forEach((url,index)=>{
      const layer=document.createElement('div');layer.className='ugc-manual-state';layer.style.opacity=index===0?'1':'0';stage.append(layer);layers.push(layer);
      images.push(picture(layer,url));
      if(index===0||index===2){
        const video=document.createElement('video');video.className='ugc-art-layer ugc-recording-video';video.preload='metadata';video.muted=true;video.playsInline=true;
        video.src='/assets/momoyu-ugc/presentation/assets/media/'+(index===0?'0f5917f880362d83':'3531cd5176cde938')+'.mp4';
        video.poster=base+(index===0?'exploration-record-poster':'exploration-save-poster')+'.webp';
        const bounds=index===0?[1287.876,245.46,324,721.444]:[1287.7524,248.5913,324.248,721.9954];
        video.dataset.bounds=JSON.stringify(bounds);box(video,...bounds);layer.append(video);videos[index]=video;
      }
    });
    const prev=card.querySelector('[data-card-prev]'),next=card.querySelector('[data-card-next]');
    card.dataset.manualStep='0';card.dataset.playback='manual';
    async function select(value){
      value=Math.max(0,Math.min(3,value));if(step===value)return;
      const token=++selection;step=value;card.dataset.manualStep=String(step);card.dataset.currentPage=String([24,25,26,26][step]);prev.disabled=step===0;next.disabled=step===3;
      videos.forEach(v=>v.pause());await images[step].decode().catch(()=>{});if(token!==selection)return;
      layers.forEach((layer,i)=>fadeTo(layer,i===step?1:0,500));
      const video=videos[step];if(video){video.currentTime=0;if(active&&!reduced.matches)video.play().catch(()=>{});}
    }
    next.addEventListener('click',()=>select(step+1));prev.addEventListener('click',()=>select(step-1));
    card.addEventListener('keydown',event=>{if(event.key==='ArrowRight'){event.preventDefault();select(step+1);}if(event.key==='ArrowLeft'){event.preventDefault();select(step-1);}});
    controllers.set(card,{snapshot(){
      const video=videos[step];if(!video||video.readyState<2||!images[step].complete)return images[step].src;
      const canvas=document.createElement('canvas');canvas.width=1920;canvas.height=1080;const ctx=canvas.getContext('2d');ctx.drawImage(images[step],0,0,1920,1080);const bounds=JSON.parse(video.dataset.bounds);ctx.beginPath();ctx.roundRect(...bounds,26);ctx.clip();ctx.drawImage(video,...bounds);return canvas.toDataURL('image/webp',.95);
    },play(){active=true;const video=videos[step];if(video&&!reduced.matches&&!video.ended)video.play().catch(()=>{});},pause(){active=false;videos.forEach(v=>v.pause());},sound(muted){videos.forEach(v=>{v.muted=muted;});}});
  }
  document.querySelectorAll('.ugc-slide').forEach(card=>{
    switch(card.dataset.kind){
      case 'pan':pan(card);break;
      case 'competitor':competitor(card);break;
      case 'exploration':exploration(card);break;
      case 'funnel':automatic(card,(stage,animate)=>{
        picture(stage,source(12));
        [[940,512,652,57],[870,627,722,57],[1210,855,382,57],[810,570,914,57],[810,741,914,57],[810,798,914,57]].forEach((b,i)=>{
          const el=picture(stage,`funnel-${i}`,...b);
          reveal(animate,el,i<3?500:1600,i<3?1500:2600,3600,i<3?'opacity':'wipe');
        });
      });break;
      case 'chart':automatic(card,(stage,animate)=>{
        picture(stage,source(40));
        [[600,90],[697,55],[761,86]].forEach(([y,h],i)=>reveal(animate,picture(stage,`chart-note-${i}`,1100,y,650,h),800+i*2300,1800+i*2300,8200));
        const indicator=picture(stage,'chart-indicator',324,900,77,19);
        animate(indicator,[{left:`${324/19.2}%`,top:`${900/10.8}%`,width:`${77/19.2}%`,opacity:0,offset:0},{left:`${324/19.2}%`,top:`${900/10.8}%`,width:`${77/19.2}%`,opacity:0,offset:.09756},{left:`${324/19.2}%`,top:`${900/10.8}%`,width:`${77/19.2}%`,opacity:1,offset:.2195},{left:`${324/19.2}%`,top:`${900/10.8}%`,width:`${77/19.2}%`,opacity:1,offset:.378},{left:`${411/19.2}%`,top:`${891/10.8}%`,width:`${262/19.2}%`,opacity:1,offset:.5},{left:`${411/19.2}%`,top:`${891/10.8}%`,width:`${262/19.2}%`,opacity:1,offset:.6585},{left:`${675/19.2}%`,top:`${891/10.8}%`,width:`${262/19.2}%`,opacity:1,offset:.7805},{left:`${675/19.2}%`,top:`${891/10.8}%`,width:`${262/19.2}%`,opacity:1,offset:1}],8200);
      });break;
      case 'recording':automatic(card,(stage,animate,videos)=>{
        picture(stage,'recording-base');
        const bar=document.createElement('div');bar.className='ugc-recording-bar';box(bar,188,817,281,66);stage.append(bar);
        const label=picture(bar,'recording-label');label.className='ugc-bar-label';Object.assign(label.style,{left:'50%',top:'50%',width:'auto',height:'53.03%',transform:'translate(-50%,-50%)'});
        const save=picture(bar,'recording-save');save.className='ugc-bar-label';Object.assign(save.style,{left:'50%',top:'50%',width:'auto',height:'53.03%',transform:'translate(-50%,-50%)'});
        const timing=[[0,188,281],[2000,188,281],[4200,188,575],[5000,188,575],[7400,465,298],[8400,465,298],[11200,525,575],[13600,525,575],[15100,882,216],[17000,882,216]];
        animate(bar,timing.map(([t,x,w])=>({offset:t/17000,left:`${x/19.2}%`,width:`${w/19.2}%`,easing:'ease-in-out'})),17000);
        reveal(animate,save,13600,15100,17000);animate(label,[{opacity:1,offset:0},{opacity:1,offset:.8},{opacity:0,offset:15100/17000},{opacity:0,offset:1}],17000);
        reveal(animate,picture(stage,'recording-click',1068,556,104,62),10800,12000,17000);
        reveal(animate,picture(stage,'recording-marker',1113,622,17,223),10800,12000,17000);
        const video=document.createElement('video');video.src='/assets/momoyu-ugc/presentation/assets/media/0f5917f880362d83.mp4';video.muted=true;video.playsInline=true;video.preload='metadata';video.className='ugc-art-layer ugc-recording-video';box(video,1287.876,245.46,324,721.444);stage.append(video);videos.push(video);
        // The original final phone remains in the exact same position when the movie finishes.
        reveal(animate,picture(stage,'recording-phone-final',1230,204,442,804),13150,13600,17000);
      });break;
      case 'flow':automatic(card,(stage,animate)=>{
        picture(stage,'flow-base');const before=picture(stage,'flow-before',900,448,114,44),after=picture(stage,'flow-after',900,448,114,44);
        animate(before,[{opacity:1,offset:0},{opacity:1,offset:.1},{opacity:0,offset:.2},{opacity:0,offset:1}],12000);reveal(animate,after,1200,2400,12000);
        const positions=[[196,374,462,562],[389,null,null,null],[581,576,663,764],[774,null,null,null],[967,774,null,null],[1160,970,865,964],[1353,1165,1067,null],[1546,1364,1268,1167]];
        const points=[0,1200,3200,4400,6400,7600,9600,12000];
        positions.forEach((xs,i)=>{
          const el=picture(stage,`flow-phone-${i}`,xs[0],510,191,428);
          const states=[0,0,1,1,2,2,3,3];let last=xs[0];
          animate(el,states.map((s,k)=>{const visible=xs[s]!=null;if(visible)last=xs[s];return{left:`${last/19.2}%`,opacity:visible?(i===5&&s===3?0:1):0,offset:points[k]/12000,easing:'ease-in-out'};}),12000);
        });
        const replacement=picture(stage,'flow-phone-new',865,510,194,428);
        animate(replacement,[{left:`${865/19.2}%`,opacity:0,offset:0},{left:`${865/19.2}%`,opacity:0,offset:7600/12000},{left:`${964/19.2}%`,opacity:1,offset:9600/12000},{left:`${964/19.2}%`,opacity:1,offset:1}],12000);
      });break;
    }
  });
  window.ugcInteractive={get:card=>controllers.get(card)};
})();
