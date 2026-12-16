(() => {
  const canvases = [...document.querySelectorAll('.live-framework-canvas')];

  function resizeSlides() {
    canvases.forEach(canvas => {
      canvas.style.setProperty('--live-slide-scale', canvas.clientWidth / 1920);
    });
  }

  resizeSlides();
  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(resizeSlides);
    canvases.forEach(canvas => observer.observe(canvas));
  } else {
    addEventListener('resize', resizeSlides);
  }
})();

(() => {
  const story = document.querySelector('.live-framework-story');
  if (!story || !('MutationObserver' in window) || !document.documentElement.animate) return;
  const figures = [...story.querySelectorAll('[data-live-chart]')];
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const runs = new Map();
  const easing = 'cubic-bezier(.22, .8, .24, 1)';
  story.classList.add('live-charts-ready');

  function resetGraph(figure) {
    const run = runs.get(figure);
    if (!run) return;
    runs.delete(figure);
    run.animations.forEach(animation => animation.cancel());
    run.restore.forEach(restore => restore());
  }

  function rollingNumber(number, delay, run) {
    const original = [...number.childNodes];
    const value = number.getAttribute('data-live-counter');
    const visual = document.createElement('span');
    visual.setAttribute('aria-hidden', 'true');
    const accessible = document.createElement('span');
    accessible.className = 'live-number-accessible';
    accessible.textContent = value;
    const tracks = [];
    for (const character of value) {
      if (!/\d/.test(character)) {
        visual.append(document.createTextNode(character));
        continue;
      }
      const window = document.createElement('span');
      window.className = 'live-digit-window';
      const track = document.createElement('span');
      track.className = 'live-digit-track';
      const rows = 10 + Number(character);
      for (let index = 0; index <= rows; index++) {
        const digit = document.createElement('span');
        digit.textContent = String(index % 10);
        track.append(digit);
      }
      window.append(track);
      visual.append(window);
      tracks.push({track, rows});
    }
    number.replaceChildren(visual, accessible);
    tracks.forEach(({track, rows}) => {
      run.animations.push(track.animate([
        {transform: 'translateY(0)'},
        {transform: `translateY(${-rows * 1.3}em)`},
      ], {duration: 1000, delay, easing, fill: 'forwards'}));
    });
    run.restore.push(() => number.replaceChildren(...original));
  }

  function startGraph(figure) {
    const run = {animations: [], restore: []};
    runs.set(figure, run);
    figure.querySelectorAll('[data-live-bar]').forEach((bar, index) => {
      const number = bar.nextElementSibling;
      if (!number?.hasAttribute('data-live-counter')) return;
      const origin = bar.style.transformOrigin;
      bar.style.transformOrigin = 'left center';
      run.restore.push(() => { bar.style.transformOrigin = origin; });
      const delay = index * 55;
      run.animations.push(bar.animate([
        {transform: 'scaleX(0)'}, {transform: 'scaleX(1)'},
      ], {duration: 1000, delay, easing, fill: 'forwards'}));
      rollingNumber(number, delay, run);
    });
    Promise.all(run.animations.map(animation => animation.finished)).then(() => {
      if (runs.get(figure) !== run) return;
      // Keep the final digit tracks and their layout until the canvas leaves.
      // Restoring proportional text here caused a visible end-of-roll jump.
    }).catch(() => {
      if (runs.get(figure) === run) resetGraph(figure);
    });
  }

  function updateGraph(figure) {
    // The card-case observer owns fit, full visibility and replay timing.
    const active = story.classList.contains('has-case-motion') &&
      figure.classList.contains('is-entered') &&
      !figure.classList.contains('is-static') && !reducedMotion.matches;
    if (!active) resetGraph(figure);
    else if (!runs.has(figure)) startGraph(figure);
  }

  const observer = new MutationObserver(entries => {
    entries.forEach(entry => updateGraph(entry.target));
  });
  figures.forEach(figure => {
    observer.observe(figure, {attributes: true, attributeFilter: ['class']});
    updateGraph(figure);
  });
  reducedMotion.addEventListener('change', () => figures.forEach(updateGraph));
})();

