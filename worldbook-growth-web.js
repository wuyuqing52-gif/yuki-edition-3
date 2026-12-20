(() => {
  const root=document.querySelector('.wbg-web');if(!root)return;
  const compact=matchMedia('(max-width:760px)'),reduced=matchMedia('(prefers-reduced-motion:reduce)');
  const figures=[...root.querySelectorAll('.wb-figure')],native=new Map(figures.map(f=>[f,f.querySelector(':scope > .wb-canvas')]));
  const region=(x,y,w,h,kind='native',min=0)=>({x,y,w,h,kind,min});
  const regions={
    0:[region(80,290,670,510),region(1030,140,900,650),region(830,485,1010,640)],
    1:[region(90,310,1740,730,'native',900)],
    2:[region(90,350,850,610,'native',480),region(975,350,860,610,'native',480)],
    3:[region(90,280,1740,740,'native',900)],
    4:[region(90,300,1740,740,'native',1100)],
    5:[region(90,310,540,600,'copy'),region(640,300,1190,745,'native',700)],
    6:[region(90,350,860,390,'native',480),region(975,350,860,390,'native',480),region(90,800,1400,180,'copy')],
    7:[region(90,215,1740,830,'native',1200)],
    8:[region(90,350,570,625),region(675,350,570,625),region(1258,350,575,625)],
    9:[region(90,300,475,660,'copy'),region(570,220,1270,840,'native',700)],
    10:[region(90,335,835,650,'native',480),region(1000,335,840,650,'native',480)],
    11:[region(90,310,640,430),region(700,450,160,170,'copy'),region(860,310,930,730,'native',650),region(90,750,550,260,'copy')],
    12:[region(90,325,850,675,'native',500),region(970,325,865,675,'native',500)],
    13:[region(90,300,575,700,'native',480),region(675,300,575,700,'native',480),region(1260,300,575,700,'native',480)],
    14:[region(90,330,980,710,'native',700),region(1080,350,755,685,'native',480)],
    15:[region(90,235,1120,800,'native',700),region(1220,310,600,620,'native',480)],
    16:[region(90,215,1130,810,'native',700),region(980,260,865,730,'native',600)],
    17:[region(90,315,740,600,'copy'),region(940,260,880,695,'native',480)],
    18:[region(110,215,715,820,'native',500),region(910,280,850,610,'copy')],
    19:[region(90,245,1050,785,'native',700),region(1230,335,555,600,'copy')],
    21:[region(90,295,1045,755,'native',700),region(1140,305,390,555),region(1540,340,300,435,'copy'),region(1150,890,510,140,'copy')],
    22:[region(90,320,1240,610,'native',1000),region(1350,330,425,615,'copy')],
    23:[region(90,280,1740,740,'native',900)],
    24:[region(90,320,830,690,'native',480),region(950,350,880,650,'copy')],
    25:[region(90,335,560,275,'copy'),region(715,335,1120,285,'native',700),region(90,660,560,275,'copy'),region(715,650,1120,285,'native',700)],
    26:[region(90,230,1280,815,'native',900),region(1380,345,430,210,'copy'),region(1380,690,430,225,'copy')],
    27:[region(90,310,1740,550,'native',1100),region(90,875,1510,110,'copy')],
    28:[region(90,385,560,375,'copy'),region(675,385,560,375,'copy'),region(1260,385,560,375,'copy'),region(90,805,1740,215,'copy')]
  };
  const unitResize=new ResizeObserver(entries=>entries.forEach(({target,contentRect})=>{
    const scale=contentRect.width/Number(target.dataset.width);target.style.height=Number(target.dataset.height)*scale+'px';target.firstElementChild.style.transform=`scale(${scale})`;
  }));
  function textUnit(nodes){
    const box=document.createElement('div');box.className='wbg-copy-unit';
    for(const node of nodes){
      const paragraphs=node.matches('p')?[node]:[...node.querySelectorAll('p')];
      let last=null;
      for(const p of paragraphs.length?paragraphs:[node]){
        const text=p.textContent.replace(/\s+/g,' ').trim();if(!text)continue;
        const style=getComputedStyle(p),heading=parseFloat(style.fontSize)>=30&&Number(style.fontWeight)>=600;
        if(!heading&&last?.tagName==='P'&&last.style.color===style.color){last.textContent+=text;continue;}
        const element=document.createElement(heading?'h3':'p');element.textContent=text;
        element.style.fontFamily=style.fontFamily;element.style.color=style.color;box.append(element);last=element;
      }
    }
    return box;
  }
  function mobile(figure){
    const canvas=native.get(figure),source=canvas.firstElementChild,cr=canvas.getBoundingClientRect(),scale=cr.width/1920;
    const items=[...source.children].map(node=>{const r=node.getBoundingClientRect();return {node,x:(r.left-cr.left+r.width/2)/scale,y:(r.top-cr.top+r.height/2)/scale};});
    const assigned=new Set(),group=document.createElement('div');group.className='wbg-mobile-units';
    const index=Number(figure.closest('.wbg-unit').dataset.wbgIndex);
    for(const r of regions[index]){
      const selected=items.filter(v=>!assigned.has(v.node)&&v.x>=r.x&&v.x<=r.x+r.w&&v.y>=r.y&&v.y<=r.y+r.h).map(v=>v.node);
      if(!selected.length)continue;selected.forEach(n=>assigned.add(n));
      if(r.kind==='copy'){group.append(textUnit(selected));continue;}
      const pan=document.createElement('div');pan.className='wbg-unit-pan';
      if(r.min)pan.style.setProperty('--wbg-min-width',r.min+'px');
      const wrapper=document.createElement('div');wrapper.className='wbg-native-unit';wrapper.dataset.width=r.w;wrapper.dataset.height=r.h;
      const plane=document.createElement('div');plane.className='wbg-unit-plane';plane.style.width=r.w+'px';plane.style.height=r.h+'px';plane.style.overflow='hidden';
      const art=document.createElement('div');art.className='wb-canvas wbg-region-source';art.style.transform=`translate(${-r.x}px,${-r.y}px)`;
      const body=source.cloneNode(false);selected.forEach(n=>body.append(n.cloneNode(true)));art.append(body);plane.append(art);wrapper.append(plane);pan.append(wrapper);
      const button=document.createElement('button');button.className='wbg-zoom-button';button.type='button';button.textContent='放大内容';button.setAttribute('aria-pressed','false');
      button.addEventListener('click',()=>{const on=button.getAttribute('aria-pressed')!=='true';button.setAttribute('aria-pressed',String(on));button.textContent=on?'恢复预览':'放大内容';pan.style.setProperty('--wbg-min-width',(on?Math.max(r.w,r.min):r.min)+'px');});
      const module=document.createElement('div');module.className='wbg-media-unit';
      if(!(index===0&&r.x===80))module.append(button);module.append(pan);group.append(module);unitResize.observe(wrapper);
      if(index===19)requestAnimationFrame(()=>requestAnimationFrame(()=>{
        const focus=wrapper.querySelector('[data-node-id="1399:131387"]');if(!focus)return;
        const r=focus.getBoundingClientRect(),p=pan.getBoundingClientRect();
        pan.scrollLeft=r.left-p.left+pan.scrollLeft+r.width/2-pan.clientWidth/2;
      }));
    }
    const remaining=items.filter(v=>!assigned.has(v.node)&&v.node.textContent.trim()).map(v=>v.node);
    if(remaining.length)group.append(textUnit(remaining));
    figure.classList.add('wbg-mobile-figure');figure.insertBefore(group,figure.querySelector('.wb-figure-tools'));figure.dataset.wbgModules=group.children.length;
  }
  let sequence=null,current=0,lockedUntil=0,release=0;
  const sequenceUnits=[14,15,16].map(i=>root.querySelector(`[data-wbg-index="${i}"]`));
  function select(index){
    if(index===current&&sequence.dataset.ready)return;
    current=index;sequence.dataset.ready='';sequence.dataset.active=String(index);
    sequenceUnits.forEach((unit,i)=>{unit.classList.toggle('is-current',i===index);unit.inert=i!==index;unit.setAttribute('aria-hidden',String(i!==index));});
    sequence.querySelectorAll('button[data-wbg-step]').forEach((button,i)=>button.setAttribute('aria-pressed',String(i===index)));
    lockedUntil=performance.now()+680;clearTimeout(release);release=setTimeout(update,700);
  }
  function alignSequence(){
    if(!sequence)return;
    const fixed=sequence.firstElementChild,bar=document.querySelector('.site-header').getBoundingClientRect().height+root.querySelector('.wbg-chapter-nav').getBoundingClientRect().height;
    fixed.style.top=bar+20+'px';
    const heading=Math.max(...sequenceUnits.map(u=>u.querySelector('.wbg-unit-heading').getBoundingClientRect().height+34));
    const available=Math.max(260,innerHeight-bar-78-heading),height=Math.max(...sequenceUnits.map(u=>Number(u.querySelector('figure').style.getPropertyValue('--wbg-ratio').split('/')[1])));
    const width=Math.min(sequence.clientWidth,available*1920/height);
    sequenceUnits.forEach(u=>u.querySelector('figure').style.width=width+'px');
    const panelHeight=Math.max(...sequenceUnits.map(u=>u.querySelector('.wbg-unit-heading').getBoundingClientRect().height+34+u.querySelector('figure').getBoundingClientRect().height));
    fixed.querySelector('.wbg-sequence-panels').style.height=panelHeight+'px';
    sequence.style.height=(panelHeight+58+Math.max(1400,innerHeight*1.8))+'px';
  }
  function installSequence(){
    sequence=document.createElement('div');sequence.className='wbg-scroll-sequence';sequence.setAttribute('aria-label','备案页签、资料填写与签约，滚动切换原稿状态');
    const fixed=document.createElement('div');fixed.className='wbg-sequence-fixed';const panels=document.createElement('div');panels.className='wbg-sequence-panels';
    const controls=document.createElement('div');controls.className='wbg-sequence-controls';
    sequenceUnits[0].before(sequence);panels.append(...sequenceUnits);
    ['备案页签','填写资料','确认签约'].forEach((label,i)=>{const button=document.createElement('button');button.type='button';button.textContent=label;button.dataset.wbgStep=i;button.addEventListener('click',()=>{select(i);const span=sequence.offsetHeight-fixed.offsetHeight;scrollTo({top:sequence.getBoundingClientRect().top+scrollY-parseFloat(fixed.style.top)+[.10,.5,.9][i]*span,behavior:'smooth'});});controls.append(button);});
    fixed.append(panels,controls);sequence.append(fixed);current=-1;select(0);alignSequence();
  }
  function layout(){
    clearTimeout(release);unitResize.disconnect();
    if(sequence){sequence.before(...sequenceUnits);sequence.remove();sequence=null;sequenceUnits.forEach(u=>{u.classList.remove('is-current');u.inert=false;u.removeAttribute('aria-hidden');u.querySelector('figure').style.width='';});}
    figures.forEach(f=>{f.classList.remove('wbg-mobile-figure');f.querySelector('.wbg-mobile-units')?.remove();});
    if(compact.matches)figures.forEach(mobile);else if(!reduced.matches)installSequence();
    document.dispatchEvent(new Event('wbg:layout'));requestAnimationFrame(()=>{alignSequence();update();});
  }
  let scheduled=false;
  function update(){
    scheduled=false;
    const nav=root.querySelector('.wbg-chapter-nav');
    nav.classList.toggle('is-stuck',nav.getBoundingClientRect().top<=parseFloat(getComputedStyle(nav).top)+1);
    const chapters=[...root.querySelectorAll('.wbg-chapter')];let active=chapters[0];const bar=document.querySelector('.site-header').getBoundingClientRect().height+root.querySelector('.wbg-chapter-nav').getBoundingClientRect().height;
    chapters.forEach(c=>{if(c.getBoundingClientRect().top<bar+(innerHeight-bar)*.35)active=c;});
    root.querySelectorAll('.wbg-chapter-nav a').forEach(a=>a.hash==='#'+active.id?a.setAttribute('aria-current','location'):a.removeAttribute('aria-current'));
    if(!sequence||performance.now()<lockedUntil)return;
    const fixed=sequence.firstElementChild,span=sequence.offsetHeight-fixed.offsetHeight,r=fixed.getBoundingClientRect();
    const p=(parseFloat(fixed.style.top)-sequence.getBoundingClientRect().top)/span;
    if(r.bottom<=bar||r.top>=innerHeight)return;
    const next=p>.75?2:p>.35?1:0;
    if(next>current||next<current&&(p<(current===2?.65:.25)))select(next);
  }
  addEventListener('scroll',()=>{if(!scheduled){scheduled=true;requestAnimationFrame(update);}},{passive:true});
  addEventListener('resize',()=>{alignSequence();if(!scheduled){scheduled=true;requestAnimationFrame(update);}},{passive:true});
  compact.addEventListener('change',layout);reduced.addEventListener('change',layout);layout();
  const motion=new Map(),visibility=new IntersectionObserver(entries=>{entries.forEach(e=>motion.set(e.target,e.isIntersecting));refreshMotion();},{threshold:0});
  function refreshMotion(){const viewer=document.querySelector('.wb-viewer');for(const [node,visible] of motion)node.querySelectorAll('.wb-cover-sweep').forEach(n=>n.style.animationPlayState=visible&&!document.hidden&&!reduced.matches&&(!viewer.open||viewer.contains(node))?'running':'paused');}
  function watchMotion(){for(const [node] of motion)if(!node.isConnected){visibility.unobserve(node);motion.delete(node);}document.querySelectorAll('.wb-cover-motion').forEach(n=>{if(!motion.has(n)){motion.set(n,false);visibility.observe(n);}});refreshMotion();}
  document.addEventListener('wbg:layout',watchMotion);document.addEventListener('visibilitychange',refreshMotion);reduced.addEventListener('change',refreshMotion);
  document.querySelector('.wb-viewer').addEventListener('close',watchMotion);new MutationObserver(watchMotion).observe(document.querySelector('.wb-viewer-page'),{childList:true});watchMotion();
})();
