(() => {
  const root = document.querySelector('.ds-faithful');
  if (!root) return;
  const compact = matchMedia('(max-width:760px)');
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  function reduceMedia(){
    root.querySelectorAll('img[data-still-src]').forEach(img=>img.src=reduced.matches?img.dataset.stillSrc:img.dataset.motionSrc);
    root.querySelectorAll('.ds-ring-feedback').forEach(link=>{const img=[...link.querySelectorAll('img')].at(-1);if(img)link.href=reduced.matches&&img.dataset.stillSrc?img.dataset.stillSrc:img.dataset.motionSrc||img.src;});
  }
  reduced.addEventListener('change',()=>{layout();update();});
  const originals = new Map();
  root.querySelectorAll('.ds-native-section:not(.ds-native-overview)').forEach(section => originals.set(section, section.innerHTML));
  const units = new Set();
  const rings = new Map();
  const ringDisposers = new Map();
  let historyIndex = 2;
  let story = null;
  let layoutDeck = null;
  let storySnap = null;
  let layoutSnap = null;
  let techDeck = null;
  let techFrame = 0;
  let techPlayback = null;
  let techLastY = scrollY;
  let editorDeck = null;
  let editorScene = null;
  let editorFrame = 0;
  const revealObservers = new Set();
  const motionDisposers = new Set();
  let alignmentFrame=0;
  let headingFrame=0;
  function alignHeadings(){
    headingFrame=0;
    // Use the dominant original 52px title at the full article scale, including
    // titles reparented into half-width story units. Scale glyphs, not positioning nodes.
    const size=compact.matches?25:Math.max(26,root.querySelector('.ds-project-mast').getBoundingClientRect().width/1920*52);
    root.style.setProperty('--ds-heading-pixels',`${size}px`);
    const center=node=>{const panel=node.closest('.ds-tech-track .ds-native-section');const r=(panel||root.querySelector('.ds-project-mast')).getBoundingClientRect();return r.left+r.width/2;};
    const centerNode=(node,target,scale)=>{const r=target.getBoundingClientRect();node.style.translate=`${(center(node)-r.left-r.width/2)/scale}px ${Number(node.dataset.dsOffsetY||0)/scale}px`;};
    root.querySelectorAll('[data-ds-heading-font]').forEach(node=>{
      if(compact.matches&&node.closest('.ds-mobile-diagram'))return;
      node.style.translate='none';
      const svg=node instanceof SVGElement;
      const image=node.tagName==='IMG';
      if(image){node.style.width=node.getAttribute('width')+'px';node.style.height=node.getAttribute('height')+'px';}
      const width=svg?Number(node.getAttribute('width')):node.offsetWidth;
      const scale=node.getBoundingClientRect().width/width;
      if(!scale||!Number.isFinite(scale))return;
      const ratio=size/(Number(node.dataset.dsHeadingFont)*scale);
      node.dataset.dsHeadingScale=ratio;
      if(image){
        node.style.width=Number(node.getAttribute('width'))*ratio+'px';
        node.style.height=Number(node.getAttribute('height'))*ratio+'px';
        if(!compact.matches&&node.hasAttribute('data-ds-center-title'))centerNode(node,node,scale);
        return;
      }
      let glyphs=node.querySelector(':scope > [data-ds-title-glyphs]');
      if(!glyphs){
        glyphs=svg?document.createElementNS('http://www.w3.org/2000/svg','g'):document.createElement('span');
        glyphs.dataset.dsTitleGlyphs='';
        if(!svg)glyphs.className='ds-title-glyphs';
        glyphs.append(...node.childNodes);node.append(glyphs);
      }
      if(svg)glyphs.setAttribute('transform',`scale(${ratio})`);
      else {
        glyphs.style.transformOrigin=getComputedStyle(node).textAlign==='center'?'center top':'left top';
        glyphs.style.transform=`scale(${ratio})`;
      }
      if(!compact.matches&&node.hasAttribute('data-ds-align-column')){
        glyphs.style.transformOrigin='left top';glyphs.style.textAlign='left';
        glyphs.style.width='max-content';glyphs.style.whiteSpace='pre';
      }
      if(!compact.matches&&node.hasAttribute('data-ds-center-title')){
        if(!svg){glyphs.style.width=root.querySelector('.ds-project-mast').clientWidth*.90/(scale*ratio)+'px';glyphs.style.textAlign='center';glyphs.style.transformOrigin='left top';}
        centerNode(node,glyphs,scale);
      }
    });
    if(!compact.matches)root.querySelectorAll('[data-ds-center-copy]').forEach(node=>{
      node.style.translate='none';node.style.textAlign='center';
      const scale=node.getBoundingClientRect().width/node.offsetWidth;
      if(scale)centerNode(node,node,scale);
    });
  }
  function scheduleHeadings(){if(!headingFrame)headingFrame=requestAnimationFrame(alignHeadings);}
  const observer = new ResizeObserver(entries => {
    entries.forEach(({target,contentRect}) => {
      if (target.matches('.ds-ring')) rings.get(target)?.();
      else if (target.matches('.ds-mobile-unit')) {
        const scale = contentRect.width / Number(target.dataset.width);
        target.style.height = `${Number(target.dataset.height) * scale}px`;
        target.firstElementChild.style.transform = `scale(${scale})`;
      } else target.style.setProperty('--ds-scale', contentRect.width / 1920);
    });
    if(layoutDeck&&!alignmentFrame)alignmentFrame=requestAnimationFrame(alignLayout);
    if(techDeck&&!techFrame)techFrame=requestAnimationFrame(alignTech);
    if(editorScene&&!editorFrame)editorFrame=requestAnimationFrame(editorScene.align);
    scheduleHeadings();
  });
  // Once a slide is triggered, its playback owns the transition to a full endpoint.
  function slidePlayback({stable,frames,duration,render,settle}){
    let index=0,target=0,busy=false,raf=0,serial=0,queued=null;
    const sample=(points,t)=>{for(let i=1;i<points.length;i++){if(t<=points[i][0]){const [a,x]=points[i-1],[b,y]=points[i];return x+(y-x)*(t-a)/(b-a);}}return points.at(-1)[1];};
    const api={get index(){return index;},get busy(){return busy;},
      to(next){
        if(busy){queued=next;return;}if(next===index)return;
        target=next;busy=true;const current=++serial,from=index,points=frames(from,next),started=performance.now(),length=duration(from,next);
        function tick(now){
          if(current!==serial)return;const t=Math.min(1,(now-started)/length);
          render(sample(points,t),true,next>from);
          if(t<1){raf=requestAnimationFrame(tick);return;}
          raf=0;index=next;render(stable[index],false,true);
          Promise.resolve(settle(index)).then(()=>{if(current!==serial)return;busy=false;render(stable[index],false,true);const waiting=queued;queued=null;if(waiting!==null&&waiting!==index)api.to(waiting);});
        }raf=requestAnimationFrame(tick);
      },
      show(next){if(busy)return;index=target=next;render(stable[index],false,true);},
      stop(){serial++;cancelAnimationFrame(raf);raf=0;busy=false;queued=null;index=target;render(stable[index],false,true);}
    };
    const events=new AbortController();document.addEventListener('visibilitychange',()=>{if(document.visibilityState!=='visible'&&busy)api.stop();},{signal:events.signal});
    motionDisposers.add(()=>{serial++;cancelAnimationFrame(raf);busy=false;queued=null;events.abort();});return api;
  }
  function snapSlide(deck,fixed,progress){
    const r=fixed.getBoundingClientRect(),p=(parseFloat(getComputedStyle(fixed).top)-deck.getBoundingClientRect().top)/(deck.offsetHeight-fixed.offsetHeight);if(document.visibilityState!=='visible'||r.bottom<=0||r.top>=innerHeight||p<0||p>1.05)return Promise.resolve();
    const top=deck.getBoundingClientRect().top+scrollY-parseFloat(getComputedStyle(fixed).top)+progress*(deck.offsetHeight-fixed.offsetHeight);
    if(Math.abs(scrollY-top)<1)return Promise.resolve();
    return new Promise(resolve=>{let timer;const done=()=>{clearTimeout(timer);removeEventListener('scrollend',done);resolve();};addEventListener('scrollend',done,{once:true});timer=setTimeout(done,900);scrollTo({top,behavior:'smooth'});});
  }
  function snapReading(beat){
    const r=beat.getBoundingClientRect();
    const top=document.querySelector('.site-header').getBoundingClientRect().height+root.querySelector('.ds-chapter-nav').getBoundingClientRect().height;
    if(!beat.isConnected||document.visibilityState!=='visible'||r.bottom<=top||r.top>=innerHeight)return Promise.resolve();
    const destination=r.top+scrollY+r.height/2-(top+innerHeight)/2;
    if(Math.abs(scrollY-destination)<1)return Promise.resolve();
    return new Promise(resolve=>{let timer;const done=()=>{clearTimeout(timer);removeEventListener('scrollend',done);resolve();};addEventListener('scrollend',done,{once:true});timer=setTimeout(done,900);scrollTo({top:destination,behavior:'smooth'});});
  }
  function readingPlayback(container,beats,select){
    let playback=null,lastY=scrollY,entered=false,arriving=false;
    const render=(position,playing,forward)=>{
      const index=playing?(forward?Math.ceil(position):Math.floor(position)):Math.round(position);
      select(index);container.dataset.active=String(index);container.dataset.readingPlayback=arriving?'snapping':playback?.busy?'playing':'settled';
    };
    playback=slidePlayback({stable:beats.map((_,i)=>i),frames:(from,to)=>[[0,from],[1,to]],duration:()=>720,render,settle:index=>snapReading(beats[index])});
    playback.show(0);
    return {get busy(){return arriving||playback.busy;},update(){
      const direction=scrollY-lastY;lastY=scrollY;
      const bar=document.querySelector('.site-header').getBoundingClientRect().height+root.querySelector('.ds-chapter-nav').getBoundingClientRect().height;
      const line=bar+(innerHeight-bar)*.60,r=container.getBoundingClientRect();
      if(arriving||playback.busy)return;
      if(r.bottom<=bar||r.top>=innerHeight){entered=false;let index=0;beats.forEach((beat,i)=>{if(beat.getBoundingClientRect().top<line)index=i;});playback.show(index);return;}
      if(!entered&&direction>0&&beats[0].querySelector('.ds-section-label').getBoundingClientRect().top<=line&&beats[0].getBoundingClientRect().top>0){
        entered=true;arriving=true;container.dataset.readingPlayback='snapping';snapReading(beats[0]).then(()=>{arriving=false;if(container.isConnected)render(playback.index,false,true);});return;
      }
      const index=playback.index;
      if(direction>0&&index<beats.length-1&&beats[index+1].querySelector('.ds-section-label').getBoundingClientRect().top<=line)playback.to(index+1);
      else if(direction<0&&index>0&&beats[index].querySelector('.ds-section-label').getBoundingClientRect().top>line)playback.to(index-1);
      else playback.show(index);
    }};
  }
  function unit(node, width, height) {
    const wrapper = document.createElement('div'); wrapper.className = 'ds-mobile-unit';
    wrapper.dataset.width = width; wrapper.dataset.height = height;
    const inner = document.createElement('div'); inner.className = 'ds-mobile-unit-content';
    inner.style.width = `${width}px`; inner.style.height = `${height}px`;
    inner.append(node); wrapper.append(inner); units.add(wrapper); return wrapper;
  }
  function resetPosition(node) { node.style.position='relative'; node.style.left='0'; node.style.top='0'; return node; }
  function copy(tag, text, className) { const el=document.createElement(tag);el.className=className;el.textContent=text;return el; }
  function handScene(frame) {
    const visual=document.createElement('div');visual.className='ds-story-visual live-native-frame';
    visual.style.width='1121px';visual.style.height='1111.589px';
    [...frame.children].filter(el=>parseFloat(el.style.left)>=790).forEach(el=>{
      el.style.left=(parseFloat(el.style.left)-799.02249)+'px';el.style.top=(parseFloat(el.style.top)-50)+'px';visual.append(el);
    });
    return visual;
  }
  function historyCarousel(section) {
    const frame=section.querySelector('.live-history-native-page');
    const order=[2,1,0,3,4];
    const originalFeatures=[...frame.querySelectorAll('.live-history-native-feature')];
    const originalMedia=[...frame.querySelectorAll('.live-history-native-media')];
    const features=order.map(i=>originalFeatures[i]);
    const media=order.map(i=>originalMedia[i]);
    const title=frame.querySelector('.live-history-native-title');
    const description=frame.querySelector('.live-history-native-description');
    const ring=document.createElement('div');ring.className='ds-ring';ring.tabIndex=0;
    ring.setAttribute('role','region');ring.setAttribute('aria-roledescription','轮播');
    ring.setAttribute('aria-label','过往探索，自动环形透视轮播，可暂停及使用左右方向键或拖动');
    const floor=document.createElement('div');floor.className='ds-ring-floor';floor.setAttribute('aria-hidden','true');ring.append(floor);
    const cards=media.map((node,i)=>{
      const card=document.createElement('article');card.className='ds-ring-card';card.dataset.index=i;
      const scale=document.createElement('div');scale.className='ds-ring-scale';
      const link=document.createElement('a');link.className='ds-ring-feedback';
      const image=[...node.querySelectorAll('img')].at(-1);
      link.href=image.src;link.setAttribute('data-image-preview','');
      const label=features[i].textContent.trim().replace(/\s+/g,' ');
      link.dataset.imageTitle=label;link.setAttribute('aria-label','选择 '+label);
      const caption=features[i];caption.style.cssText='position:absolute;left:0;top:0;width:259px;height:72px';
      caption.classList.add('ds-ring-caption');
      node.style.left='0';node.style.top='92px';node.style.position='absolute';
      link.append(caption,node);scale.append(link);card.append(scale);ring.append(card);
      return {card,scale,link,label};
    });
    const status=copy('span','','ds-sr-only');status.setAttribute('aria-live','polite');ring.append(status);
    let active=historyIndex, drag=null, suppress=0, tapIndex=null, autoPosition=active;
    let hovered=false,keyFocused=false,visible=false,userPaused=false,raf=0,resumeTimer=0,manualUntil=0;
    const abort=new AbortController();
    const wrap=value=>((value%cards.length)+cards.length)%cards.length;
    function render(position=active) {
      const width=ring.clientWidth,small=width<1000,cardWidth=small?Math.min(180,width*.46):259;
      const radius=small?width*.34:600,depth=small?155:330,height=small?cardWidth/259*700+65:760;
      ring.style.height=height+'px';ring.style.setProperty('--ring-card-width',cardWidth+'px');
      ring.style.setProperty('--ring-card-height',cardWidth/259*700+'px');
      cards.forEach(({card,scale,link},i)=>{
        let distance=wrap(i-position+2.5)-2.5;
        const angle=distance*2*Math.PI/cards.length;
        const x=Math.sin(angle)*radius,z=(Math.cos(angle)-1)*depth,y=small?Math.abs(distance)*11:Math.abs(distance)*27;
        card.style.transform=`translate3d(${x}px,${y}px,${z}px) rotateY(${-distance*28}deg)`;
        card.style.zIndex=String(10-Math.round(Math.abs(distance)*3));
        card.style.opacity=String((1-Math.abs(distance)*.17)*Math.min(1,Math.max(0,(2.5-Math.abs(distance))*2)));
        scale.style.transform=`scale(${cardWidth/259})`;
        const selected=i===wrap(active);
        card.classList.toggle('is-active',selected);link.tabIndex=selected?0:-1;
        link.setAttribute('aria-label',(selected?'放大 ':'选择 ')+cards[i].label);
        if(selected)link.setAttribute('aria-current','true');else link.removeAttribute('aria-current');
      });
    }
    function announce(){status.textContent=`${String(active+1).padStart(2,'0')} / 05`;}
    function stopAuto(){cancelAnimationFrame(raf);raf=0;ring.classList.remove('is-autoplay');status.setAttribute('aria-live','polite');}
    function scheduleAuto(){
      clearTimeout(resumeTimer);resumeTimer=0;
      ring.setAttribute('aria-label',`过往探索，环形透视轮播，${userPaused?'已暂停':'自动转动'}，悬停暂停，左右方向键切换，空格暂停或继续`);
      const eligible=visible&&!userPaused&&!hovered&&!keyFocused&&!drag&&!reduced.matches&&document.visibilityState==='visible';
      if(!eligible||performance.now()<manualUntil){stopAuto();if(eligible)resumeTimer=setTimeout(scheduleAuto,manualUntil-performance.now()+10);return;}
      if(raf)return;
      const started=performance.now(),anchor=autoPosition;
      ring.classList.add('is-autoplay');status.setAttribute('aria-live','off');
      function tick(now){
        if(!ring.isConnected){stopAuto();return;}
        autoPosition=anchor+(now-started)/6500;
        const nearest=wrap(Math.round(autoPosition));
        if(nearest!==active){active=nearest;historyIndex=active;announce();}
        render(autoPosition);raf=requestAnimationFrame(tick);
      }
      raf=requestAnimationFrame(tick);
    }
    function select(index,manual=true) {
      stopAuto();active=wrap(Math.round(index));historyIndex=active;autoPosition=active;render(active);announce();
      if(manual)manualUntil=performance.now()+6500;scheduleAuto();
    }
    ring.addEventListener('pointerenter',()=>{hovered=true;scheduleAuto();});
    ring.addEventListener('pointerleave',()=>{hovered=false;scheduleAuto();});
    ring.addEventListener('focusin',event=>{keyFocused=event.target.matches(':focus-visible');scheduleAuto();});
    ring.addEventListener('focusout',()=>queueMicrotask(()=>{keyFocused=ring.contains(document.activeElement)&&document.activeElement.matches(':focus-visible');scheduleAuto();}));
    document.addEventListener('visibilitychange',scheduleAuto,{signal:abort.signal});
    reduced.addEventListener('change',scheduleAuto,{signal:abort.signal});
    const visibility=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting&&entries[0].intersectionRatio>.12;scheduleAuto();},{threshold:[0,.12]});
    visibility.observe(ring);
    ring.addEventListener('click',event=>{
      if(event.target.closest('button'))return;
      const hit=event.target.closest('.ds-ring-card');
      const index=tapIndex??(hit?Number(hit.dataset.index):null);tapIndex=null;
      if(index===null)return;
      if(performance.now()<suppress){event.preventDefault();event.stopPropagation();return;}
      if(index!==active){event.preventDefault();event.stopPropagation();select(index);}
      else if(!event.target.closest('[data-image-preview]')){
        // Hover transforms may retarget the native click to the common scene.
        // Retain the down/up target rather than making the user click twice.
        event.preventDefault();event.stopPropagation();cards[index].link.click();
      }
    });
    ring.addEventListener('keydown',event=>{
      if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();select(active+(event.key==='ArrowRight'?1:-1));}
      if(event.key==='Home'||event.key==='End'){event.preventDefault();select(event.key==='Home'?0:4);}
      if(event.code==='Space'){event.preventDefault();userPaused=!userPaused;scheduleAuto();}
    });
    ring.addEventListener('dragstart',event=>event.preventDefault());
    ring.addEventListener('pointerdown',event=>{
      if(event.button!==0||event.target.closest('button')){tapIndex=null;return;}
      tapIndex=null;
      const card=event.target.closest('.ds-ring-card');
      stopAuto();manualUntil=performance.now()+6500;
      drag={x:event.clientX,y:event.clientY,start:autoPosition,moved:false,id:event.pointerId,index:card?Number(card.dataset.index):null};
    });
    ring.addEventListener('pointermove',event=>{
      if(!drag)return;const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
      if(!drag.moved&&Math.abs(dx)>8&&Math.abs(dx)>Math.abs(dy)){drag.moved=true;ring.classList.add('is-dragging');ring.setPointerCapture(event.pointerId);}
      if(drag.moved){event.preventDefault();const scale=ring.getBoundingClientRect().width/ring.clientWidth;render(drag.start-dx/(ring.clientWidth<1000?160:340)/scale);}
    });
    function finish(event) {
      if(!drag)return;
      if(drag.moved){
        const dx=event.clientX-drag.x,scale=ring.getBoundingClientRect().width/ring.clientWidth;
        const step=ring.clientWidth<1000?160:340;
        let delta=Math.round(-dx/step/scale);if(!delta&&Math.abs(dx)>30)delta=dx<0?1:-1;
        select(drag.start+delta);suppress=performance.now()+400;
      } else tapIndex=drag.index;
      drag=null;ring.classList.remove('is-dragging');
      scheduleAuto();
    }
    ring.addEventListener('pointerup',finish);ring.addEventListener('pointercancel',()=>{drag=null;tapIndex=null;ring.classList.remove('is-dragging');render(autoPosition);scheduleAuto();});
    if(compact.matches) {
      frame.replaceChildren(copy('h2',title.textContent,'ds-mobile-title'),copy('p',description.textContent,'ds-mobile-description'),ring);
      section.classList.add('ds-mobile-native');
    } else {frame.replaceChildren(title,description,ring);section.classList.add('ds-has-ring');}
    rings.set(ring,()=>render(autoPosition));observer.observe(ring);select(active,false);
    ringDisposers.set(ring,()=>{stopAuto();clearTimeout(resumeTimer);visibility.disconnect();abort.abort();});
  }
  function scrollStory() {
    const brief=root.querySelector('#ds-brief'),landscape=root.querySelector('#ds-landscape');
    const first=brief.querySelector('.live-native-frame'),second=landscape.querySelector('.live-native-frame');
    const positions=[...first.children].filter(el=>el.classList.contains('live-native-position'));
    const art=positions.find(el=>parseFloat(el.style.width)>980);
    const copies=positions.filter(el=>el!==art);
    const body=[...first.children].filter(el=>el.classList.contains('live-native-copy')&&parseFloat(el.style.left)<900);
    const nativeCopy=document.createElement('div');nativeCopy.className='live-native-frame ds-story-native-copy';
    [...copies,...body].forEach(el=>{el.style.left=(parseFloat(el.style.left)-120)+'px';el.style.top=(parseFloat(el.style.top)-328)+'px';nativeCopy.append(el);});
    nativeCopy.style.width='940px';nativeCopy.style.height='470px';
    const content=document.createElement('div');content.className='live-native-frame ds-story-native-copy';content.style.width='960px';content.style.height='760px';
    [...second.children].filter(el=>el.classList.contains('live-native-art')||el.classList.contains('live-native-collage')||(el.classList.contains('live-native-position')&&parseFloat(el.style.left)<1000)).forEach(el=>{
      el.style.left=(parseFloat(el.style.left)-130.56)+'px';el.style.top=(parseFloat(el.style.top)-217.52)+'px';content.append(el);
    });
    const label1=brief.querySelector('.ds-section-label'),label2=landscape.querySelector('.ds-section-label');
    brief.replaceChildren(label1,unit(nativeCopy,940,470));landscape.replaceChildren(label2,unit(content,960,760));
    brief.classList.add('ds-story-beat');landscape.classList.add('ds-story-beat');
    story=document.createElement('section');story.className='ds-container ds-scroll-story';story.setAttribute('aria-label','设计命题与行业现状，滚动叙事');
    const left=document.createElement('div');left.className='ds-story-reading';
    const right=document.createElement('div');right.className='ds-story-aside';
    const visual=handScene(first);visual.dataset.dsSharedPhone='';
    const phone=visual.querySelector('.live-native-phone');
    const game=document.createElement('div');game.className='ds-story-game';
    const image=document.createElement('img');image.src='/assets/live-framework/f2934b28d0bf2f62.webp';image.alt='横屏游戏画面被压缩在竖屏直播框架中';image.width=1600;image.height=901;game.append(image);phone.append(game);
    const fixed=document.createElement('div');fixed.className='ds-story-fixed';fixed.append(unit(visual,1121,1111.589));
    right.append(fixed);left.append(brief,landscape);story.append(left,right);
    root.querySelector('#live-framework-content').before(story);
    if(!reduced.matches)storySnap=readingPlayback(story,[brief,landscape],index=>story.classList.toggle('is-game',index===1));
  }
  function layoutParts(section) {
    const frame=section.querySelector('.ds-native-root');
    const left=document.createElement('div');left.className='live-native-frame';left.style.width='760px';left.style.height='650px';
    const scene=document.createElement('div');scene.className='live-native-frame';scene.style.width='1150px';scene.style.height='930px';
    const leftNodes=[...frame.children].filter(el=>parseFloat(el.style.left)<200);
    const rightNodes=[...frame.children].filter(el=>parseFloat(el.style.left)>=730&&parseFloat(el.style.width)<1200);
    const x=Math.min(...rightNodes.map(el=>parseFloat(el.style.left))),y=Math.min(...rightNodes.map(el=>parseFloat(el.style.top)));
    const width=Math.max(...rightNodes.map(el=>parseFloat(el.style.left)+parseFloat(el.style.width)))-x;
    leftNodes.forEach(el=>{el.style.left=(parseFloat(el.style.left)-96)+'px';el.style.top=(parseFloat(el.style.top)-225)+'px';left.append(el);});
    rightNodes.forEach(el=>{el.style.left=(parseFloat(el.style.left)-x+(1150-width)/2)+'px';el.style.top=(parseFloat(el.style.top)-y)+'px';scene.append(el);});
    return {left,scene};
  }
  function layoutScroll() {
    const sections=['#live-framework-layout','#ds-layout-small','#ds-layout-large'].map(id=>root.querySelector(id));
    const left=document.createElement('div');left.className='ds-layout-reading';
    const right=document.createElement('div');right.className='ds-layout-aside';
    const fixed=document.createElement('div');fixed.className='ds-layout-fixed';
    const preview=document.createElement('div');preview.className='ds-layout-preview';
    const scenes=[];
    sections.forEach((section,i)=>{
      const {left:copy,scene}=layoutParts(section),label=section.querySelector('.ds-section-label');
      section.replaceChildren(label,unit(copy,760,650));section.classList.add('ds-layout-beat');section.dataset.layoutIndex=i;
      const panel=unit(scene,1150,930);panel.classList.add('ds-layout-scene');panel.dataset.layoutScene=i;
      scenes.push(panel);preview.append(panel);left.append(section);
    });
    layoutDeck=document.createElement('section');layoutDeck.className='ds-container ds-layout-story';layoutDeck.setAttribute('aria-label','三种直播布局的滚动对照');
    fixed.append(preview);right.append(fixed);layoutDeck.append(left,right);root.querySelector('#ds-scenarios').before(layoutDeck);
    if(!reduced.matches)layoutSnap=readingPlayback(layoutDeck,sections,index=>scenes.forEach((scene,i)=>{scene.classList.toggle('is-active',i===index);scene.inert=i!==index;scene.setAttribute('aria-hidden',String(i!==index));}));
  }
  function alignLayout(){
    alignmentFrame=0;if(!layoutDeck)return;
    const title=layoutDeck.querySelector('.ds-layout-beat .live-native-bold');
    const aside=layoutDeck.querySelector('.ds-layout-aside'),fixed=layoutDeck.querySelector('.ds-layout-fixed');
    const offset=title.getBoundingClientRect().top-layoutDeck.getBoundingClientRect().top;
    aside.style.paddingTop=Math.max(0,offset)+'px';
    const header=document.querySelector('.site-header').getBoundingClientRect().height;
    fixed.style.top=Math.max(header+72,(innerHeight+header+58-fixed.getBoundingClientRect().height)/2)+'px';
  }
  function exploration(section) {
    const original=section.querySelector('.ds-native-root');
    const heading=original.querySelector('svg[aria-label*="第一条思路"]');
    const intro=original.querySelector('[data-node-id="1146:49066"]');
    const images=['1143:49903','1143:49907','1143:49911'].map(id=>original.querySelector(`[data-node-id="${id}"]`));
    const titles=['1143:49905','1143:49909','1143:49913'].map(id=>original.querySelector(`[data-node-id="${id}"]`));
    const descriptions=['1143:49906','1143:49910','1143:49914'].map(id=>original.querySelector(`[data-node-id="${id}"]`));
    const label=section.querySelector('.ds-section-label');
    if(compact.matches){
      const cards=[...original.querySelectorAll('[data-name="焦点变化"]')].sort((a,b)=>parseFloat(a.style.left)-parseFloat(b.style.left));
      const grid=document.createElement('div');grid.className='ds-mobile-focus-cards';
      cards.forEach((card,i)=>{
        resetPosition(card);images[i].style.cssText='position:absolute;left:109.6px;top:31.3px;width:217.5px;height:471.54px';
        titles[i].style.left='0';titles[i].style.top='522px';titles[i].style.width='436.74px';
        descriptions[i].style.left='0';descriptions[i].style.top='574px';descriptions[i].style.width='436.74px';
        card.append(images[i],titles[i],descriptions[i]);grid.append(unit(card,436.74,639.45));
      });
      section.replaceChildren(label,copy('h2',heading.getAttribute('aria-label'),'ds-mobile-title'),copy('p',intro.textContent,'ds-mobile-description'),grid);
      section.classList.add('ds-mobile-native');return;
    }
    // Retain all three original surfaces, captions and arrows on their native axes.
    images.forEach((image,i)=>image.style.transform=`matrix(1,0,0,1,${196.61406+i*522},278.40039)`);
  }
  function technicalScroll(){
    const sections=['#ds-mechanism-merged','#ds-mechanism-split'].map(id=>root.querySelector(id));
    techDeck=document.createElement('section');techDeck.className='ds-container ds-tech-scroll';
    techDeck.setAttribute('aria-label','传统推流到分区拼接：向下滚动横向对照');
    const fixed=document.createElement('div');fixed.className='ds-tech-fixed';
    const viewport=document.createElement('div');viewport.className='ds-tech-viewport';
    const track=document.createElement('div');track.className='ds-tech-track';
    sections[0].before(techDeck);track.append(...sections);viewport.append(track);fixed.append(viewport);techDeck.append(fixed);
    techLastY=scrollY;
    techPlayback=slidePlayback({stable:[0,1],frames:(from,to)=>[[0,from],[1,to]],duration:()=>720,
      render:position=>{techDeck.dataset.playback=techPlayback?.busy?'playing':'settled';const eased=position*position*(3-2*position);techDeck.dataset.progress=eased.toFixed(3);track.style.transform=`translateX(${-eased*viewport.clientWidth}px)`;sections.forEach((section,i)=>{section.inert=i!==Math.round(eased);section.setAttribute('aria-hidden',String(i!==Math.round(eased)));});},
      settle:index=>snapSlide(techDeck,fixed,index?.85:.10)});
    observer.observe(fixed);
  }
  function alignTech(){
    techFrame=0;if(!techDeck)return;
    const fixed=techDeck.querySelector('.ds-tech-fixed'),viewport=techDeck.querySelector('.ds-tech-viewport');
    const top=parseFloat(getComputedStyle(fixed).top),available=Math.max(260,innerHeight-top-24);
    const width=Math.min(techDeck.clientWidth,(available-42)*1920/850);
    fixed.style.width=width+'px';
    const height=Math.max(...[...techDeck.querySelectorAll('.ds-native-section')].map(section=>section.getBoundingClientRect().height));
    viewport.style.height=height+'px';
    techDeck.style.height=(height+Math.max(900,innerHeight*1.15))+'px';
    updateTech();if(editorScene)editorScene.update();
  }
  function updateTech(){
    if(!techDeck||!techPlayback)return;
    const fixed=techDeck.querySelector('.ds-tech-fixed'),viewport=techDeck.querySelector('.ds-tech-viewport');
    const span=techDeck.offsetHeight-viewport.offsetHeight;
    const p=(parseFloat(getComputedStyle(fixed).top)-techDeck.getBoundingClientRect().top)/span;
    const direction=scrollY-techLastY;techLastY=scrollY;
    const r=viewport.getBoundingClientRect(),visible=r.bottom>0&&r.top<innerHeight&&p>=0&&p<=1.05;
    techDeck.dataset.playback=techPlayback.busy?'playing':'settled';
    if(techPlayback.busy)return;
    if(!visible){techPlayback.show(p>=.5?1:0);return;}
    if(direction>0&&techPlayback.index===0&&p>=.26)techPlayback.to(1);
    else if(direction<0&&techPlayback.index===1&&p<=.64)techPlayback.to(0);
    else techPlayback.show(techPlayback.index);
  }

  function mobileExtended(section,index) {
    if(index>=22){mobileNext(section,index);return;}
    if(index>=16){mobileResearch(section,index);return;}
    if(index>=11){mobileLater(section,index);return;}
    if(index===10){exploration(section);return;}
    const frame=section.querySelector('.ds-native-root');
    const label=section.querySelector('.ds-section-label');
    if(index===6||index===7){const {left,scene}=layoutParts(section);section.replaceChildren(label,unit(left,760,650),unit(scene,1150,930));}
    if(index===8){
      const title=frame.querySelector('[data-name="核心结论"]');
      const cards=[...frame.querySelectorAll('[data-name="瞬间 / 实录"]')].sort((a,b)=>parseFloat(a.style.left)-parseFloat(b.style.left));
      const videos=[...section.querySelectorAll('iframe')];
      const captions=['1143:49885','1143:49888'].map(id=>frame.querySelector(`[data-node-id="${id}"]`));
      const grid=document.createElement('div');grid.className='ds-mobile-video-cards';
      cards.forEach((card,i)=>{resetPosition(card);videos[i].style.cssText='position:absolute;left:20px;top:20px;width:750px;height:469px;border:0;border-radius:7px';captions[i].style.left='20px';captions[i].style.top='533px';captions[i].style.width='750px';captions[i].style.textAlign='center';card.append(videos[i],captions[i]);grid.append(unit(card,790.54,630.74));});
      section.replaceChildren(label,copy('h2',title.textContent,'ds-mobile-title'),grid);
    }
    if(index===9){
      const grid=document.createElement('div');grid.className='ds-mobile-issue-cards';
      [['1166:49565','1166:49566'],['1166:49569','1166:49570'],['1166:49573','1166:49574']].forEach((ids,i)=>{
        const card=document.createElement('div');card.style.width='460px';card.style.height='460px';card.style.position='relative';
        const background=document.createElement('img');background.src=`/assets/live-framework/web-pilot/issues-original-circle-${i+1}.webp`;background.alt='';background.style.cssText='position:absolute;inset:0;width:100%;height:100%';
        const number=frame.querySelector(`[data-node-id="${ids[0]}"]`),text=frame.querySelector(`[data-node-id="${ids[1]}"]`);
        number.style.left='115px';number.style.top='95px';text.style.left='30px';text.style.top='229px';card.append(background,number,text);grid.append(unit(card,460,460));
      });
      const goal=frame.querySelector('[data-node-id="1166:49579"]').textContent;
      section.replaceChildren(label,copy('h2','固定布局的三个局限','ds-mobile-title'),grid,copy('p',goal,'ds-mobile-goal'));
    }
    section.classList.add('ds-mobile-native');
  }
  function revealIssues() {
    const section=root.querySelector('#ds-issues');
    // Keep the designed circles and their copy steady; revealing them after they
    // were already painted caused a visible flash, especially with staggered delays.
    if(reduced.matches||!section||compact.matches||!Element.prototype.animate)return;
    const wipes=[...section.querySelectorAll('.card-wipe-down')];
    const target=section.querySelector('[data-node-id="1166:49578"]');if(!target)return;
    let animations=[];
    localEntrance(target,{
      prepare:()=>{wipes.forEach(node=>node.style.clipPath='inset(0 0 100% 0)');section.dataset.goalWipe='waiting';},
      start:()=>{animations=wipes.map(node=>node.animate([{clipPath:'inset(0 0 100% 0)'},{clipPath:'inset(0 0 0 0)'}],{duration:750,delay:node.tagName==='IMG'?0:260,fill:'both',easing:'cubic-bezier(.22,.7,.2,1)'}));section.dataset.goalWipe='played';},
      reset:()=>{animations.forEach(animation=>animation.cancel());animations=[];wipes.forEach(node=>node.style.removeProperty('clip-path'));},threshold:.25
    });
  }
  function mobileLater(section,index){
    const frame=section.querySelector('.ds-native-root'),label=section.querySelector('.ds-section-label');
    const texts={
      11:['传统横屏/竖屏开播推流方式','放在同一画布合成后推流，布局固定，无法在看播端改变游戏与摄像头布局。','完整视频源 → 合并推流 → 观众端固定布局'],
      12:['更灵活的推流方式','传输时放在一起，呈现时仍能分开，对性能影响小。','完整视频源 → 分区拼接单路上行 → 客户端切割 → 可任意重新布局'],
      13:['主播的意见如何','趁着运营进行主播访谈的机会提前咨询了主播意见：'],
      14:['思路转换：布局的调整适配迁移至主播端控制','抖音现有开播工具：直播伴侣'],
      15:['聚焦到主播端现有能力——双屏开播','与常规竖屏、横屏开播平级，设有“双屏”开播入口。']
    };
    const [title,intro,flow]=texts[index];
    const content=[label,copy('h2',title,'ds-mobile-title'),copy('p',intro,'ds-mobile-description')];
    if(flow)content.push(copy('p',flow,'ds-mobile-flow'));
    if(index===13){
      const quote=[...frame.querySelectorAll('p')].map(p=>p.textContent.trim()).find(t=>t.includes('你让我选'));
      const image=frame.querySelector('img[src*="c00b4d75"]');
      const card=document.createElement('blockquote');card.className='ds-mobile-quote';
      if(image){image.style.cssText='display:block;width:64px;height:64px;object-fit:cover;border-radius:50%;margin-bottom:16px';card.append(image);}
      card.append(copy('h3','寂然 · 254万粉','ds-mobile-quote-name'),copy('p',quote,'ds-mobile-quote-text'));
      content.push(copy('p','技术可实现 → 观众有诉求 → 主播的意见如何','ds-mobile-flow'),card,copy('p','直播画面内容必须由主播掌控，任何调整都需要保证主播知会。','ds-mobile-goal'));
    }else if(index>=14){
      const media=frame.querySelector('.live-pivot-ui');
      const image=media?.querySelector('img')||frame.querySelector('img[src*="ui-1143"]');
      const link=document.createElement('a');link.href=media?.href||image.src;link.dataset.imagePreview='';link.dataset.imageTitle=title;
      image.style.cssText='display:block;width:100%;height:auto;max-width:none';link.append(image);content.push(link);
      if(index===15)content.push(copy('p','双屏模式下设有两个预览窗口，展示竖屏开播与横屏开播的不同布局效果，主播可在横屏窗口调整布局，竖屏效果固定。','ds-mobile-description'),copy('p','摄像头不遮挡屏幕，适配横竖屏看播，是当前游戏内容的消费体验的更优解。','ds-mobile-goal'));
    }else{
      frame.style.left='0';frame.style.top='0';
      const diagram=document.createElement('div');diagram.className='ds-mobile-diagram';
      const zoom=copy('button','放大流程图','ds-diagram-zoom');zoom.type='button';zoom.setAttribute('aria-pressed','false');
      const pan=document.createElement('div');pan.className='ds-mobile-diagram-pan';pan.append(unit(frame,1920,1080));diagram.append(zoom,pan);
      zoom.addEventListener('click',()=>{const enlarged=diagram.classList.toggle('is-zoomed');zoom.textContent=enlarged?'恢复总览':'放大流程图';zoom.setAttribute('aria-pressed',String(enlarged));});content.push(diagram);
    }
    section.replaceChildren(...content);section.classList.add('ds-mobile-native');
  }
  function revealMechanisms(){
    if(reduced.matches||!Element.prototype.animate)return;
    root.querySelectorAll('#ds-mechanism-merged,#ds-mechanism-split').forEach(section=>{
      const nodes=[...section.querySelectorAll('.live-tech-flow-arrow,.card-wipe-down')];if(!nodes.length)return;
      const io=new IntersectionObserver(entries=>{if(!entries.some(e=>e.isIntersecting))return;nodes.forEach((node,i)=>node.animate([{clipPath:node.classList.contains('card-wipe-down')?'inset(0 0 100% 0)':'inset(0 100% 0 0)'},{clipPath:'inset(0 0 0 0)'}],{duration:500,delay:i*100,easing:'ease-out'}));io.disconnect();},{threshold:.2});
      io.observe(section);revealObservers.add(io);
    });
  }
  function mobileResearch(section,index){
    const texts={
      16:['收益显著，渗透极低','人均看播时长 +11.2%，预览流人均停留时长 +21.2%，送礼渗透 +13.4%。双屏日均开播占比 2.61%，日均看播占比 9.14%，看播 PV 占比 2.94%。','明明看播体验更好，张大仙、女流等头部主播也在用，为什么使用的主播并不多？'],
      17:['4,651 位主播参与填答','调研近 30 天使用直播伴侣开播的游戏主播，通过问卷量化假设，并选取部分主播深入访谈。范围涵盖使用现状与认知、使用或弃用原因、体验反馈与优化诉求。','来源：《直播伴侣双屏开播主播调研》｜统计截至 2025.03.17 21:30'],
      18:['认知成本高，不符合操作习惯','“双屏”概念不好理解，入口也缺乏说明。入口与横屏、竖屏开播平级，主播设置好开播界面后极少操作这部分。','主播误以为开启双屏需要两台显示器。'],
      19:['操作成本高，布局不合理','竖屏预览区可编辑，但区域小；横屏预览区域大，但无法编辑。'],
      20:['摄像头与公屏的冲突','竖屏摄像头大小固定，公屏能显示的弹幕变少。','“会开摄像头，但不想把摄像头放那么大”\n“双屏后，直播间聊天的弹幕，直播间的人看不到几条”'],
      21:['明确项目设计目标','提升双屏使用量 → 普及更优直播间框架 → 提升看播体验。','解决认知问题，修复体验问题。']
    };
    const [title,intro,detail]=texts[index],frame=section.querySelector('.ds-native-root'),label=section.querySelector('.ds-section-label');
    const content=[label,copy('h2',title,'ds-mobile-title'),copy('p',intro,'ds-mobile-description')];
    if(index===16){
      const cards=document.createElement('div');cards.className='ds-mobile-research-cards';
      ['1143:50289','1143:50301'].forEach(id=>{
        const card=resetPosition(frame.querySelector(`[data-node-id="${id}"]`));card.style.transform='none';
        cards.append(unit(card,709.91998,553.32001));
      });
      section.replaceChildren(...content,cards,copy('p',detail,'ds-mobile-description'));
      section.classList.add('ds-mobile-native');return;
    }
    const diagram=document.createElement('div');diagram.className='ds-mobile-diagram';
    const zoom=copy('button','放大原稿','ds-diagram-zoom');zoom.type='button';zoom.setAttribute('aria-pressed','false');
    const pan=document.createElement('div');pan.className='ds-mobile-diagram-pan';
    // Crop only the original slide metadata band; preserve every research diagram.
    const art=document.createElement('div');art.className='ds-research-art';art.style.cssText='position:relative;width:1920px;height:915px;overflow:hidden';
    const offset=document.createElement('div');offset.style.cssText='position:absolute;left:0;top:-145px;width:1920px;height:1080px';offset.append(frame);art.append(offset);
    pan.append(unit(art,1920,915));diagram.append(zoom,pan);
    zoom.addEventListener('click',()=>{const enlarged=diagram.classList.toggle('is-zoomed');zoom.textContent=enlarged?'恢复总览':'放大原稿';zoom.setAttribute('aria-pressed',String(enlarged));});
    content.push(diagram);if(detail)content.push(copy('p',detail,'ds-mobile-description'));
    section.replaceChildren(...content);section.classList.add('ds-mobile-native');
  }
  // Observe the actual content, below both navigation bars. Re-entering replays it.
  function localEntrance(target,{prepare,start,reset,threshold=.2}){
    // A separate geometry probe remains observable while the art itself is clipped.
    const trigger=document.createElement('span');trigger.setAttribute('aria-hidden','true');trigger.dataset.dsMotionTrigger='';
    const align=()=>{trigger.style.cssText=target.style.cssText;Object.assign(trigger.style,{position:'absolute',left:target.offsetLeft+'px',top:target.offsetTop+'px',width:target.offsetWidth+'px',height:target.offsetHeight+'px',margin:'0',padding:'0',border:'0',opacity:'0',clipPath:'none',pointerEvents:'none'});};
    target.before(trigger);align();const sizing=new ResizeObserver(align);sizing.observe(target);
    prepare();let active=false;
    const top=Math.ceil(document.querySelector('.site-header').getBoundingClientRect().height+root.querySelector('.ds-chapter-nav').getBoundingClientRect().height);
    const io=new IntersectionObserver(entries=>entries.forEach(entry=>{
      if(!entry.isIntersecting){if(active){reset();prepare();active=false;}return;}
      if(!active&&entry.intersectionRatio>=threshold){active=true;start();}
    }),{rootMargin:`-${top}px 0px -${Math.round(innerHeight*.16)}px 0px`,threshold:[0,threshold]});
    io.observe(trigger);revealObservers.add(io);
    motionDisposers.add(()=>{io.disconnect();sizing.disconnect();trigger.remove();reset();});
  }
  function downwardEntrance(target,nodes,marker){
    let animations=[];
    const reset=()=>{animations.forEach(animation=>animation.cancel());animations=[];nodes.forEach(node=>node.style.removeProperty('clip-path'));};
    localEntrance(target,{
      prepare:()=>{nodes.forEach(node=>node.style.clipPath='inset(0 0 100% 0)');if(marker)marker.dataset.wipeState='waiting';},
      start:()=>{animations=nodes.map((node,i)=>node.animate([{clipPath:'inset(0 0 100% 0)'},{clipPath:'inset(0 0 0 0)'}],{duration:850,delay:i?450:0,fill:'both',easing:'cubic-bezier(.22,.7,.2,1)'}));if(marker)marker.dataset.wipeState='played';},
      reset,threshold:.25
    });
  }
  function revealFeedback(){
    if(reduced.matches||!Element.prototype.animate)return;
    const section=root.querySelector('#ds-interviews');
    const target=section.querySelector(compact.matches?'.ds-mobile-quote':'[data-node-id="1143:50075"]');
    if(target)downwardEntrance(target,[target],target);
    const arrow=section.querySelector('[data-node-id="1174:63114"]');
    if(arrow){
      const principle=['1147:49048','1147:49049','1166:49592'].map(id=>section.querySelector(`[data-node-id="${id}"]`)).filter(Boolean);
      downwardEntrance(arrow,[arrow,...principle],arrow);
    }
  }
  function rollingNumber(number,delay,animations,startTime){
    const value=number.dataset.liveCounter,visual=document.createElement('span');visual.setAttribute('aria-hidden','true');
    const accessible=copy('span',value,'live-number-accessible'),tracks=[];
    for(const character of value){
      if(!/\d/.test(character)){visual.append(document.createTextNode(character));continue;}
      const window=document.createElement('span');window.className='live-digit-window';
      const track=document.createElement('span');track.className='live-digit-track';const rows=10+Number(character);
      for(let i=0;i<=rows;i++)track.append(copy('span',String(i%10),''));
      window.append(track);visual.append(window);tracks.push({track,rows});
    }
    number.replaceChildren(visual,accessible);number.style.removeProperty('visibility');
    tracks.forEach(({track,rows})=>{const animation=track.animate([{transform:'translateY(0)'},{transform:`translateY(${-rows*1.3}em)`}],{duration:1150,delay,fill:'both',easing:'cubic-bezier(.22,.8,.24,1)'});animation.startTime=startTime;animations.push(animation);});
  }
  function revealResearch(){
    if(reduced.matches||!Element.prototype.animate)return;
    root.querySelectorAll('#ds-awareness,#ds-usability').forEach(section=>{
      const bars=[...section.querySelectorAll('[data-live-bar]')];if(!bars.length)return;
      let target=bars[0].parentElement;while(target&&!bars.every(bar=>target.contains(bar)))target=target.parentElement;
      const numbers=bars.map(bar=>bar.nextElementSibling).filter(number=>number?.hasAttribute('data-live-counter'));
      // Hidden lazy SVG fills may load after the visible digit animation. Decode
      // only these tiny original fills up front and start both on one timeline.
      const paints=bars.flatMap(bar=>[...bar.querySelectorAll('img')]);
      paints.forEach(img=>img.loading='eager');
      const paintsReady=Promise.all(paints.map(img=>img.decode().catch(()=>{})));
      const originals=new Map(numbers.map(number=>[number,[...number.childNodes]]));let animations=[],generation=0;
      const reset=()=>{generation++;animations.forEach(animation=>animation.cancel());animations=[];bars.forEach(bar=>bar.style.removeProperty('clip-path'));originals.forEach((children,number)=>{number.replaceChildren(...children);number.style.removeProperty('visibility');});};
      localEntrance(target,{
        prepare:()=>{bars.forEach(bar=>bar.style.clipPath='inset(0 100% 0 0)');numbers.forEach(number=>number.style.visibility='hidden');section.dataset.chartReveal='waiting';},
        start:()=>{const current=++generation;paintsReady.then(()=>{
          if(current!==generation||!target.isConnected)return;
          if(paints.some(img=>!img.naturalWidth)){bars.forEach(bar=>bar.style.removeProperty('clip-path'));numbers.forEach(number=>number.style.removeProperty('visibility'));section.dataset.chartReveal='static';return;}
          const startTime=document.timeline.currentTime;
          bars.forEach((bar,i)=>{const delay=i*75;const animation=bar.animate([{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0 0 0 0)'}],{duration:1150,delay,fill:'both',easing:'cubic-bezier(.22,.8,.24,1)'});animation.startTime=startTime;animations.push(animation);const number=bar.nextElementSibling;if(number?.hasAttribute('data-live-counter'))rollingNumber(number,delay,animations,startTime);});section.dataset.chartReveal='played';
        });},
        reset,threshold:.3
      });
    });
  }
  function mobileNativeDiagram(node,title,content,height=915){
    const diagram=document.createElement('div');diagram.className='ds-mobile-diagram';
    const zoom=copy('button','放大原稿','ds-diagram-zoom');zoom.type='button';zoom.setAttribute('aria-pressed','false');zoom.setAttribute('aria-label','放大'+title+'原稿');
    const pan=document.createElement('div');pan.className='ds-mobile-diagram-pan';
    const art=document.createElement('div');art.className='ds-next-art';art.style.cssText=`position:relative;width:1920px;height:${height}px;overflow:hidden`;
    const offset=document.createElement('div');offset.style.cssText='position:absolute;left:0;top:-145px;width:1920px;height:1080px';offset.append(node);art.append(offset);
    pan.append(unit(art,1920,height));diagram.append(zoom,pan);
    zoom.addEventListener('click',()=>{const enlarged=diagram.classList.toggle('is-zoomed');zoom.textContent=enlarged?'恢复总览':'放大原稿';zoom.setAttribute('aria-pressed',String(enlarged));});content.push(diagram);
  }
  function mobileNext(section,index){
    const texts={
      22:['将双屏模式与横屏融合，不造新概念','形态相近，具备融合基础；沿用习惯，降低认知成本；横屏开播中，游戏直播占比为 87% 以上，优先覆盖目标用户。'],
      23:['横屏开播与竖屏编辑','横屏模式同时预览横屏和竖屏效果。添加摄像头后自动拼接竖屏画面，从预览入口进入独立编辑，调整摄像头与公屏的空间关系。'],
      24:['体验收益与改造成本的权衡','开播界面变化较大，主播需要重新熟悉操作；横屏和双屏流程都要调整，研发投入较高；不开摄像头、不用双屏的主播也会受到影响。'],
      25:['拓展方案与布局选项方案','拓展方案在画布下方增加入口，利用位置关系提示竖屏效果；布局选项方案在添加摄像头时展示两种布局，让主播理解并选择观看效果。'],
      26:['四方对齐与方案收敛','3 个月、4 个关键角色、8 轮对齐。游戏设计、游戏产品、主端设计和主端产品共同确定落地方案，兼顾用户体验、整体规范、业务收益与大盘稳定。'],
      27:['结合现实考量的最优解','添加摄像头时选择布局，在画布中编辑布局。通过明确的示意理解观看效果，再按素材需要调整画面。'],
      28:['制作可交互 Demo，前置开展主播访谈','运营组织访谈，主播通过链接体验交互原型，我观察使用情况并补充追问。'],
      29:['用主播反馈佐证方案，推动落地','通过主播实际使用，收集对布局选择、编辑流程和文案表述的反馈。'],
      30:['上线数据成果','双屏开播 UV +113.05%，看播 UV +23%，双屏直播间看播渗透 +7.7%，人均看播时长 +20%。后两项经 AB 反转验证。']
    };
    const [title,intro]=texts[index],frame=section.querySelector('.ds-native-root'),label=section.querySelector('.ds-section-label');
    const originalStage=section.querySelector('.live-framework-stage');if(frame&&originalStage)Array.from(originalStage.style).filter(name=>name.startsWith('--')).forEach(name=>frame.style.setProperty(name,originalStage.style.getPropertyValue(name)));
    const content=[label,copy('h2',title,'ds-mobile-title'),copy('p',intro,'ds-mobile-description')];
    if(index===23){
      const titles=['横屏开播','添加摄像头','竖屏编辑'];
      frame.querySelectorAll('[data-live-panel]').forEach((panel,i)=>{
        panel.inert=false;panel.removeAttribute('aria-hidden');panel.querySelectorAll('[role="button"]').forEach(button=>{button.removeAttribute('role');button.removeAttribute('tabindex');});
        content.push(copy('h3',titles[i],'ds-mobile-demo-title'));const page=panel.querySelector('.live-editor-native-page');
        mobileNativeDiagram(page,titles[i],content,850);
      });
    }else if(index===25){
      const cards=document.createElement('div');cards.className='ds-mobile-option-cards';
      [['1143:51039',1052],['1143:51198',649]].forEach(([id,width])=>{const card=resetPosition(frame.querySelector(`[data-node-id="${id}"]`));card.style.transform='none';cards.append(unit(card,width,747));});content.push(cards);
    }else if(index===29){
      const cards=document.createElement('div');cards.className='ds-mobile-feedback-cards';
      ['1189:49513','1189:49524','1189:49535','1189:49546'].forEach(id=>{const card=resetPosition(frame.querySelector(`[data-node-id="${id}"]`));card.style.transform='none';cards.append(unit(card,448,629));});content.push(cards);
    }else if(index===30){
      const grid=document.createElement('div');grid.className='ds-mobile-result-units';
      const captions=['1183:49665','1183:49666','1183:49667','1183:49668'].map(id=>frame.querySelector(`[data-node-id="${id}"]`));
      [['1143:51541','1143:51542','1143:51585'],['1143:51552','1143:51553','1143:51588'],['1143:51563','1143:51564','1143:51591'],['1143:51574','1143:51575','1143:51594']].forEach((ids,i)=>{
        const art=document.createElement('div');art.className='live-native-frame';art.style.cssText='position:relative;width:450px;height:560px';
        [...ids.map(id=>frame.querySelector(`[data-node-id="${id}"]`)),captions[i]].filter(Boolean).forEach(node=>{
          const matrix=new DOMMatrix(node.style.transform||'none');matrix.m41-=60+i*450;matrix.m42-=360;node.style.transform=matrix.toString();art.append(node);
        });grid.append(unit(art,450,560));
      });content.push(grid);
    }else mobileNativeDiagram(frame,title,content);
    section.replaceChildren(...content);section.classList.add('ds-mobile-native','live-technical-restored');
  }
  function installEditor(section){
    const figure=section.querySelector('[data-live-editor]');figure.tabIndex=0;figure.querySelectorAll('[role="button"]').forEach(button=>button.tabIndex=0);
    const controls=document.createElement('div');controls.className='live-editor-controls';controls.setAttribute('role','group');controls.setAttribute('aria-label','开播编辑演示步骤');
    for(const [index,title] of ['横屏开播','添加摄像头','竖屏编辑'].entries()){
      const button=copy('button',title,'');button.type='button';button.dataset.liveStep=index;controls.append(button);
    }
    const replay=copy('button','重播演示','');replay.type='button';replay.dataset.liveReplay='';controls.append(replay);
    section.append(controls);section.dataset.editorReady='true';
    let visible=false;const events=new AbortController();
    const listen=(element,type,callback)=>element.addEventListener(type,callback,{signal:events.signal});
    const stage = figure.querySelector('.live-framework-stage');
    const track = figure.querySelector('.live-editor-track');
    const panels = [...track.querySelectorAll('[data-live-panel]')];
    const camera = track.querySelector('[data-live-camera-demo]');
    const cameraStates = [...camera.querySelectorAll('[data-camera-state]')];
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    const preview = panels[1].querySelector('[data-live-preview]');
    const editEntrance = preview.querySelector('[data-node-id="788:34093"]');
    const cursor = document.createElement('img');
    const defaultCursorSource = new URL('/assets/live-framework/cursor-default.svg', location.href).href;
    cursor.src = defaultCursorSource;
    cursor.className = 'live-demo-cursor';
    cursor.alt = '';
    cursor.setAttribute('aria-hidden', 'true');
    stage.append(cursor);
    let run = null;
    let selected = 0;

    function setCameraState(index) {
      camera.setAttribute('data-camera-phase', String(index));
    }

    function stop() {
      if (run) {
        run.abort.abort();
        run.animations.forEach(animation => animation.cancel());
      }
      run = null;
      cursor.style.opacity = '0';
      setCameraState(-1);
      preview.removeAttribute('data-preview-hover');
    }

    function setPanel(index) {
      selected = index;section.dataset.editorActive=String(index);
      track.style.transform = `translateX(${-index * 1920}px)`;
      panels.forEach((panel, position) => {
        panel.setAttribute('aria-hidden', String(position !== index));
        panel.inert = position !== index;
      });
      controls.querySelectorAll('[data-live-direction]').forEach(button => {
        const destination = index + Number(button.getAttribute('data-live-direction'));
        button.disabled = destination < 0 || destination >= panels.length;
      });
      controls.querySelectorAll('[data-live-step]').forEach(button => {
        const step = Number(button.getAttribute('data-live-step'));
        button.setAttribute('aria-pressed', String(step === index));
      });
    }

    function beginRun() {
      stop();
      run = {abort: new AbortController(), animations: []};
      return run;
    }

    function pause(duration, current) {
      return new Promise(resolve => {
        if (current.abort.signal.aborted) return resolve(false);
        const finish = () => {
          clearTimeout(timer);
          current.abort.signal.removeEventListener('abort', cancel);
          resolve(!current.abort.signal.aborted);
        };
        const cancel = () => finish();
        const timer = setTimeout(finish, duration);
        current.abort.signal.addEventListener('abort', cancel, {once: true});
      });
    }

    async function animate(element, frames, duration, current) {
      if (current.abort.signal.aborted) return false;
      const animation = element.animate(frames, {
        duration,
        easing: 'cubic-bezier(.22,.8,.24,1)',
        fill: 'forwards',
      });
      current.animations.push(animation);
      try {
        await animation.finished;
        if (current.abort.signal.aborted) return false;
        Object.assign(element.style, frames[frames.length - 1]);
        animation.cancel();
        current.animations.splice(current.animations.indexOf(animation), 1);
        return true;
      } catch {
        return false;
      }
    }

    async function pointAt(element, current) {
      if (!element) return false;
      const bounds = element.getBoundingClientRect();
      const origin = stage.getBoundingClientRect();
      const scale = origin.width / 1920;
      return moveCursorTo({
        x: (bounds.left + bounds.width / 2 - origin.left) / scale,
        y: (bounds.top + bounds.height / 2 - origin.top) / scale,
      }, current);
    }

    async function clickFeedback(element, current) {
      return animate(element, [{filter: 'brightness(1)'}, {filter: 'brightness(1.8)', offset: .4}, {filter: 'brightness(1)'}], 220, current);
    }

    async function slideTo(index, current) {
      cursor.style.opacity = '0';
      const moved = await animate(track, [{transform: `translateX(${-selected * 1920}px)`}, {transform: `translateX(${-index * 1920}px)`}], 700, current);
      if (moved) setPanel(index);
      return moved;
    }

    const heightCursorSource = cameraStates[1].querySelector('[data-camera-cursor] img').src;
    const sizeCursorSource = cameraStates[2].querySelector('[data-camera-cursor] img').src;
    const guide = cameraStates[2].querySelector('[data-node-id="797:35116"]');
    const guideSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    guideSvg.setAttribute('viewBox', '0 0 291 276');
    guideSvg.setAttribute('aria-hidden', 'true');
    const guidePath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    guidePath.setAttribute('fill', 'none');
    guidePath.setAttribute('stroke', 'white');
    guidePath.setAttribute('stroke-opacity', '.5');
    guidePath.setAttribute('stroke-width', '1');
    guideSvg.append(guidePath);
    guide.querySelector('img').style.display = 'none';
    guide.append(guideSvg);
    guide.setAttribute('data-chat-guide', '');

    function portraitPoint(x, y) {
      const bounds = camera.getBoundingClientRect();
      const origin = stage.getBoundingClientRect();
      const scale = origin.width / 1920;
      return {
        x: (bounds.left - origin.left + x * bounds.width / 315) / scale,
        y: (bounds.top - origin.top + y * bounds.height / 560) / scale,
      };
    }

    function cursorTransform(point) {
      const scale = stage.getBoundingClientRect().width / 1920;
      const size = 40 / scale;
      const resizeCursor = cursor.src !== defaultCursorSource;
      const offsetX = size * (resizeCursor ? .5 : 10 / 32);
      const offsetY = size * (resizeCursor ? .5 : 8 / 32);
      return `translate(${point.x - offsetX}px,${point.y - offsetY}px)`;
    }

    async function moveCursorTo(point, current) {
      cursor.style.opacity = '1';
      const transform = cursorTransform(point);
      return animate(cursor, [{transform: cursor.style.transform || transform}, {transform}], 600, current);
    }

    function drawChatOutline(cameraLeft, cameraBottom) {
      const indent = Math.max(0, cameraLeft - 27);
      const notch = cameraBottom + 22 - 242;
      const radius = Math.min(8, indent / 2);
      const top = notch * (1 - Math.min(1, indent / 8));
      guidePath.setAttribute('d', [
        `M${radius} ${top}`,
        `H${Math.max(radius, indent - radius)}`,
        `Q${indent} ${top} ${indent} ${top + radius}`,
        `V${notch - radius}`,
        `Q${indent} ${notch} ${indent + radius} ${notch}`,
        'H283',
        `Q291 ${notch} 291 ${notch + 8}`,
        'V268 Q291 276 283 276 H8 Q0 276 0 268',
        `V${top + radius} Q0 ${top} ${radius} ${top} Z`,
      ].join(' '));
    }

    function resizeCamera(current) {
      const sizeState = cameraStates[2];
      const image = sizeState.querySelector('[data-node-id="797:35100"]');
      const border = sizeState.querySelector('[data-node-id="797:35101"]');
      Object.assign(image.style, {inset: 'auto', left: '0px', top: '224px', width: '315px', height: '216px'});
      Object.assign(border.style, {left: '0px', width: '315px', height: '216px'});
      drawChatOutline(0, 440);
      return new Promise(resolve => {
        let start = null;
        let frame = 0;
        const finish = completed => {
          cancelAnimationFrame(frame);
          current.abort.signal.removeEventListener('abort', cancel);
          resolve(completed);
        };
        const cancel = () => finish(false);
        current.abort.signal.addEventListener('abort', cancel, {once: true});
        function updateResize(time) {
          if (current.abort.signal.aborted) return finish(false);
          if (start === null) start = time;
          const elapsed = Math.min(1, (time - start) / 1500);
          const progress = 1 - Math.pow(1 - elapsed, 3);
          const left = 157 * progress;
          const height = 216 - 96 * progress;
          Object.assign(image.style, {inset: 'auto', left: `${left}px`, top: '224px', width: `${315 - left}px`, height: `${height}px`});
          Object.assign(border.style, {left: `${left}px`, width: `${315 - left}px`, height: `${height}px`});
          drawChatOutline(left, 224 + height);
          cursor.style.transform = cursorTransform(portraitPoint(left, 224 + height));
          if (elapsed === 1) finish(true);
          else frame = requestAnimationFrame(updateResize);
        }
        frame = requestAnimationFrame(updateResize);
      });
    }

    async function cameraLoop(current) {
      while (!current.abort.signal.aborted) {
        setCameraState(-1);
        cursor.src = defaultCursorSource;
        if (!await pointAt(camera.querySelector('[data-node-id="790:34142"]'), current)) return;
        setCameraState(0);
        if (!await pause(650, current)) return;
        cursor.src = heightCursorSource;
        if (!await moveCursorTo(portraitPoint(157.5, 388), current)) return;
        setCameraState(1);
        const heightState = cameraStates[1];
        const heightImage = heightState.querySelector('[data-node-id="797:35034"]');
        const heightBorder = heightState.querySelector('[data-node-id="797:35035"]');
        const heightHandle = heightState.querySelector('[data-node-id="797:35036"]');
        const grown = await Promise.all([
          animate(heightImage, [{bottom: '30.76%'}, {bottom: '21.43%'}], 1200, current),
          animate(heightBorder, [{height: '164px'}, {height: '216px'}], 1200, current),
          animate(heightHandle, [{top: '385px'}, {top: '437px'}], 1200, current),
          animate(cursor, [{transform: cursorTransform(portraitPoint(157.5, 388))}, {transform: cursorTransform(portraitPoint(157.5, 440))}], 1200, current),
        ]);
        if (!grown.every(Boolean)) return;
        if (!await pause(750, current)) return;
        cursor.src = sizeCursorSource;
        if (!await moveCursorTo(portraitPoint(0, 440), current)) return;
        setCameraState(2);
        if (!await resizeCamera(current)) return;
        if (!await pause(650, current)) return;
        setCameraState(3);
        cursor.style.opacity = '0';
        if (!await pause(2000, current)) return;
        setCameraState(-1);
        if (!await pause(1100, current)) return;
      }
    }

    async function play() {
      if(editorScene){editorScene.go(0);return;}
      stop();
      setPanel(0);
    }

    function update() {
      if (!motionAllowed()) stop();
    }

    function motionAllowed() {
      return visible&&!reducedMotion.matches&&document.visibilityState==='visible';
    }

    async function navigate(index, continueSequence = true) {
      if (index < 0 || index >= panels.length) return;
      if(editorScene){editorScene.go(index);return;}
      const current = beginRun();
      if (motionAllowed()) {
        if (!await slideTo(index, current)) return;
      } else setPanel(index);
      if (motionAllowed() && index === 2) cameraLoop(current);
    }

    controls.querySelectorAll('[data-live-step]').forEach(button => listen(button,'click', () => {
      navigate(Number(button.getAttribute('data-live-step')));
    }));
    controls.querySelectorAll('[data-live-direction]').forEach(button => listen(button,'click', () => {
      navigate(selected + Number(button.getAttribute('data-live-direction')), false);
    }));
    listen(controls.querySelector('[data-live-replay]'),'click', () => {
      if (motionAllowed()) play();
      else {stop();setPanel(0);}
    });
    const cameraEntrance = panels[0].querySelector('[data-node-id="779:26447"]');
    if(cameraEntrance)listen(cameraEntrance,'click', event => {
      event.preventDefault();
      event.stopPropagation();
      navigate(1, false);
    });
    listen(editEntrance,'click', async () => {
      if(editorScene){editorScene.go(2);return;}
      const current = beginRun();
      if (!motionAllowed()) {setPanel(2);return;}
      preview.setAttribute('data-preview-hover', '');
      if (!await clickFeedback(editEntrance, current)) return;
      if (await slideTo(2, current)) cameraLoop(current);
    });
    figure.querySelectorAll('[role="button"]').forEach(button => listen(button,'keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') {event.preventDefault();button.click();}
    }));
    listen(figure,'keydown', event => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        navigate(selected + (event.key === 'ArrowLeft' ? -1 : 1), false);
      }
    });

    const visibility=new IntersectionObserver(entries=>{
      visible=entries[0].isIntersecting&&entries[0].intersectionRatio>=.25;
      if(editorScene)editorScene.update();else if(!visible)stop();else if(selected===2&&!reducedMotion.matches){const current=beginRun();cameraLoop(current);}
    },{threshold:[0,.25],rootMargin:'-132px 0px -8% 0px'});
    visibility.observe(figure.querySelector('.live-framework-canvas'));revealObservers.add(visibility);
    listen(document,'visibilitychange',()=>{if(document.visibilityState!=='visible')stop();else if(editorScene)editorScene.update();else if(visible&&selected===2&&!reducedMotion.matches){const current=beginRun();cameraLoop(current);}});
    const canvas=figure.querySelector('.live-framework-canvas');let gesture=null;
    listen(canvas,'pointerdown',event=>{if(event.button===0)gesture={x:event.clientX,y:event.clientY};});
    listen(canvas,'pointerup',event=>{if(!gesture)return;const dx=event.clientX-gesture.x,dy=event.clientY-gesture.y;gesture=null;if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)*1.5)navigate(selected+(dx<0?1:-1));});
    figure.querySelectorAll('img').forEach(image=>image.draggable=false);
    setPanel(0);
    if(!reducedMotion.matches){
      editorDeck=document.createElement('section');editorDeck.className='ds-container ds-editor-scroll';
      editorDeck.setAttribute('aria-label','横屏开播到竖屏编辑，向下滚动观看操作演示');
      const fixed=document.createElement('div');fixed.className='ds-editor-fixed';
      section.before(editorDeck);fixed.append(section);editorDeck.append(fixed);section.dataset.editorScroll='true';
      const pulse=document.createElement('span');pulse.className='ds-demo-click';pulse.setAttribute('aria-hidden','true');stage.append(pulse);
      const clamp=value=>Math.max(0,Math.min(1,value));
      const ease=value=>value*value*(3-2*value);
      const point=element=>{const r=element.getBoundingClientRect(),base=stage.getBoundingClientRect(),scale=base.width/1920;return {x:(r.left+r.width/2-base.left)/scale,y:(r.top+r.height/2-base.top)/scale};};
      let playback=null,lastY=scrollY;
      function renderPhase(p,playing,forward){
        if(!editorDeck)return;
        const position=p<.4?ease(clamp((p-.28)/.12)):1+ease(clamp((p-.68)/.13));
        const active=Math.round(position);setPanel(active);track.style.transform=`translateX(${-position*1920}px)`;
        section.dataset.editorProgress=p.toFixed(3);section.dataset.editorPlayback=playback?.busy?'playing':'settled';
        cameraEntrance.classList.toggle('ds-demo-hover',playing&&forward&&p>=.13&&p<=.28);
        editEntrance.classList.toggle('ds-demo-hover',playing&&forward&&p>=.49&&p<=.68);
        cameraEntrance.classList.toggle('ds-demo-pressed',playing&&forward&&p>=.23&&p<=.27);
        editEntrance.classList.toggle('ds-demo-pressed',playing&&forward&&p>=.62&&p<=.67);
        if(playing&&forward&&p>=.42&&p<=.68)preview.setAttribute('data-preview-hover','');else preview.removeAttribute('data-preview-hover');
        const cameraAllowed=p>=.83&&motionAllowed()&&!playback?.busy;
        if(run&&!cameraAllowed)stop();
        if(cameraAllowed){section.dataset.editorGesture='camera';pulse.style.opacity='0';if(!run){const current=beginRun();cameraLoop(current);}return;}
        if(cursor.src!==defaultCursorSource)cursor.src=defaultCursorSource;cursor.style.opacity='0';pulse.style.opacity='0';
        let target=null,movement=0,tap=0;
        if(playing&&forward&&p>.03&&p<=.28){target=cameraEntrance;movement=ease(clamp((p-.04)/.13));tap=p>=.22?clamp((p-.22)/.06):0;}
        else if(playing&&forward&&p>=.42&&p<=.68){target=editEntrance;movement=ease(clamp((p-.42)/.12));tap=p>=.60?clamp((p-.60)/.08):0;}
        if(target){
          const destination=point(target),current={x:destination.x+(1-movement)*150,y:destination.y+(1-movement)*105};
          cursor.style.opacity='1';cursor.style.transform=cursorTransform(current);
          pulse.style.left=destination.x+'px';pulse.style.top=destination.y+'px';pulse.style.opacity=String(Math.sin(tap*Math.PI));
          pulse.style.transform=`translate(-50%,-50%) scale(${.65+tap*.8})`;
          section.dataset.editorGesture=tap>0&&tap<1?'click':movement>.8?'hover':'move';
        }else section.dataset.editorGesture=p>=.28&&p<.81?'switch':'idle';
      }
      const stable=[.04,.46,.90];
      playback=slidePlayback({stable,render:renderPhase,
        duration:(from,to)=>Math.abs(to-from)*(to>from?1550:720),
        frames:(from,to)=>{
          if(to<from)return from-to===2?[[0,.81],[.45,.68],[.55,.4],[1,.28]]:from===2?[[0,.81],[1,.68]]:[[0,.4],[1,.28]];
          const paths=[[[0,.04],[.18,.13],[.36,.22],[.50,.28],[.92,.40],[1,.46]],[[0,.46],[.14,.50],[.33,.60],[.50,.68],[.93,.81],[1,.90]]];
          const count=to-from;return paths.slice(from,to).flatMap((path,i)=>path.map(([t,p])=>[(i+t)/count,p])).filter((point,i,all)=>!i||point[0]!==all[i-1][0]);
        },settle:index=>snapSlide(editorDeck,fixed,stable[index])});
      function draw(){
        if(!editorDeck)return;
        const p=(parseFloat(getComputedStyle(fixed).top)-editorDeck.getBoundingClientRect().top)/(editorDeck.offsetHeight-fixed.offsetHeight);
        const direction=scrollY-lastY;lastY=scrollY;
        section.dataset.editorPlayback=playback.busy?'playing':'settled';
        if(playback.busy)return;
        const r=fixed.getBoundingClientRect();
        if(r.bottom<=0||r.top>=innerHeight||p<0||p>1.05){playback.show(p<.3?0:p<.7?1:2);return;}
        if(direction>0&&playback.index<2&&p>=[.18,.58][playback.index])playback.to(playback.index+1);
        else if(direction<0&&playback.index>0&&p<=[0,.32,.78][playback.index])playback.to(playback.index-1);
        else renderPhase(stable[playback.index],false,true);
      }
      function align(){
        editorFrame=0;if(!editorDeck)return;
        const available=Math.max(300,innerHeight-parseFloat(getComputedStyle(fixed).top)-24);
        fixed.style.width=Math.min(editorDeck.clientWidth,(available-104)*1920/850)+'px';
        editorDeck.style.height=(section.getBoundingClientRect().height+Math.max(1500,innerHeight*2))+'px';draw();
      }
      function go(index){playback.to(index);}

      editorScene={update:draw,align,go,get busy(){return playback.busy;}};observer.observe(fixed);align();
    }
    motionDisposers.add(()=>{stop();events.abort();visibility.disconnect();cameraEntrance?.classList.remove('ds-demo-hover','ds-demo-pressed');editEntrance.classList.remove('ds-demo-hover','ds-demo-pressed');section.removeAttribute('data-editor-ready');});
  }
  function restoreResizeMotion(){
  root.querySelectorAll('.live-resize-demo').forEach(demo => {
    const portrait = demo.querySelector('.live-resize-portrait');
    const landscape = demo.querySelector('.live-resize-landscape');
    const divider = demo.querySelector('.live-resize-divider');
    const cursor = demo.querySelector('.live-resize-cursor');
    let animations = [], visible = false, dragging = false, manualWidth = 302, ready=false;
    const events=new AbortController();const listen=(element,type,callback)=>element.addEventListener(type,callback,{signal:events.signal});divider.tabIndex=0;
    const images=[...demo.querySelectorAll('img')];images.forEach(img=>img.loading='eager');
    const checkImages=()=>{if(ready||!images.every(img=>img.naturalWidth>0))return;ready=true;if(demo.isConnected)start();};images.forEach(img=>listen(img,'load',checkImages));
    Promise.all(images.map(img=>img.decode().catch(()=>{}))).then(checkImages);
    const offsets = [0,.15,.38,.5,.73,.85,1];
    const portraitStates = [
      {left:'20.833%',width:'20.972%',height:'66.38%'},
      {left:'21.25%',width:'11.667%',height:'36.91%'},
      {left:'29.167%',width:'20.972%',height:'66.38%'}
    ];
    const landscapeStates = [
      {left:'42.5%',width:'36.667%',height:'36.54%'},
      {left:'33.611%',width:'45.556%',height:'45.556%'},
      {left:'50.833%',width:'20.694%',height:'20.74%'}
    ];
    const sequence = [0,0,1,1,2,2,0];
    function stop(){animations.forEach(a=>a.cancel());animations=[];demo.dataset.motion='stopped';}
    function start(){
      stop();
      if(!visible || !ready || reduced.matches || compact.matches || document.visibilityState!=='visible' || demo.classList.contains('is-manual')) return;
      demo.dataset.motion='playing';
      const options={duration:8000,iterations:Infinity,easing:'ease-in-out'};
      for(const [element,states] of [[portrait,portraitStates],[landscape,landscapeStates]]){
        animations.push(element.animate(sequence.map((s,i)=>({...states[s],offset:offsets[i]})),options));
      }
      const bars=[{left:'42.153%',height:'66.4%'},{left:'33.264%',height:'45.7%'},{left:'50.486%',height:'66.4%'}];
      animations.push(divider.animate(sequence.map((s,i)=>({...bars[s],offset:offsets[i]})),options));
      animations.push(cursor.animate(sequence.map((s,i)=>({left:bars[s].left,top:s===1?'52%':'66%',offset:offsets[i]})),options));
    }
    function resize(width){
      manualWidth=Math.min(400,Math.max(168,width));
      const ratio=manualWidth/1440*100, right=(840-manualWidth-10)/1440*100;
      Object.assign(portrait.style,{left:'20.833%',width:ratio+'%',height:(manualWidth*16/9/810*100)+'%'});
      Object.assign(landscape.style,{left:((300+manualWidth+10)/1440*100)+'%',width:right+'%',height:((840-manualWidth-10)*9/16/810*100)+'%'});
      Object.assign(divider.style,{left:((300+manualWidth+5)/1440*100)+'%',height:(manualWidth*16/9/810*100)+'%'});
      divider.setAttribute('aria-valuenow',String(Math.round(manualWidth)));
    }
    function useManual(){stop();demo.classList.add('is-manual');}
    listen(divider,'pointerdown',event=>{event.preventDefault();useManual();dragging=true;divider.setPointerCapture(event.pointerId);});
    listen(divider,'pointermove',event=>{if(!dragging)return;const rect=demo.getBoundingClientRect();resize((event.clientX-rect.left)/rect.width*1440-305);});
    listen(divider,'pointerup',()=>{dragging=false;});
    listen(divider,'pointercancel',()=>{dragging=false;});
    listen(divider,'keydown',event=>{if(!['ArrowLeft','ArrowRight'].includes(event.key))return;event.preventDefault();useManual();resize(manualWidth+(event.key==='ArrowRight'?20:-20));});
    const io=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting&&entries[0].intersectionRatio>=.2;if(!visible){stop();demo.classList.remove('is-manual');}else start();},{threshold:[0,.2],rootMargin:'-126px 0px -8% 0px'});io.observe(demo);revealObservers.add(io);
    listen(document,'visibilitychange',()=>{if(document.visibilityState==='visible')start();else stop();});
    motionDisposers.add(()=>{stop();events.abort();io.disconnect();});
  });
  }
  function validationPreviews(){
    const section=root.querySelector('#ds-validation');
    ['1143:51487','1143:51489'].forEach(id=>{
      const photo=section.querySelector(`[data-node-id="${id}"]`),img=photo?.querySelector('img');if(!img)return;
      const link=document.createElement('a');link.href=img.src;link.dataset.imagePreview='';link.dataset.imageTitle='主播访谈与交互原型';link.setAttribute('aria-label','放大主播访谈与交互原型原图');link.style.cssText='display:block;position:absolute;inset:0;cursor:zoom-in';
      link.append(img);photo.append(link);
    });
  }
  function mobile(section, index) {
    const frame = section.querySelector('.live-native-frame,.live-history-native-page');
    if (index===1) {
      const title=frame.querySelector('.live-history-native-title').textContent;
      const description=frame.querySelector('.live-history-native-description').textContent;
      const features=[...frame.querySelectorAll('.live-history-native-feature')];
      const media=[...frame.querySelectorAll('.live-history-native-media')];
      const order=[2,1,0,3,4];
      const grid=document.createElement('div');grid.className='ds-mobile-history-grid';
      order.forEach(i=>{
        const item=document.createElement('article');item.className='ds-mobile-history-item';
        const heading=document.createElement('header');heading.innerHTML=features[i].innerHTML;
        const node=resetPosition(media[i]);
        const width=parseFloat(node.style.width),height=i===2?554:parseFloat(node.style.height)||575;
        item.append(heading,unit(node,width,height));grid.append(item);
      });
      frame.replaceChildren(copy('h2',title,'ds-mobile-title'),copy('p',description,'ds-mobile-description'),grid);
    } else if(index===4) {
      const cards=[...frame.querySelectorAll('.live-native-type-card')];
      const grid=document.createElement('div');grid.className='ds-mobile-types';
      cards.forEach(card=>grid.append(unit(resetPosition(card),489.5,682.63)));
      frame.replaceChildren(copy('h2','与传统直播不同，游戏直播有双内容','ds-mobile-title'),grid);
    } else if(index===2) {
      const art=handScene(frame);
      frame.replaceChildren(copy('h2','同一套框架，能装下不同的内容吗？','ds-mobile-title'),copy('p','游戏直播仍复用传统娱播框架，但现有框架能否完全满足游戏用户看播诉求？','ds-mobile-description'),unit(art,1121,1111.589));
    } else if(index===3) {
      const collage=frame.querySelector('.live-native-collage');
      const phone=frame.querySelector('.live-native-phone').parentElement;
      const wrapper=document.createElement('div');wrapper.style.width='62%';wrapper.style.margin='24px auto 0';
      wrapper.append(unit(resetPosition(phone),356.16,772.64));
      frame.replaceChildren(copy('h2','97% 以上游戏直播为横屏直播，但抖音是竖屏生态','ds-mobile-title'),unit(resetPosition(collage),932.16,457.92),wrapper);
    } else if(index===5) {
      const groups=[...frame.querySelectorAll('.live-layout-landscape-group')];
      const portraits=[...frame.querySelectorAll(':scope > .live-layout-screen-cut')];
      const rows=document.createElement('div');rows.className='ds-mobile-layout-rows';
      groups.forEach((group,i)=>{
        const scene=document.createElement('div');scene.style.position='relative';scene.style.width='697px';scene.style.height='500px';
        const portrait=portraits[i];portrait.style.left='0';portrait.style.top='0';
        group.style.left='297px';group.style.top='24px';
        scene.append(portrait,group);rows.append(unit(scene,697,500));
      });
      frame.replaceChildren(copy('h2','纯游戏','ds-mobile-title'),copy('p','以游戏对局为主，主播同步讲解或教学。横屏布局在竖屏里显得太小，竖屏布局横过来看，两侧又有黑边。','ds-mobile-description'),rows);
    }
    section.classList.add('ds-mobile-native');
  }
  function layout() {
    if(techPlayback?.busy||editorScene?.busy||storySnap?.busy||layoutSnap?.busy)scrollTo({top:scrollY,behavior:'instant'});
    cancelAnimationFrame(editorFrame);editorFrame=0;
    observer.disconnect();units.clear();ringDisposers.forEach(dispose=>dispose());ringDisposers.clear();rings.clear();
    storySnap=null;layoutSnap=null;
    if(story){const next=root.querySelector('#live-framework-content');next.before(root.querySelector('#ds-brief'),root.querySelector('#ds-landscape'));story.remove();story=null;}
    if(layoutDeck){root.querySelector('#ds-scenarios').before(...['#live-framework-layout','#ds-layout-small','#ds-layout-large'].map(id=>root.querySelector(id)));layoutDeck.remove();layoutDeck=null;}
    revealObservers.forEach(io=>io.disconnect());revealObservers.clear();motionDisposers.forEach(dispose=>dispose());motionDisposers.clear();
    if(techDeck){root.querySelector('#ds-interviews').before(...['#ds-mechanism-merged','#ds-mechanism-split'].map(id=>root.querySelector(id)));techDeck.remove();techDeck=null;techPlayback=null;}
    if(editorDeck){root.querySelector('#ds-assessment').before(root.querySelector('#ds-editor'));editorDeck.remove();editorDeck=null;editorScene=null;}
    originals.forEach((html,section)=>{section.innerHTML=html;section.classList.remove('ds-mobile-native','ds-has-ring','ds-story-beat','ds-layout-beat','ds-focus-section','live-technical-restored');section.inert=false;section.removeAttribute('aria-hidden');delete section.dataset.feedbackWipe;delete section.dataset.chartReveal;delete section.dataset.editorReady;delete section.dataset.editorActive;delete section.dataset.editorScroll;delete section.dataset.editorProgress;delete section.dataset.editorGesture;delete section.dataset.editorPlayback;});
    historyCarousel([...originals.keys()][0]);
    if(compact.matches) [...originals.keys()].forEach((section,i)=>{if(i&&i<5)mobile(section,i+1);else if(i>=5)mobileExtended(section,i+1);});
    else {scrollStory();layoutScroll();exploration(root.querySelector('#ds-exploration'));if(!reduced.matches)technicalScroll();}
    revealIssues();
    revealMechanisms();revealFeedback();revealResearch();validationPreviews();restoreResizeMotion();if(!compact.matches)installEditor(root.querySelector('#ds-editor'));
    root.querySelectorAll('.live-framework-canvas,.ds-overview-canvas').forEach(canvas=>observer.observe(canvas));
    units.forEach(node=>observer.observe(node));
    reduceMedia();
    scheduleHeadings();
    requestAnimationFrame(()=>{if(techDeck)alignTech();if(editorScene)editorScene.align();update();});
  }
  compact.addEventListener('change',layout);layout();
  const links=[...root.querySelectorAll('.ds-chapter-nav a')];
  const chapters=links.map(a=>document.querySelector(a.hash));
  root.querySelector('.ds-chapter-nav').addEventListener('click',event=>{
    const link=event.target.closest('a');if(!techDeck||!link||!['#ds-mechanism-merged','#ds-mechanism-split'].includes(link.hash))return;
    event.preventDefault();history.pushState(null,'',link.hash);
    const fixed=techDeck.querySelector('.ds-tech-fixed'),viewport=techDeck.querySelector('.ds-tech-viewport');
    const end=link.hash==='#ds-mechanism-split';
    scrollTo({top:techDeck.getBoundingClientRect().top+scrollY-parseFloat(getComputedStyle(fixed).top)+(end?.86:.1)*(techDeck.offsetHeight-viewport.offsetHeight),behavior:'smooth'});
  });
  let scheduled=false;
  function update() {
    scheduled=false;let active=chapters[0];
    chapters.forEach(section=>{if(section.getBoundingClientRect().top<innerHeight*.35) active=section;});
    links.forEach(a=>a.hash==='#'+active.id?a.setAttribute('aria-current','location'):a.removeAttribute('aria-current'));
    if(storySnap)storySnap.update();else if(story){const game=reduced.matches||root.querySelector('#ds-landscape .ds-section-label').getBoundingClientRect().top<innerHeight*.60;story.classList.toggle('is-game',game);}
    if(layoutSnap)layoutSnap.update();else if(layoutDeck){let active=0;[...layoutDeck.querySelectorAll('.ds-layout-beat')].forEach((beat,i)=>{if(beat.querySelector('.ds-section-label').getBoundingClientRect().top<innerHeight*.52)active=i;});layoutDeck.dataset.active=active;layoutDeck.querySelectorAll('.ds-layout-scene').forEach((scene,i)=>{scene.classList.toggle('is-active',i===active);scene.inert=i!==active;scene.setAttribute('aria-hidden',String(i!==active));});}
    updateTech();if(editorScene)editorScene.update();
  }
  addEventListener('scroll',()=>{if(!scheduled){scheduled=true;requestAnimationFrame(update);}},{passive:true});update();
  addEventListener('resize',()=>{scheduleHeadings();if(techDeck&&!techFrame)techFrame=requestAnimationFrame(alignTech);if(editorScene&&!editorFrame)editorFrame=requestAnimationFrame(editorScene.align);if(!scheduled){scheduled=true;requestAnimationFrame(update);}},{passive:true});
})();