(() => {
  const story = document.querySelector('.live-framework-story');
  const figure = story?.querySelector('[data-live-editor]');
  if (!figure || !document.documentElement.animate) return;
  const stage = figure.querySelector('.live-framework-stage');
  const track = figure.querySelector('.live-editor-track');
  const panels = [...track.querySelectorAll('[data-live-panel]')];
  const controls = figure.parentElement.querySelector('.live-editor-controls');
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
    selected = index;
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
    stop();
    setPanel(0);
  }

  function update() {
    if (!motionAllowed()) stop();
  }

  function motionAllowed() {
    return !reducedMotion.matches && figure.classList.contains('is-entered') && !figure.classList.contains('is-static');
  }

  async function navigate(index, continueSequence = true) {
    if (index < 0 || index >= panels.length) return;
    const current = beginRun();
    if (motionAllowed()) {
      if (!await slideTo(index, current)) return;
    } else setPanel(index);
    if (motionAllowed() && index === 2) cameraLoop(current);
  }

  controls.querySelectorAll('[data-live-step]').forEach(button => button.addEventListener('click', () => {
    navigate(Number(button.getAttribute('data-live-step')));
  }));
  controls.querySelectorAll('[data-live-direction]').forEach(button => button.addEventListener('click', () => {
    navigate(selected + Number(button.getAttribute('data-live-direction')), false);
  }));
  controls.querySelector('[data-live-replay]').addEventListener('click', () => {
    if (motionAllowed()) play();
    else {stop();setPanel(0);}
  });
  const cameraEntrance = panels[0].querySelector('[data-node-id="779:26447"]');
  cameraEntrance?.addEventListener('click', event => {
    event.preventDefault();
    event.stopPropagation();
    navigate(1, false);
  });
  editEntrance.addEventListener('click', async () => {
    const current = beginRun();
    if (!motionAllowed()) {setPanel(2);return;}
    preview.setAttribute('data-preview-hover', '');
    if (!await clickFeedback(editEntrance, current)) return;
    if (await slideTo(2, current)) cameraLoop(current);
  });
  figure.querySelectorAll('[role="button"]').forEach(button => button.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') {event.preventDefault();button.click();}
  }));
  figure.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      navigate(selected + (event.key === 'ArrowLeft' ? -1 : 1), false);
    }
  });

  const canvas = figure.querySelector('.live-framework-canvas');
  figure.querySelectorAll('img').forEach(image => {image.draggable = false;});
  canvas.addEventListener('dragstart', event => event.preventDefault());
  let gesture = null;
  let suppressClick = false;
  let wheelDistance = 0;
  let wheelConsumed = false;
  let wheelTime = -Infinity;
  let wheelLastEvent = -Infinity;
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    gesture = {id: event.pointerId, x: event.clientX, y: event.clientY};
    suppressClick = false;
  });
  canvas.addEventListener('pointermove', event => {
    if (!gesture || gesture.id !== event.pointerId) return;
    const distanceX = event.clientX - gesture.x;
    const distanceY = event.clientY - gesture.y;
    if (Math.abs(distanceX) > 18 && Math.abs(distanceX) > Math.abs(distanceY) * 1.5) {
      canvas.setPointerCapture(event.pointerId);
      figure.classList.add('is-swiping');
      event.preventDefault();
    }
  });
  canvas.addEventListener('pointerup', event => {
    if (!gesture || gesture.id !== event.pointerId) return;
    const distanceX = event.clientX - gesture.x;
    const distanceY = event.clientY - gesture.y;
    gesture = null;
    figure.classList.remove('is-swiping');
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    if (Math.abs(distanceX) >= 32 && Math.abs(distanceX) > Math.abs(distanceY) * 1.5) {
      suppressClick = true;
      navigate(selected + (distanceX < 0 ? -1 : 1), false);
    }
  });
  canvas.addEventListener('pointercancel', () => {
    gesture = null;
    figure.classList.remove('is-swiping');
  });
  canvas.addEventListener('click', event => {
    if (suppressClick) {event.preventDefault();event.stopPropagation();suppressClick = false;}
  }, true);
  canvas.addEventListener('wheel', event => {
    if (Math.abs(event.deltaX) < .5 || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
    event.preventDefault();
    const now = performance.now();
    if (now - wheelLastEvent > 180) {wheelDistance = 0;wheelConsumed = false;}
    wheelLastEvent = now;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? canvas.clientWidth : 1;
    wheelDistance += event.deltaX * unit;
    if (wheelConsumed) return;
    if (now - wheelTime < 800 || Math.abs(wheelDistance) < 24) return;
    wheelTime = now;
    wheelConsumed = true;
    navigate(selected + (wheelDistance < 0 ? -1 : 1), false);
    wheelDistance = 0;
  }, {passive: false, capture: true});

  const observer = new MutationObserver(update);
  observer.observe(figure, {attributes: true, attributeFilter: ['class']});
  reducedMotion.addEventListener('change', update);
  setPanel(0);
  update();
})();
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  document.querySelectorAll('.live-resize-demo').forEach(demo => {
    const portrait = demo.querySelector('.live-resize-portrait');
    const landscape = demo.querySelector('.live-resize-landscape');
    const divider = demo.querySelector('.live-resize-divider');
    const cursor = demo.querySelector('.live-resize-cursor');
    let animations = [], visible = false, dragging = false, manualWidth = 302;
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
    function stop(){animations.forEach(a=>a.cancel());animations=[];}
    function start(){
      stop();
      if(!visible || reduced.matches || demo.classList.contains('is-manual')) return;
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
    divider.addEventListener('pointerdown',event=>{event.preventDefault();useManual();dragging=true;divider.setPointerCapture(event.pointerId);});
    divider.addEventListener('pointermove',event=>{if(!dragging)return;const rect=demo.getBoundingClientRect();resize((event.clientX-rect.left)/rect.width*1440-305);});
    divider.addEventListener('pointerup',()=>{dragging=false;});
    divider.addEventListener('pointercancel',()=>{dragging=false;});
    divider.addEventListener('keydown',event=>{if(!['ArrowLeft','ArrowRight'].includes(event.key))return;event.preventDefault();useManual();resize(manualWidth+(event.key==='ArrowRight'?20:-20));});
    new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;if(!visible){stop();demo.classList.remove('is-manual');}else start();},{threshold:.2}).observe(demo);
    reduced.addEventListener('change',start);
  });
})();

// Keep the designed quotation visible until its video is requested.
(() => {
  document.addEventListener('click', event => {
    const trigger = event.target.closest('[data-live-video-trigger]');
    if (!trigger) return;
    const canvas = trigger.closest('.card-story-canvas');
    const player = [...(canvas?.querySelectorAll('[data-live-video-player]') || [])]
      .find(item => item.dataset.liveVideoPlayer === trigger.dataset.liveVideoTrigger);
    if (!player) return;
    if (!player.hasAttribute('src')) player.src = player.dataset.src;
    player.hidden = false;
    canvas.querySelectorAll('.live-video-quote-trigger').forEach(button => { button.hidden = true; });
    canvas.querySelectorAll('.live-video-text-trigger').forEach(button => {
      button.textContent = '视频已打开';
      button.disabled = true;
    });
  });
})();
