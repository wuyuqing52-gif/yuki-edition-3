(() => {
  'use strict';
  const dialog = document.querySelector('#ugc-viewer');
  if (!dialog || typeof dialog.showModal !== 'function') return;
  const slides = JSON.parse(document.querySelector('#ugc-slides').textContent);
  const stage = dialog.querySelector('.ugc-viewer-stage');
  const image = stage.querySelector('img');
  const title = dialog.querySelector('#ugc-viewer-title');
  const count = dialog.querySelector('[data-viewer-count]');
  const prev = dialog.querySelector('[data-viewer-prev]');
  const next = dialog.querySelector('[data-viewer-next]');
  const zoom = dialog.querySelector('[data-viewer-zoom]');
  const original = dialog.querySelector('[data-viewer-original]');
  let current = 0;
  let opener;
  function resetZoom() {
    dialog.classList.remove('is-zoomed');
    zoom.setAttribute('aria-pressed','false');
    zoom.textContent = '放大细节';
    stage.scrollTo(0,0);
  }
  function show(index) {
    current = Math.max(0, Math.min(slides.length - 1, index));
    const slide = slides[current];
    image.src = slide.src;
    image.alt = slide.title;
    title.textContent = slide.title;
    count.textContent = `${current + 1} / ${slides.length} · 原稿 ${slide.page}`;
    original.href = slide.src;
    prev.disabled = current === 0;
    next.disabled = current === slides.length - 1;
    resetZoom();
  }
  document.addEventListener('click', event => {
    const trigger = event.target.closest('[data-slide]');
    if (!trigger || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const index = slides.findIndex(slide => slide.page === Number(trigger.dataset.slide));
    if (index < 0) return;
    event.preventDefault();
    opener = trigger;
    show(index);
    dialog.showModal();
    document.body.classList.add('has-ugc-viewer');
  });
  dialog.querySelector('[data-viewer-close]').addEventListener('click', () => dialog.close());
  prev.addEventListener('click', () => show(current - 1));
  next.addEventListener('click', () => show(current + 1));
  zoom.addEventListener('click', () => {
    const enlarged = dialog.classList.toggle('is-zoomed');
    zoom.setAttribute('aria-pressed', String(enlarged));
    zoom.textContent = enlarged ? '适应窗口' : '放大细节';
    stage.scrollTo(0,0);
  });
  dialog.addEventListener('keydown', event => {
    if (dialog.classList.contains('is-zoomed')) return;
    if (event.key === 'ArrowLeft') { event.preventDefault(); show(current - 1); }
    if (event.key === 'ArrowRight') { event.preventDefault(); show(current + 1); }
    if (event.key === 'Home') { event.preventDefault(); show(0); }
    if (event.key === 'End') { event.preventDefault(); show(slides.length - 1); }
  });
  dialog.addEventListener('click', event => {
    if (event.target === dialog) {
      const bounds = dialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
    }
  });
  dialog.addEventListener('close', () => {
    document.body.classList.remove('has-ugc-viewer');
    image.removeAttribute('src');
    opener?.focus({preventScroll:true});
  });
})();
