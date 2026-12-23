/* Local Figma prototype: scroll focus, fast input, mesh generation, three choices. */
(()=>{
 'use strict';
 const root=document.querySelector('[data-ecw-ai]');if(!root)return;
 const story=root.closest('.ecw-story'),beat=story.querySelector('.ecw-story-ai-beat'),copy=beat.querySelector('.ecw-unit-4'),surface=root.querySelector('.ecw-ai-surface'),panel=root.querySelector('.ecw-ai-panel');
 const native=root.querySelector('[data-ai-native-open]'),createWindow=root.querySelector('.ecw-create-window'),nav=document.querySelector('.ecw-nav'),main=panel.querySelector('.ecw-ai-main');
 const prompt=root.querySelector('[data-ai-prompt]'),counter=root.querySelector('[data-ai-count]'),heading=root.querySelector('[data-ai-heading]'),status=root.querySelector('[data-ai-status]'),submit=root.querySelector('[data-ai-submit]'),back=root.querySelector('[data-ai-back]');
 const replay=root.querySelector('[data-ai-replay]');
 const styles=[...root.querySelectorAll('[data-ai-style]')],choices=[...root.querySelectorAll('[data-ai-choice]')],preview=root.querySelector('[data-ai-preview]'),cursor=root.querySelector('.ecw-ai-cursor');
 const compact=matchMedia('(max-width:760px)'),reduced=matchMedia('(prefers-reduced-motion:reduce)'),example=root.dataset.aiPromptExample;
 const forms={form:root.querySelector('[data-ai-form]'),generating:root.querySelector('[data-ai-generating]'),results:root.querySelector('[data-ai-results]')};
 let state='form',selection=0,style=0,quota=5,opened=false,focused=false,started=false,auto=false,manual=false,override=false,applied=false;
 let clock=0,selectionClock=-Infinity,last=null,frame=0,tasks=[],active=false,genStart=0,decoded=false,assetError=false,scene=null,uploadURL=null,layoutPending=false,layoutReady=false,autoPending=false,assetAttempt=0,assetsPending=false,pairReleased=false,stageShift=0;
 root.classList.add('is-enhanced');story.classList.add('is-ai-enhanced');root.dataset.aiAuto='waiting';
 function message(text,error=false){if(status.textContent!==text)status.textContent=text;status.classList.toggle('is-error',error);}
 function setState(next){
  if(next!==state)main.scrollTop=0;
  state=next;panel.dataset.aiState=next;root.dataset.aiState=next;
  Object.entries(forms).forEach(([key,el])=>{el.hidden=key!==next;});
  root.querySelector('[data-ai-output]').hidden=next==='form';
  root.style.setProperty('--ecw-ai-reveal',next==='results'?'1':'0');forms.results.inert=next!=='results';
  heading.textContent={form:'为你的比赛绘制专属头图',generating:'正在绘制 3 张头图',results:'选一张作为比赛头图'}[next];
  if(next==='generating')heading.innerHTML='<span class="ecw-ai-heading-from">正在绘制 3 张头图</span><span class="ecw-ai-heading-to" aria-hidden="true">选一张作为比赛头图</span>';
  back.textContent={form:'取消',generating:'取消生成',results:'重新生成'}[next];submit.textContent=next==='form'?'生成 3 张':'使用头图';submit.disabled=next==='generating'||(next==='form'&&quota<=0);
  root.querySelector('[data-ai-quota]').textContent=`今日还可生成 ${quota} 次`;
 }
 function count(){counter.textContent=`${Array.from(prompt.value).length}/200`;}
 function setStyle(index){style=index;styles.forEach((button,i)=>button.setAttribute('aria-checked',String(i===index)));root.dataset.aiStyle=String(index);}
 function setChoice(index){
  if(state==='results'&&index===selection)return;
  selectionClock=clock;selection=index;choices.forEach((button,i)=>button.setAttribute('aria-checked',String(i===index)));
  const art=choices[index].querySelector('.ecw-ai-art').cloneNode(true);preview.querySelector('.ecw-ai-art').replaceWith(art);root.dataset.aiSelection=String(index);
  if(state==='results'){scene?.draw(clock-genStart,1,1,selection,0);wake();}
 }
 function focus(on){focused=on;story.classList.toggle('is-ai-focused',on);}
 function later(delay,fn){tasks.push({due:clock+delay,fn});tasks.sort((a,b)=>a.due-b.due);wake();}
 function takeover(){manual=true;auto=false;override=true;tasks=[];cursor.style.opacity='0';root.dataset.aiAuto='manual';root.querySelectorAll('.is-demo-hover').forEach(e=>e.classList.remove('is-demo-hover'));}
 function moveTo(el){
  if(!el)return;
  if(main.contains(el)){
   const r=el.getBoundingClientRect(),m=main.getBoundingClientRect();
   const scale=m.height/main.clientHeight||1;
   if(r.bottom>m.bottom-12)main.scrollTop+=(r.bottom-m.bottom+12)/scale;
   else if(r.top<m.top+12)main.scrollTop+=(r.top-m.top-12)/scale;
  }
  const r=el.getBoundingClientRect(),box=surface.getBoundingClientRect();cursor.style.opacity='1';cursor.style.transform=`translate(${r.left-box.left+r.width*.55}px,${r.top-box.top+r.height*.5}px)`;
  el.classList.add('is-demo-hover');
 }
 function clickDemo(el,after){moveTo(el);later(250,()=>{cursor.classList.add('is-tapping');el.click();el.classList.remove('is-demo-hover');later(110,()=>cursor.classList.remove('is-tapping'));if(after)later(240,after);});}
 function open(){
  opened=true;focus(true);panel.hidden=false;story.classList.add('is-ai-open');native?.setAttribute('aria-expanded','true');setState(state);scheduleLayout();wake();
  if(manual)(state==='form'?prompt:state==='results'?choices[selection]:root.querySelector('[data-ai-close]')).focus({preventScroll:true});
 }
 function close(){
  opened=false;panel.hidden=true;story.classList.remove('is-ai-open');native?.setAttribute('aria-expanded','false');cursor.style.opacity='0';
  // Closing the AI layer returns to the same enlarged creation window.
  focus(true);tasks=[];if(state==='generating')setState('form');releasePair();scheduleLayout();
  if(manual)native.focus({preventScroll:true});
 }
 function releasePair(){
  if(pairReleased||compact.matches||reduced.matches)return;
  const pin=parseFloat(copy.style.getPropertyValue('--ecw-ai-copy-top')),over=pin-beat.getBoundingClientRect().top;
  if(!Number.isFinite(pin)||over<0)return;
  // End the reading hold exactly where it currently is: no scroll or position
  // jump. From the next scroll pixel the left sticky unit naturally releases.
  const space=beat.querySelector('.ecw-ai-scroll-space');
  space.style.height=Math.min(space.getBoundingClientRect().height,Math.max(0,over))+'px';
  pairReleased=true;root.dataset.aiPairReleased='true';
 }
 function fastInput(done){
  prompt.value='';count();const letters=Array.from(example);
  if(reduced.matches){prompt.value=example;count();done?.();return;}
  const steps=Math.ceil(letters.length/2);for(let i=0;i<steps;i++)later(24*(i+1),()=>{prompt.value=letters.slice(0,2*(i+1)).join('');count();});
  if(done)later(24*steps+160,done);
 }
 function generate(){
  if(!prompt.value.trim()){message('请先描述你想要的画面',true);return;}
  if(quota<=0){message('本次演示额度已用完，请刷新页面后重新体验。',true);return;}
  if(assetError||!scene)prepareAssets(assetError);
  message('');genStart=clock;setState('generating');setChoice(0);scene?.draw(0,0,0,selection);wake();
 }
 function finish(){
  quota=Math.max(0,quota-1);setChoice(0);setState('results');scene?.draw(clock-genStart,1,1,selection);message('');
  if(auto){later(750,()=>clickDemo(choices[1],()=>later(850,()=>clickDemo(submit))));}
 }
 function apply(){
  const name=choices[selection].getAttribute('aria-label'),source=choices[selection].querySelector('.ecw-ai-art');
  const targets=new Set(story.querySelectorAll('[data-node-id="1449:73177"],[data-node-id="1467:67683"]'));
  story.querySelectorAll('[data-name="image 1636403422"]').forEach(image=>{const mask=image.closest('[data-name="Mask group"]');if(mask)targets.add(mask);});
  targets.forEach(target=>{
   target.querySelector(':scope > .ecw-ai-cover-layer')?.remove();
   // Native Figma mask groups can be display:contents or include oversized
   // source bitmaps. Their bounding box is NOT the visible head-image box.
   const masked=[...target.children].find(e=>getComputedStyle(e).maskImage!=='none');if(!masked)return;
   const paint=getComputedStyle(masked),size=paint.maskSize.split(' '),layer=document.createElement('div');layer.className='ecw-ai-cover-layer';
   layer.style.width=size[0];layer.style.height=size[1];layer.style.maskImage=paint.maskImage;layer.style.maskSize='100% 100%';layer.style.maskRepeat='no-repeat';
   if(getComputedStyle(target).display==='contents'){
    layer.style.left=paint.left;layer.style.top=paint.top;
   }
   layer.append(source.cloneNode(true));target.append(layer);target.dataset.aiApplied=String(selection);
  });
  applied=true;root.dataset.aiApplied=String(selection);root.dataset.aiAppliedTargets=String(targets.size);root.dataset.aiAuto=manual?'manual':'complete';
  native.setAttribute('aria-label',`获取 AI 头图，已应用 ${name}`);close();
 }
 function startAuto(){
  autoPending=false;started=true;auto=true;manual=false;override=false;root.dataset.aiAuto='running';focus(true);setState('form');
  later(950,()=>clickDemo(native,()=>fastInput(()=>clickDemo(styles[1],()=>clickDemo(styles[0],()=>clickDemo(submit))))));
 }
 function replayDemo(){
  // Reset only the demonstration. Do not restore the released sticky spacer or
  // scroll the page: the left copy and right prototype must stay together.
  cancelAnimationFrame(frame);frame=0;last=null;tasks=[];clock=0;genStart=0;selectionClock=-Infinity;
  cursor.style.opacity='0';cursor.classList.remove('is-tapping');root.querySelectorAll('.is-demo-hover').forEach(el=>el.classList.remove('is-demo-hover'));
  story.querySelectorAll('.ecw-ai-cover-layer').forEach(el=>el.remove());story.querySelectorAll('[data-ai-applied]').forEach(el=>el.removeAttribute('data-ai-applied'));
  delete root.dataset.aiAppliedTargets;applied=false;quota=5;
  opened=false;panel.hidden=true;story.classList.remove('is-ai-open');native.setAttribute('aria-expanded','false');native.setAttribute('aria-label','获取 AI 头图');
  prompt.value='';count();setState('form');setStyle(0);setChoice(0);scene?.draw(0,0,0,0);
  if(uploadURL){URL.revokeObjectURL(uploadURL);uploadURL=null;}
  root.querySelector('[data-ai-reference]').value='';const reference=root.querySelector('[data-ai-reference-preview]');reference.hidden=true;reference.removeAttribute('src');root.querySelector('[data-ai-reference-label]').textContent='JPG / PNG / WEBP，静态图不超过 10MB';
  if(assetError||!scene)prepareAssets(assetError);message('');startAuto();updateLayout();wake();
 }
 function tick(now){
  frame=0;if(!active){last=null;return;}
  if(last!==null)clock+=Math.min(60,now-last);last=now;root.dataset.aiTime=String(Math.round(clock));
  while(tasks.length&&tasks[0].due<=clock){tasks.shift().fn();}
  if(state==='generating'&&opened){
   const duration=reduced.matches?180:5100;
   if(!decoded&&clock-genStart>duration*.94)genStart=clock-duration*.94;
   const elapsed=clock-genStart,progress=Math.min(decoded?1:.94,elapsed/duration),percent=Math.floor(progress*100);
   const linear=Math.min(1,Math.max(0,(elapsed-5310)/490)),reveal=reduced.matches?1:linear*linear*(3-2*linear);
   scene?.draw(reduced.matches?0:elapsed,progress,reveal,selection);
   root.style.setProperty('--ecw-ai-reveal',String(reveal));forms.results.hidden=reveal<=0;
   root.querySelector('[data-ai-progress-text]').textContent=percent+'%';
   root.querySelector('.ecw-ai-progress').setAttribute('aria-valuenow',String(percent));
   if(!decoded&&elapsed>=duration*.94)message('头图素材仍在加载，准备好后会继续。');else if(!assetError)message('');
   root.querySelector('[data-ai-phase]').textContent=percent<25?'比赛信息已提交，正在生成头图…':percent<65?'正在绘制比赛主题与画面…':percent<90?'正在渲染金属字体与舞台光…':'正在完成 3 张头图…';
   if(assetError){setState('form');message('头图素材加载失败，点击“生成 3 张”可重试，已填写的内容会保留。',true);tasks=[];auto=false;root.dataset.aiAuto='error';}
   else if(elapsed>=(reduced.matches?duration:5800)&&decoded)finish();
  }
  if(state==='results'&&opened){const t=Math.min(1,(clock-selectionClock)/200);scene?.draw(clock-genStart,1,1,selection,reduced.matches?1:t*t*(3-2*t));}
  if(active&&pending()){if(!frame)frame=requestAnimationFrame(tick);}else{cancelAnimationFrame(frame);frame=0;last=null;}
 }
 function pending(){return tasks.length||(opened&&(state==='generating'||(state==='results'&&clock-selectionClock<200)));}
 function wake(){if(active&&!frame&&pending()){last=null;frame=requestAnimationFrame(tick);}}
 function updateLayout(){
  layoutPending=false;const bar=(parseFloat(getComputedStyle(nav).top)||0)+nav.offsetHeight,unitHeight=copy.getBoundingClientRect().height;
  const pin=Math.max(bar,bar+(innerHeight-bar-unitHeight)/2);copy.style.setProperty('--ecw-ai-copy-top',pin+'px');
  const desktop=!compact.matches&&!reduced.matches;
  if(!desktop){root.style.translate='';stageShift=0;}
  // Figma composition: creation 800×986; AI 600×658 at (100,169).
  // Keep a fixed, modest outer size and scale the whole AI design, never reflow it.
  const sr=surface.getBoundingClientRect(),available=Math.max(300,innerHeight-bar-80),width=.92*Math.min(sr.width*.9,available*800/986,520),height=width*986/800;
  root.style.setProperty('--ecw-create-width',width+'px');root.style.setProperty('--ecw-create-height',height+'px');root.style.setProperty('--ecw-ai-scale',width/800);
  const home=surface.querySelector('.ecw-story-visual>.ecw-region:first-child [data-node-id="1449:72933"]')?.getBoundingClientRect();
  if(home?.width){
   root.style.setProperty('--ecw-create-home-x',(home.left-sr.left-(sr.width-width)/2)+'px');
   root.style.setProperty('--ecw-create-home-y',(home.top-sr.top-(sr.height-height)/2)+'px');
   root.style.setProperty('--ecw-create-home-scale',home.width/width);
   root.style.setProperty('--ecw-create-home-clip',(1-(home.height/home.width)/(986/800))*100+'%');
  }
  const over=pin-beat.getBoundingClientRect().top;
  if(desktop&&over>=-80&&(focused||over>=32||pairReleased)){
   // The two sticky elements have different heights/containing blocks. Their
   // native bottom clamps must not make the preview lag behind the left copy.
   const rawTop=root.getBoundingClientRect().top-stageShift,stagePin=parseFloat(root.style.top)||bar+(innerHeight-bar-surface.getBoundingClientRect().height)/2;
   const leftShift=copy.getBoundingClientRect().top-pin;
   stageShift=stagePin+(pairReleased?leftShift:Math.min(0,leftShift))-rawTop;
   root.style.translate=`0 ${stageShift}px`;
  }else if(desktop){root.style.translate='';stageShift=0;}
  const box=root.getBoundingClientRect();
  const visible=box.bottom>bar&&box.top<innerHeight&&!document.hidden;const sceneVisible=visible&&(!desktop||override||over>=-80);
  replay.disabled=!sceneVisible;root.classList.toggle('is-scene-visible',sceneVisible);active=sceneVisible&&(focused||opened||tasks.length>0);
  if(desktop&&!override){focus(layoutReady&&(focused?over>=-80:over>=32));active=sceneVisible&&(focused||opened||tasks.length>0);}
  // Keep first-entry eligibility even if initialization finishes later. Never
  // replay in an unrelated section: it must still be this visible reading beat.
  const inBeat=over>=48&&beat.getBoundingClientRect().bottom>bar+80;
  if(desktop&&sceneVisible&&inBeat&&!started&&!manual){autoPending=true;root.dataset.aiAuto='queued';}
  if(layoutReady&&desktop&&sceneVisible&&inBeat&&autoPending&&!started&&!manual&&box.width>0){startAuto();active=true;}
  if(native&&createWindow){const target=createWindow.querySelector('[data-node-id="1449:73330"]'),r=target?.getBoundingClientRect(),c=createWindow.getBoundingClientRect();if(r&&c.width){native.style.cssText=`left:${(r.left-c.left)/c.width*100}%;top:${(r.top-c.top)/c.height*100}%;width:${r.width/c.width*100}%;height:${r.height/c.height*100}%`;}}
  if(!active){cancelAnimationFrame(frame);frame=0;last=null;}else wake();
 }
 function scheduleLayout(){if(!layoutPending){layoutPending=true;requestAnimationFrame(updateLayout);}}
 root.addEventListener('pointerdown',event=>{if(event.isTrusted&&event.target.closest('button,input,textarea,label'))takeover();},{capture:true,passive:true});
 root.addEventListener('keydown',event=>{if(event.isTrusted)takeover();if(event.key==='Escape'&&opened){event.preventDefault();close();}},{capture:true});
 replay.addEventListener('click',replayDemo);
 native?.addEventListener('click',()=>{open();updateLayout();});
 root.querySelector('[data-ai-close]').addEventListener('click',()=>{takeover();close();});prompt.addEventListener('input',count);
 root.querySelector('[data-ai-example]').addEventListener('click',()=>{takeover();fastInput();updateLayout();});
 styles.forEach((button,i)=>button.addEventListener('click',()=>setStyle(i)));choices.forEach((button,i)=>button.addEventListener('click',()=>setChoice(i)));
 [styles,choices].forEach(buttons=>buttons[0].parentElement.addEventListener('keydown',event=>{const i=buttons.indexOf(document.activeElement);if(i>=0&&['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){event.preventDefault();const n=event.key==='Home'?0:event.key==='End'?buttons.length-1:(i+(event.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length;buttons[n].focus({preventScroll:true});buttons[n].click();}}));
 root.querySelector('[data-ai-form]').addEventListener('submit',event=>{event.preventDefault();generate();});submit.addEventListener('click',()=>{if(state==='form')generate();else if(state==='results')apply();});
 back.addEventListener('click',()=>{if(state==='results'){setState('form');message('');}else if(state==='generating'){tasks=[];auto=false;setState('form');message('已取消生成，描述与风格已保留。');}else close();});
 root.querySelector('[data-ai-reference]').addEventListener('change',event=>{const file=event.target.files[0];if(!file)return;takeover();if(file.size>10*1024*1024||!(/image\/(jpeg|png|webp)/.test(file.type)||/\.(jpe?g|png|webp)$/i.test(file.name))){message('请选择不超过 10MB 的 JPG / PNG / WEBP 静态图。',true);event.target.value='';return;}if(uploadURL)URL.revokeObjectURL(uploadURL);uploadURL=URL.createObjectURL(file);const img=root.querySelector('[data-ai-reference-preview]');img.src=uploadURL;img.hidden=false;root.querySelector('[data-ai-reference-label]').textContent=file.name+' · 仅本地预览';message('');});
 // This composition has explicit Figma dimensions. Global font readiness and
 // dozens of decorative native images are not prerequisites for opening a form.
 async function prepareAssets(retry=false){
  if(assetsPending)return;
  assetsPending=true;assetError=false;decoded=false;const attempt=retry?++assetAttempt:assetAttempt;
  root.dataset.aiAssets='loading';
  try{
   if(!window.EsportsCoverAnimation)await EsportsLoading.script('scene',retry);
   if(!scene||retry)scene=EsportsCoverAnimation.create(root.querySelector('[data-ai-particles]'),{attempt});
   const artReady=Promise.all(choices.map(button=>{
    const image=button.querySelector('img');image.loading='eager';
    if(retry){const url=new URL(image.src);url.searchParams.set('ai_retry',String(attempt));image.src=url.href;}
    return image.decode();
   }));
   Promise.all([scene.ready,artReady]).then(()=>{
    assetsPending=false;decoded=true;root.dataset.aiAssets='ready';
    if(!assetError)message('');scheduleLayout();wake();
   }).catch(failed);
  }catch(error){failed();}
  function failed(){assetsPending=false;assetError=true;root.dataset.aiAssets='error';scheduleLayout();wake();}
 }
 EsportsLoading.observe(beat,()=>prepareAssets());
 EsportsLoading.observe(root,()=>prepareAssets());
 // Re-evaluate after initial DOM layout, not after window.load/fonts.ready.
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  layoutReady=true;root.dataset.aiLayoutReady='true';scheduleLayout();
 }));
 addEventListener('scroll',scheduleLayout,{passive:true});addEventListener('resize',scheduleLayout);document.addEventListener('visibilitychange',scheduleLayout);compact.addEventListener('change',()=>{if(compact.matches){takeover();}scheduleLayout();});reduced.addEventListener('change',()=>{if(reduced.matches){takeover();}scheduleLayout();});
 new ResizeObserver(scheduleLayout).observe(surface);new IntersectionObserver(scheduleLayout,{threshold:[0,.05]}).observe(root);
 setStyle(0);setChoice(0);setState('form');updateLayout();
})();
