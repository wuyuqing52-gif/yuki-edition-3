/* Inline playback adapter. Animation layers and timing come from Keynote's export. */
(() => {
  'use strict';
  const style = document.createElement('style');
  style.textContent = 'html,body,#stageArea{background-color:#f8f9fb!important}#helpPlacard,#slideshowNavigator,#slideNumberControl,#slideNumberDisplay{display:none!important}';
  document.head.appendChild(style);
  const session=new URLSearchParams(location.search).get('session');
  let muted = true;
  let version = 0;
  let request = 0;
  let currentPage = 1;
  let ready = false;
  let playingAllowed = true;
  const movieMasks = new Set();
  const sleep = ms => new Promise(resolve => setTimeout(resolve,ms));
  const send = data => parent.postMessage({source:'momoyu-inline',session,request,...data},location.origin);
  const media = () => document.querySelectorAll('video,audio');
  const applySound = () => media().forEach(el => {el.muted = muted; if(el.tagName === 'VIDEO') el.playsInline = true; if(!playingAllowed)el.pause();});
  // Keynote exports movie masks as white alpha textures. The HTML player draws
  // them over the movie in Chromium. Apply their alpha to the movie instead.
  function applyMovieMasks() {
    document.querySelectorAll('video').forEach(video => {
      const group=video.parentElement?.parentElement;
      if(!group)return;
      for(const canvas of group.querySelectorAll('canvas')) {
        if(!movieMasks.has(canvas.id))continue;
        const mask=`url("${canvas.toDataURL()}")`;
        if(video.dataset.maskTexture!==canvas.id) {
          video.style.maskImage=mask;
          video.style.maskSize='100% 100%';
          video.style.maskRepeat='no-repeat';
          video.dataset.maskTexture=canvas.id;
        }
        canvas.parentElement.style.display='none';
      }
    });
  }
  function collectMovieMasks(value) {
    if(!value||typeof value!=='object')return;
    if(value.texturedRectangle?.textureType===12&&value.texture)movieMasks.add(value.texture);
    Object.values(value).forEach(collectMovieMasks);
  }
  new MutationObserver(()=>{applySound();applyMovieMasks();}).observe(document.body,{childList:true,subtree:true});
  const stopped = token => token !== version;
  async function idle(token) {
    const start = performance.now();
    while (!stopped(token)) {
      const player = window.keynotePlayer;
      if (player?.script && player.state.startsWith('Idle')) return player;
      if (performance.now()-start>20000) throw new Error('Playback did not become ready');
      await sleep(40);
    }
    return null;
  }
  async function jump(scene, token) {
    const player = await idle(token);
    if (!player) return null;
    player.jumpToScene(scene,false);
    const start = performance.now();
    while (!stopped(token)) {
      if (player.currentSceneIndex === scene && player.state.startsWith('Idle')) return player;
      if (performance.now()-start>20000) throw new Error('Slide did not load');
      await sleep(40);
    }
    return null;
  }
  async function play(scene, token) {
    let player = await idle(token);
    if (!player) return;
    const initial = player.state === 'IdleAtInitialState' && player.currentSceneIndex === scene;
    const following = player.state === 'IdleAtFinalState' && player.currentSceneIndex + 1 === scene;
    if (player.state === 'IdleAtFinalState' && player.currentSceneIndex === scene) return;
    if (!initial && !following) player = await jump(scene,token);
    if (!player) return;
    const duration = Math.max(0,...player.script.events[scene].effects.map(e=>(e.beginTime||0)+(e.duration||0)));
    player.advanceToNextBuild('inline-original');
    await sleep(Math.max(180,duration*1000+(currentPage===6?60:160)));
    await idle(token);
  }
  async function finishMoviesBeforeNextBuild(token) {
    const videos=[...document.querySelectorAll('video')].filter(video=>!video.loop&&!video.paused&&!video.ended);
    const remaining=Math.max(0,...videos.map(video=>Number.isFinite(video.duration)?video.duration-video.currentTime:0));
    const deadline=performance.now()+remaining*1000+1000;
    while(!stopped(token)&&performance.now()<deadline&&videos.some(video=>!video.ended&&!video.paused))await sleep(100);
    if(!stopped(token))await sleep(currentPage===6?100:650);
  }
  async function showPage(page, entry, token, manualStep=0, advancing=false) {
    try {
      const player = await idle(token);
      if (!player) return;
      collectMovieMasks(player.script.events);
      applyMovieMasks();
      currentPage = page;
      const mapping=player.script.sourcePages || Array.from({length:player.script.slideCount},(_,i)=>i+1);
      const local=mapping.indexOf(page);
      if(local<0) throw new Error('Source page is outside this view');
      const start = player.scriptManager.sceneIndexFromSlideIndex(local);
      const end = local+1 < player.script.slideCount ? player.scriptManager.sceneIndexFromSlideIndex(local+1) : player.script.numScenes;
      // A transition belongs to the outgoing page in Keynote's timeline.
      const preceding = start>0 ? player.script.events[start-1] : null;
      const hasEntry = entry && preceding?.effects.some(e=>e.type==='transition'&&e.name!=='none');
      if (hasEntry) {
        send({type:'visible',page,busy:true});
        await sleep(90);
        await play(start-1,token);
        // Commit the destination's original layers after Magic Move. Keeping
        // the outgoing transition canvas leaves stale opacity and transforms.
        await jump(start,token);
      }
      if (stopped(token)) return;
      send({type:'visible',page,busy:true});
      // Play the builds within this source page and stop before its outgoing transition.
      for (let scene=advancing?start+1:start; scene<end; scene++) {
        if(page===22 && manualStep===0 && scene>start)break;
        if (stopped(token)) return;
        const event = player.script.events[scene];
        if (event.effects.some(e=>e.type==='transition')) break;
        await play(scene,token);
        if (scene+1<end-1 && page!==22) await finishMoviesBeforeNextBuild(token);
      }
      if (stopped(token)) return;
      applySound();
      applyMovieMasks();
      send({type:'complete',page,busy:false});
    } catch(error) {
      if (!stopped(token)) send({type:'error',page,message:error.message});
    }
  }
  const check = setInterval(() => {
    const player=window.keynotePlayer;
    if (!ready && player?.script && player.currentSlideIndex>=0 && player.state.startsWith('Idle')) {
      // The adapter owns build advancement. Disable the player's second queue,
      // which can otherwise race with inline playback and run an outgoing slide.
      player.script.events.forEach(event=>{event.automaticPlay=false;});
      ready=true;
      send({type:'ready'});
    }
  },100);
  window.addEventListener('pagehide',()=>{clearInterval(check);version++;});
  window.addEventListener('message',event=>{
    if(event.origin!==location.origin||event.source!==parent||event.data?.source!=='momoyu-page'||event.data.session!==session) return;
    const data=event.data;
    if(data.command==='sound') {muted=data.muted!==false;applySound();return;}
    if(data.command==='stop') {playingAllowed=false;version++;media().forEach(el=>el.pause());return;}
    if(data.command==='advance' && ready && currentPage===22){
      playingAllowed=true;request=data.request;
      showPage(22,false,++version,1,true);return;
    }
    if(data.command==='show' && ready) {
      playingAllowed=true;
      request=data.request;
      const page=Math.max(1,Math.min(64,Number(data.page)||1));
      showPage(page,false,++version,data.manualStep||0);
    }
  });
})();
