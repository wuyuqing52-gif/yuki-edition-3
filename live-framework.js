(() => {
  const canvases = [...document.querySelectorAll('.live-framework-canvas')];
  const sourcePhone = document.querySelector('#live-slide-02 [data-node-id="647:4666"]');
  const targetPhone = document.querySelector('#live-slide-03 [data-node-id="659:7107"]');
  const sourceCanvas = sourcePhone?.closest('.live-framework-canvas');
  const targetCanvas = targetPhone?.closest('.live-framework-canvas');
  const gameContent = targetPhone?.querySelector('[data-node-id="659:7125"]');
  const header = document.querySelector('.site-header');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const easing = 'cubic-bezier(.22, .8, .24, 1)';
  let movingPhone = null;
  let played = false;
  let updateFrame = 0;
  let fontsReady = false;

  function viewportTop() {
    return Math.max(0, header?.getBoundingClientRect().bottom || 0);
  }

  function fullyVisible(element) {
    const bounds = element.getBoundingClientRect();
    const figure = element.closest('.live-framework-figure')?.getBoundingClientRect();
    return bounds.width > 0 && bounds.height > 0 &&
      bounds.top >= Math.max(viewportTop(), figure?.top || 0) &&
      bounds.bottom <= Math.min(innerHeight, figure?.bottom ?? innerHeight) &&
      bounds.left >= Math.max(0, figure?.left || 0) &&
      bounds.right <= Math.min(innerWidth, figure?.right ?? innerWidth);
  }

  function resetPhone() {
    if (movingPhone) {
      movingPhone.animations.forEach(animation => animation.cancel());
      movingPhone.sourceClone?.remove();
      movingPhone.targetClone.remove();
    }
    movingPhone = null;
    sourcePhone?.style.removeProperty('opacity');
    targetPhone?.style.removeProperty('opacity');
    played = false;
  }

  function clonePhone() {
    const clone = sourcePhone.cloneNode(true);
    const placeholder = [...clone.querySelectorAll('[data-node-id="647:4674"], [data-node-id="647:4682"]')];
    clone.querySelectorAll('[id], [data-node-id]').forEach(node => {
      node.removeAttribute('id');
      node.removeAttribute('data-node-id');
    });
    clone.querySelectorAll('img').forEach(image => { image.loading = 'eager'; });
    clone.removeAttribute('id');
    clone.removeAttribute('data-node-id');
    clone.setAttribute('data-live-moving-phone', '');
    clone.setAttribute('aria-hidden', 'true');
    return {clone, placeholder};
  }

  async function movePhone() {
    played = true;
    const source = clonePhone();
    const target = clonePhone();
    const sourceBounds = sourcePhone.getBoundingClientRect();
    const targetBounds = targetPhone.getBoundingClientRect();
    const deltaX = targetBounds.left - sourceBounds.left;
    const deltaY = targetBounds.top - sourceBounds.top;
    const sourceScale = sourceCanvas.clientWidth / 1920;
    const targetScale = targetCanvas.clientWidth / 1920;
    Object.assign(target.clone.style, {
      left: targetPhone.offsetLeft + 'px',
      top: targetPhone.offsetTop + 'px',
    });
    sourcePhone.parentElement.append(source.clone);
    targetPhone.parentElement.append(target.clone);
    sourcePhone.style.opacity = '0';
    targetPhone.style.opacity = '0';

    // Two clipped views follow one document-space trajectory across the gap.
    const sourceMovement = source.clone.animate([
      {transform: 'translate(0, 0)'},
      {transform: `translate(${deltaX / sourceScale}px, ${deltaY / sourceScale}px)`},
    ], {duration: 1100, easing, fill: 'forwards'});
    const targetMovement = target.clone.animate([
      {transform: `translate(${-deltaX / targetScale}px, ${-deltaY / targetScale}px)`},
      {transform: 'translate(0, 0)'},
    ], {duration: 1100, easing, fill: 'forwards'});
    const startTime = document.timeline.currentTime;
    if (startTime !== null) {
      sourceMovement.startTime = startTime;
      targetMovement.startTime = startTime;
    }
    const run = {sourceClone: source.clone, targetClone: target.clone, animations: [sourceMovement, targetMovement]};
    movingPhone = run;
    try {
      await Promise.all([sourceMovement.finished, targetMovement.finished]);
      if (movingPhone !== run) return;
      source.clone.remove();
      run.sourceClone = null;
      const image = gameContent.cloneNode(true);
      image.removeAttribute('data-node-id');
      image.querySelectorAll('[data-node-id]').forEach(node => node.removeAttribute('data-node-id'));
      image.querySelectorAll('img').forEach(node => { node.loading = 'eager'; });
      image.style.opacity = '0';
      target.clone.append(image);
      const fades = target.placeholder.map(element => element.animate([
        {opacity: getComputedStyle(element).opacity}, {opacity: 0},
      ], {duration: 120, fill: 'forwards'}));
      fades.push(image.animate([{opacity: 0}, {opacity: 1}], {duration: 120, fill: 'forwards'}));
      run.animations.push(...fades);
      await Promise.all(fades.map(animation => animation.finished));
      if (movingPhone !== run) return;
      target.placeholder.forEach(element => { element.style.opacity = '0'; });
      image.style.opacity = '1';
      run.animations.forEach(animation => animation.cancel());
      run.animations = [];
    } catch (error) {
      if (error.name !== 'AbortError' && movingPhone === run) resetPhone();
    }
  }

  function updateMotion() {
    updateFrame = 0;
    if (!fontsReady || !document.documentElement.animate) return;
    if (!sourcePhone || !targetPhone || !gameContent || !targetCanvas) return;
    if (reducedMotion.matches || !fullyVisible(targetCanvas)) {
      resetPhone();
      return;
    }
    const images = [...gameContent.querySelectorAll('img')];
    if (!played && images.every(image => image.complete && image.naturalWidth > 0)) movePhone();
  }

  function scheduleMotion() {
    if (!updateFrame) updateFrame = requestAnimationFrame(updateMotion);
  }

  function resizeSlides() {
    canvases.forEach(canvas => {
      canvas.style.setProperty('--live-slide-scale', canvas.clientWidth / 1920);
    });
    resetPhone();
    scheduleMotion();
  }

  resizeSlides();
  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(resizeSlides);
    canvases.forEach(canvas => observer.observe(canvas));
  } else {
    addEventListener('resize', resizeSlides);
  }
  addEventListener('scroll', scheduleMotion, {passive: true});
  reducedMotion.addEventListener('change', scheduleMotion);
  gameContent?.querySelectorAll('img').forEach(image => image.addEventListener('load', scheduleMotion));
  document.fonts.ready.then(() => {
    fontsReady = true;
    scheduleMotion();
  });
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

  async function demonstrateFrom(index, current) {
    if (index === 0) {
      if (!await pause(1600, current)) return;
      const entrance = panels[0].querySelector('[data-node-id="779:26447"]');
      cursor.src = defaultCursorSource;
      if (!await pointAt(entrance, current)) return;
      if (!await clickFeedback(entrance, current)) return;
      if (!await slideTo(1, current)) return;
    }
    if (index <= 1) {
      if (!await pause(2200, current)) return;
      cursor.src = defaultCursorSource;
      if (!await pointAt(preview, current)) return;
      preview.setAttribute('data-preview-hover', '');
      if (!await pointAt(editEntrance, current)) return;
      if (!await pause(600, current)) return;
      if (!await clickFeedback(editEntrance, current)) return;
      if (!await slideTo(2, current)) return;
    }
    if (!await pause(1200, current)) return;
    await cameraLoop(current);
  }

  async function play() {
    const current = beginRun();
    setPanel(0);
    await document.fonts.ready;
    await Promise.allSettled([...figure.querySelectorAll('img')].map(image => image.decode?.()));
    if (!current.abort.signal.aborted) await demonstrateFrom(0, current);
  }

  function update() {
    const active = story.classList.contains('has-case-motion') && figure.classList.contains('is-entered') &&
      !figure.classList.contains('is-static') && !reducedMotion.matches;
    if (!active) {
      stop();
      setPanel(0);
    } else if (!run) {
      play();
    }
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
    if (motionAllowed() && continueSequence) demonstrateFrom(index, current);
    else if (motionAllowed() && index === 2) cameraLoop(current);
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
  cameraEntrance?.addEventListener('click', async () => {
    const current = beginRun();
    if (!motionAllowed()) {setPanel(1);return;}
    if (!await clickFeedback(cameraEntrance, current)) return;
    if (await slideTo(1, current)) demonstrateFrom(1, current);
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
