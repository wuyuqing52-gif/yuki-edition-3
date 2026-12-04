(() => {
  const targets = document.querySelectorAll('[data-annual-lottie]');
  if (!targets.length || !window.lottie) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  targets.forEach(container => {
    const animation = lottie.loadAnimation({container, renderer:'svg', loop:true, autoplay:false, path:'/assets/annual-authors/light.json', rendererSettings:{preserveAspectRatio:'xMidYMid meet'}});
    let visible = false;
    const sync = () => { if (reduced.matches) animation.goToAndStop(90, true); else if (visible && !document.hidden) animation.play(); else animation.pause(); };
    animation.addEventListener('DOMLoaded', () => {
      // This is a detail crop of the original 1000px-wide particle field.
      const svg = container.querySelector('svg');
      if (svg) {svg.setAttribute('viewBox','340 0 320 180'); svg.setAttribute('preserveAspectRatio','xMidYMid slice');}
      sync();
    });
    animation.addEventListener('data_failed', () => {container.dataset.failed = '';});
    const observer = new IntersectionObserver(entries => { visible = entries[0].isIntersecting; sync(); }, {rootMargin:'100px'});
    observer.observe(container);
    reduced.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
  });
  const preview = document.querySelector('.annual-reveal-phone img');
  if (preview) { const sync = () => {preview.src = '/assets/annual-authors/' + (reduced.matches ? 'reveal-poster.webp' : 'reveal-animated.webp');}; sync(); reduced.addEventListener('change',sync); }
})();
