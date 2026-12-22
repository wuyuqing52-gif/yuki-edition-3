// Website source of truth. Plain script, no network requests or build tools.
(() => {
  const base = new URL('assets/', document.currentScript.src);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const registry = new WeakMap();
  const timing = { stagger: 68, bounce: 416, open: 330, settle: 156 };
  // Figma flow labels and original coordinates. The demo cursor follows live DOM bounds.
  const flows = {
    teams: [['管理战队',723,622],['创建战队',320,438],['勾选参赛选手',570,547]],
    schedule: [['添加赛程',733,634],['设置时间和赛制',320,360],['选择战队',570,547]],
    duel: [['修改比分',713,318],['确认比分',713,333],['比分已保存']],
    group: [['展开参赛名单',632,399],['修改比分',716,302],['勾选晋级选手',716,431],['晋级结果已保存']]
  };
  let radioSerial=0;
function configuration(root, kind, url, options, signal){
  const squad=kind==='teams', planning=squad||kind==='schedule', duel=kind==='duel';
  const players=['林间风','阿澈','北岸','橘子汽水','星野','木木'];
  const choices=squad?players.slice(0,5):['炽焰燎原式','零度锋芒战旅','星刃','北京张大','零度冲锋组'];
  const steps={
    teams:[['open'],['title','逐星战队'],['choose'],['pick0'],['pick3'],['accept'],['save']],
    schedule:[['open'],['title','八强总决赛'],['hour','14:00'],['choose'],['pick0'],['pick1'],['accept'],['save']],
    duel:[['edit'],['score0','3'],['score1','1'],['save']],
    group:[['expand'],['edit'],['win0'],['score0','12'],['win1'],['score1','10'],['score2','8'],['save']]
  }[kind];
  root.innerHTML=`<div class="es-sequence"><img class="es-base" alt="" src="${url(kind+'0.png')}"><div class="es-layer"></div><div class="es-cursor" aria-hidden="true"><svg viewBox="0 0 23 27"><path d="M2 2L20 15L12 16L16 24L12 26L8 17L2 22Z" fill="white" stroke="#292833" stroke-linejoin="round" stroke-width="1.5"/></svg></div><div role="status" aria-live="polite"></div></div>`;
  const box=root.firstElementChild,layer=box.querySelector('.es-layer'),cursor=box.querySelector('.es-cursor'),status=box.lastElementChild;
  let state, draft, step=0, saved, visible=false, loaded=false, manual=false, paused=options.autoplay===false, run=0, timer, toastTimer;
  const q=id=>layer.querySelector(`[data-id="${id}"]`);
  const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const unit=v=>v/8+'cqw';
  const avatar=i=>{
    const ys=squad?[220,282,344,406,468]:[220,291,363,425,487];
    return `<i class="es-avatar" aria-hidden="true" style="background-image:url('${url(kind+'2.png')}');background-position:${240/804*100}% ${ys[i]/677*100}%"></i>`;
  };
  const button=(id,label,cls='')=>`<button type="button" class="${cls}" data-id="${id}">${label}</button>`;
  const hot=(id,label,x,y,w,h)=>`<button class="es-hot" type="button" data-id="${id}" aria-label="${label}" style="left:${unit(x)};top:${unit(y)};width:${unit(w)};height:${unit(h)}"></button>`;
  const blank=()=>({title:'',hour:'00:00',date:'2025-06-28',repeat:false,picked:[],wins:[],scores:Array(6).fill('')});
  function msg(text,error=false){
    clearTimeout(toastTimer);status.textContent='';
    if(!text)return;
    const el=document.createElement('div');el.className='es-toast'+(error?' es-error':'');el.textContent=text;status.append(el);
    toastTimer=setTimeout(()=>status.textContent='',2100);
  }
  function reset(){
    saved=null;draft=blank();step=0;msg('');render('home');
  }
  function picker(){
    const label=squad?'选手':'战队';
    return `<div class="es-title">${button('back','‹','es-back')}设置${label}${button('close','×','es-x')}</div>
      <div class="es-body es-picker"><input type="search" data-id="filter" placeholder="搜索${label}" aria-label="搜索${label}">
      <div class="es-list">${choices.map((name,i)=>{
        const disabled=squad&&i===4;
        return `<label data-name="${name}"><input type="checkbox" aria-label="${name}" data-id="pick${i}" ${draft.picked.includes(i)?'checked':''} ${disabled?'disabled':''}>
        ${avatar(i)}
        <span>${name}<small>${squad?'抖音号：'+[726305101,726305238,726305375,726305512,726305649][i]:['林间风、阿澈、北岸、橘子汽水','星野、木木、七月、南风','北岸、南风','七月、林间风','阿澈、北岸'][i]}</small></span>${disabled?'<em>已加入其他战队</em>':''}</label>`
      }).join('')}</div></div><footer><span data-id="count">已选 ${draft.picked.length} ${squad?'人':'队'}</span>${button('accept','确定','es-primary')}</footer>`;
  }
  function form(){
    const field=(title,body,cls='')=>`<div class="es-field"><span>${title}</span><div class="${cls}">${body}</div></div>`;
    const title=squad?'创建战队':'添加赛程',noun=squad?'战队':'赛程';
    return `<div class="es-title">${title}${button('close','×','es-x')}</div><div class="es-body">
      ${squad?'':field('赛程类型',`<label><input data-id="once" type="radio"  ${draft.repeat?'':'checked'}>单次赛程</label><label><input type="radio"  data-id="repeat" ${draft.repeat?'checked':''}>重复赛程</label>`,'es-radio')}
      ${field(noun+'名称',`<input data-id="title" maxlength="8" placeholder="请填写${noun}名称" aria-label="${noun}名称" value="${escape(draft.title)}"><span class="es-counter">${draft.title.length}/8</span>`)}
      ${squad?field('战队图标','<div class="es-emblem"></div><div class="es-note">未上传时使用默认图标</div>'):
        field('开始时间',`<input type="date" data-id="date" aria-label="日期" value="${draft.date}">`)+field('',`<input type="time" aria-label="开始时间" data-id="hour" value="${draft.hour}">`)}
      ${field(squad?'战队选手':'比赛战队（选填）',`<div class="es-chips">${draft.picked.map(i=>`<span class="es-chip">${avatar(i)}${choices[i]}</span>`).join('')}</div>${button('choose',squad?'设置选手':'设置战队','es-link')}`,'es-choice')}
      </div><footer>${button('save',squad?title:'添加','es-primary')}</footer>`;
  }
  let beforePick=[];
  function prep(){
    if(state==='home'){
      const closing=layer.querySelector('.es-modal');
      if(closing&&!reduce.matches){
        const ghost=document.createElement('div');
        ghost.className='es-layer es-closing';
        ghost.inert=true;
        ghost.append(layer.querySelector('.es-wash'),closing);box.append(ghost);
        const fade=ghost.animate([{opacity:1},{opacity:0}],{duration:210,fill:'forwards'});
        closing.animate([{transform:'none'},{transform:'translateY(1.3cqw) scale(.98)'}],{duration:210,easing:'ease-in',fill:'forwards'});
        fade.onfinish=()=>ghost.remove();
      }
      let html=squad?hot('open','创建战队',684,606,80,32):hot('open','添加赛程',690,626,90,28);
      if(saved)html+=`<div class="es-summary ${squad?'':'es-added'}">${squad?'<i class="es-emblem" aria-hidden="true"></i>':'<span class="es-summary-avatars">'+saved.picked.slice(0,3).map(avatar).join('')+'</span>'}<b>${escape(saved.title)}</b><span>${squad?saved.picked.length+' 名选手':(saved.repeat?'重复 · ':'')+saved.date.slice(5)+' '+saved.hour+' · '+saved.picked.length+' 队'}</span>${button('modify','编辑')}</div>`;
      layer.innerHTML=html;return;
    }
    let win=layer.querySelector('.es-modal');
    const returning=!!win?.querySelector('.es-picker');
    if(!win){layer.innerHTML='<div class="es-wash"></div><div class="es-modal" role="group"></div>';win=layer.lastElementChild}
    win.innerHTML=state==='pick'?picker():form();
    if(returning&&!reduce.matches)win.querySelector('.es-body').animate([{transform:'translateX(-2cqw)',opacity:0},{transform:'none',opacity:1}],{duration:240,easing:'ease-out'});
    const close=q('close');if(close)close.ariaLabel='关闭';if(q('back'))q('back').ariaLabel='返回';
    if(q('repeat')){const radioName='period-'+(++radioSerial);q('repeat').name=q('once').name=radioName}
  }
  function score(i){
    return `<input type="text" inputmode="numeric" autocomplete="off" maxlength="4" aria-label="${players[i]}的分数" data-id="score${i}" placeholder="–" value="${draft.scores[i]}">`;
  }
  function result(){
    const editing=state==='edit',large=state==='expanded'||(editing&&!duel);
    const tools=`<div class="es-tools">${editing?button('save','确认','es-primary')+button('cancel','取消','es-secondary'):button('edit','修改比分')+button('expand',large?'收起名单':'展开名单','es-secondary')}</div>`;
    let card=layer.querySelector('.es-match');
    if(!card){
      card=document.createElement('div');card.className='es-match '+(duel?'es-duel':'es-group');layer.append(card);
    }
    if(duel){
      const side=(i,x)=>`<div class="es-contestant"><i style="background-position:${x/808*100}% ${319/681*100}%"></i>${players[i]}</div>`;
      card.innerHTML=side(0,410)+`<div class="es-scores">${editing?score(0):draft.scores[0]||'–'}<span>:</span>${editing?score(1):draft.scores[1]||'–'}</div>`+side(1,604)+`<div class="es-tools">${editing?button('save','确认','es-primary')+button('cancel','取消','es-secondary'):button('edit','修改比分')}</div>`;
    } else {
      card.classList.toggle('es-tall',large);
      const show=players.map((_,i)=>i);
      if(!large&&saved)show.sort((a,b)=>Number(draft.wins.includes(b))-Number(draft.wins.includes(a)));
      card.innerHTML='<div class="es-rows">'+(editing?'<div class="es-record es-head"><span>选手</span><span>是否晋级</span><span>分数</span></div>':'')+
        show.slice(0,large?6:2).map(i=>`<div class="es-record"><span class="es-name"><i style="background-position:46.20098% ${(348+i*44)/689*100}%"></i>${players[i]}</span>
        ${editing?`<label class="es-qualify"><input type="checkbox" data-id="win${i}" aria-label="${players[i]}晋级" ${draft.wins.includes(i)?'checked':''}>晋级</label>${score(i)}`:
          `<span>${draft.wins.includes(i)?'<b class="es-mark">晋级</b>':''}</span><strong>${draft.scores[i]||'–'}</strong>`}</div>`).join('')+
        (editing?'':button('expand',`共 ${players.length} 名选手 <span>${large?'收起 ⌃':'展开 ﹀'}</span>`,'es-more'))+'</div>'+tools;
    }
  }
  function render(to){state=to;root.dataset.state=state;if(planning)prep();else result()}
  function command(id){
    msg('');
    switch(id){
      case 'open':draft=blank();render('form');break;
      case 'modify':draft=structuredClone(saved);render('form');break;
      case 'choose':beforePick=[...draft.picked];render('pick');break;
      case 'back':draft.picked=beforePick;render('form');break;
      case 'accept':render('form');break;
      case 'expand':render(state==='expanded'?'home':'expanded');break;
      case 'edit':render('edit');break;
      case 'close':case 'cancel':draft=saved?structuredClone(saved):blank();render('home');break;
      case 'save':
        if(planning&&!draft.title.trim())return msg('请填写名称',true);
        if(squad&&!draft.picked.length)return msg('请先选择参赛选手',true);
        if(kind==='schedule'&&(!draft.date||!draft.hour))return msg('请设置开始时间',true);
        if(duel&&draft.scores.slice(0,2).includes(''))return msg('请填写双方比分',true);
        saved=structuredClone(draft);render('home');
        msg(squad?'战队已创建':planning?'赛程已保存':duel?'已保存比分':'已保存晋级结果');
        root.dispatchEvent(new CustomEvent('esports:save',{bubbles:true,detail:{kind,...structuredClone(saved),source:manual?'manual':'demo'}}));
    }
  }
  layer.addEventListener('click',e=>{const b=e.target.closest('button');if(b)command(b.dataset.id)},{signal});
  layer.addEventListener('input',e=>{
    const el=e.target,id=el.dataset.id||'',i=Number(id.slice(-1));
    if(id==='title'){draft.title=el.value;el.nextElementSibling.textContent=el.value.length+'/8'}
    if(id==='date'||id==='hour')draft[id]=el.value;
    if(id==='once'||id==='repeat')draft.repeat=id==='repeat';
    if(id==='filter')layer.querySelectorAll('[data-name]').forEach(n=>n.hidden=!n.dataset.name.includes(el.value.trim()));
    if(id.startsWith('score')){el.value=el.value.replace(/\D/g,'').slice(0,4);draft.scores[i]=el.value}
    if(id.startsWith('pick')||id.startsWith('win')){
      const key=id.startsWith('pick')?'picked':'wins';draft[key]=draft[key].filter(x=>x!==i);if(el.checked)draft[key].push(i);
      if(key==='picked')q('count').textContent=`已选 ${draft.picked.length} ${squad?'人':'队'}`;
    }
  },{signal});
  function halt(){
    run++;clearTimeout(timer);cursor.style.opacity='0';cursor.classList.remove('es-tap');
    layer.querySelectorAll('.es-typing,.es-pressed').forEach(n=>n.classList.remove('es-typing','es-pressed'));
  }
  function takeover(){manual=true;halt()}
  root.addEventListener('pointerdown',takeover,{signal,capture:true});
  root.addEventListener('focusin',e=>{if(e.isTrusted)takeover()},{signal});
  root.addEventListener('keydown',e=>{
    takeover();
    if(e.key==='Escape')command(state==='pick'?'back':'cancel');
    if(e.key==='Enter'&&e.target.tagName==='INPUT'&&state!=='pick')command('save');
  },{signal});
  function later(ms,fn){
    const token=run;
    timer=setTimeout(()=>{if(token===run&&!signal.aborted)fn()},ms);
  }
  function playStep(){
    if(step===steps.length){cursor.style.opacity='0';later(2450,()=>{reset();later(1400,playStep)});return}
    const [id,value]=steps[step++],el=q(id);if(!el)return;
    const br=box.getBoundingClientRect(),r=el.getBoundingClientRect();
    cursor.style.opacity='1';cursor.classList.remove('es-tap');
    cursor.style.transform=`translate(${unit((r.x-br.x+r.width*.5)*800/br.width)},${unit((r.y-br.y+r.height*.5)*800/br.width)})`;
    later(420,()=>{
      cursor.classList.add('es-tap');
      if(value!=null){
        cursor.style.opacity='0';el.classList.add('es-typing');
        let i=0;
        function type(){
          const chars=id==='hour'?[value]:Array.from(value);
          el.value=chars.slice(0,++i).join('');
          if(id.startsWith('score')&&!reduce.matches)el.animate([{transform:'scale(1)'},{transform:'scale(1.075)'},{transform:'scale(1)'}],{duration:185,easing:'ease-out'});
          el.dispatchEvent(new Event('input',{bubbles:true}));
          if(i<chars.length)later(145,type);
          else later(390,()=>{el.classList.remove('es-typing');playStep()});
        }
        later(165,type);
      }else{
        el.classList.add('es-pressed');
        later(96,()=>{el.classList.remove('es-pressed');el.click();later(id==='save'?300:el.type==='checkbox'?350:610,playStep)});
      }
    });
  }
  function sync(){
    halt();if(manual||paused||!visible||!loaded||reduce.matches||document.hidden)return;
    reset();later(kind==='teams'||duel?1100:1750,playStep);
  }
  reset();
  const observer=new IntersectionObserver(([e])=>{const v=e.isIntersecting&&e.intersectionRatio>=.24;if(visible!==v){visible=v;sync()}},{threshold:[0,.24]});observer.observe(root);
  document.addEventListener('visibilitychange',sync,{signal});reduce.addEventListener('change',sync,{signal});
  box.querySelector('img').decode().then(()=>{if(signal.aborted)return;loaded=true;sync()});
  signal.addEventListener('abort',()=>{halt();clearTimeout(toastTimer);observer.disconnect();delete root.dataset.state},{once:true});
  return {
    replay(){manual=false;paused=false;reset();sync()},
    pause(){paused=true;halt()},
    interact(){takeover();if(state==='home')command(planning?(saved?'modify':'open'):'edit');else if(state==='expanded')command('edit')},
    next(){takeover();if(state==='home')command(planning?'open':'edit');else if(state==='form')command('choose');else if(state==='pick')command('accept');else command('save')},
    get result(){return saved&&structuredClone(saved)}
  };
}
  function mount(root, options={}) {
    if(registry.has(root)) return registry.get(root);
    const kind=root.dataset.esports, rating=kind==='rating', flow=flows[kind];
    if(!flow && !rating) throw Error('Unknown esports demo: '+kind);
    const url=file=>new URL(file,options.assets || base).href;
    const life=new AbortController(), signal=life.signal;
    if(!rating){
      const demo=configuration(root,kind,url,options,signal);
      demo.destroy=()=>{life.abort();root.replaceChildren();registry.delete(root)};
      registry.set(root,demo);return demo;
    }
    let timer, active=false, inView=false, ready=false, manual=false, paused=options.autoplay===false;
    let value=0, panel, bar, composer, label, buttons;
    function stop(){clearTimeout(timer)}
    function later(ms, fn){stop();timer=setTimeout(fn,ms)}
    function animate(el,frames,duration,delay=0,easing='linear'){
      el.getAnimations().forEach(a=>a.cancel());
      if(!reduce.matches && el.animate) el.animate(frames,{duration,delay,easing,fill:'backwards'});
    }
    function rate(n,user=true,instant=false){
      if(!rating || !Number.isInteger(n)||n<0||n>5)return;
      if(user){manual=true;stop()}
      const previous=value; value=n;
      const fast=reduce.matches || instant;
      const step=fast?0:timing.stagger;
      let last=0;
      buttons.forEach((button,i)=>{
        const ink=button.lastElementChild, empty=button.firstElementChild;
        const on=i<n;
        button.setAttribute('aria-checked',String(i+1===n));
        button.tabIndex=(i===(n||1)-1?0:-1);
        const wasLit=i<previous;
        if(!fast && on && wasLit && n!==previous) return;
        const opacity=getComputedStyle(ink).opacity;
        ink.getAnimations().forEach(a=>a.cancel());
        empty.getAnimations().forEach(a=>a.cancel());
        ink.style.opacity=on?'1':'0'; empty.style.opacity=on?'0':'1';
        if(fast)return;
        if(on && (!wasLit || i===n-1)){
          const delay=last;last+=step;
          animate(empty,[{opacity:1},{opacity:0}],112,delay);
          animate(ink,[
            {transform:'scale(.45)',opacity:0,offset:0,easing:'cubic-bezier(.17,.7,.27,1)'},
            {transform:'scale(1.31)',opacity:1,offset:.33,easing:'cubic-bezier(.32,0,.34,1)'},
            {transform:'scale(.93)',opacity:1,offset:.63,easing:'ease-out'},
            {transform:'scale(1.035)',opacity:1,offset:.82,easing:'ease-in-out'},
            {transform:'scale(1)',opacity:1,offset:1}
          ],timing.bounce,delay);
        } else if(!on && wasLit) {
          animate(ink,[{opacity,transform:'scale(1)'},{opacity:0,transform:'scale(.7)'}],145);
          animate(empty,[{opacity:0},{opacity:1}],140);
        }
      });
      panel.classList.toggle('is-open',n>0);
      label.textContent=n?'我的评分':'为TA评分';
      const closed='inset(0 0 27.586% round 3.4cqw)',opened='inset(0 0 0% round 3.4cqw)';
      const delay=Math.max(0,last-step)+timing.settle;
      panel.style.clipPath=n?opened:closed; composer.inert=!n;
      if(fast){[panel,composer].forEach(el=>el.getAnimations().forEach(a=>a.cancel()))}
      else if(!previous && n){
        animate(panel,[{clipPath:closed},{clipPath:opened}],timing.open,delay,'cubic-bezier(.2,.74,.23,1)');
        animate(composer,[{opacity:0,transform:'translateY(-18%)'},{opacity:1,transform:'translateY(0)'}],295,delay+28,'ease-out');
      } else if(!n) animate(panel,[{clipPath:opened},{clipPath:closed}],210,0,'ease-in-out');
      if(user) root.dispatchEvent(new CustomEvent('esports:rate',{bubbles:true,detail:{value:n}}));
    }
    function loop(){
      if(!active || paused || manual || reduce.matches)return;
      rate(0,false,true);
        later(700,()=>{rate(4,false);later(3070,()=>{rate(0,false);later(480,loop)})});

    }
    function sync(){
      active=ready && inView && !document.hidden;
      stop();
      if(manual)return;
      if(reduce.matches || paused){
        rate(4,false,true);
      }else if(active){loop()}
    }
    {
      root.innerHTML='<div class="es-panel"><div class="es-photo"></div><div class="es-score"><strong>一诺</strong><small>3214人评分</small><b>9.6</b></div><div class="es-quote">热评：不容易，一场BO3就送大了一次</div><div class="es-rate"><span>为TA评分</span><div class="es-stars" role="radiogroup" aria-label="给一诺评分"></div></div><div class="es-composer"><span class="es-user"></span><input maxlength="50" aria-label="写下评论，仅本地演示" placeholder="说说你的想法…"></div></div>';
      panel=root.firstElementChild; bar=panel.querySelector('.es-stars');
      composer=panel.querySelector('.es-composer');label=bar.previousElementSibling;
      composer.addEventListener('focusin',()=>{manual=true;stop()},{signal});
      buttons=Array.from({length:5},(_,i)=>{
        const b=document.createElement('button');b.type='button';b.setAttribute('role','radio');
        b.setAttribute('aria-label',(i+1)+' 星');
        b.innerHTML='<img alt="" src="'+url('empty.svg')+'"><img alt="" class="es-ink" src="'+url('lit.svg')+'">';
        b.onclick=()=>rate(i+1);
        b.onkeydown=e=>{
          const inc={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1}[e.key];
          if(!inc)return;
          e.preventDefault();const next=(i+inc+5)%5;buttons[next].focus();rate(next+1)
        };
        bar.append(b);return b;
      });
      rate(0,false,true);
    }
    const obs=new IntersectionObserver(([entry])=>{inView=entry.isIntersecting && entry.intersectionRatio>=.24;sync()},{threshold:[0,.24]});
    obs.observe(root);
    document.addEventListener('visibilitychange',sync,{signal});reduce.addEventListener('change',sync,{signal});
    Promise.all([...root.querySelectorAll('img')].map(img=>img.decode())).then(()=>{if(!signal.aborted){ready=true;sync()}}).catch(err=>console.error('赛事演示素材加载失败',err));
    const api={
      rate,
      replay(){manual=false;paused=false;sync()},
      pause(){paused=true;sync()},
      next(){rate(4)},
      get score(){return value},
      destroy(){stop();obs.disconnect();life.abort();root.replaceChildren();registry.delete(root)}
    };
    registry.set(root,api);return api;
  }
  window.EsportsMotion={mount,timing,flows};
})();

