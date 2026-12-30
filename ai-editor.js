(()=>{
  const nav=document.querySelector('.ed-nav'), dialog=document.querySelector('.ed-viewer');
  if(nav){
    const links=[...nav.querySelectorAll('a')],chapters=links.map(link=>document.getElementById(link.hash.slice(1)));
    let active,frame=0;
    function paint(){
      frame=0;
      const bar=nav.getBoundingClientRect();
      nav.classList.toggle('pinned',bar.top<=parseFloat(getComputedStyle(nav).top)+1);
      let index=0;
      chapters.forEach((el,i)=>{if(el.getBoundingClientRect().top<=bar.bottom+innerHeight*.22)index=i;});
      if(scrollY+innerHeight>=document.documentElement.scrollHeight-2)index=links.length-1;
      if(active!==index){
        active=index;
        links.forEach((link,i)=>i===index?link.setAttribute('aria-current','location'):link.removeAttribute('aria-current'));
        const row=nav.firstElementChild,link=links[index];
        if(row.scrollWidth>row.clientWidth)row.scrollLeft=link.offsetLeft-(row.clientWidth-link.offsetWidth)/2;
      }
    }
    function schedule(){if(!frame)frame=requestAnimationFrame(paint);}
    addEventListener('scroll',schedule,{passive:true});addEventListener('resize',schedule);paint();
    const warm=new IntersectionObserver(entries=>{
      for(const entry of entries)if(entry.isIntersecting){
        entry.target.querySelectorAll('img[loading="lazy"]').forEach(img=>img.loading='eager');
        warm.unobserve(entry.target);
      }
    },{rootMargin:'450px 0px 900px'});
    document.querySelectorAll('.ed-unit').forEach(el=>warm.observe(el));
    const place=()=>document.querySelectorAll('.ed-steps').forEach(el=>{
      const link=el.querySelector('[aria-current]');
      el.scrollLeft=link.offsetLeft-(el.clientWidth-link.clientWidth)/2;
    });
    place();addEventListener('resize',place);
  }
  let source;
  const img=dialog.querySelector('img'),zoom=dialog.querySelector('.ed-zoom');
  document.addEventListener('click',event=>{
    const link=event.target.closest('a[data-ed-view]');
    if(!link||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||!dialog.showModal)return;
    event.preventDefault();source=link;img.alt=link.querySelector('img').alt;
    img.onload=()=>{zoom.scrollTop=0;zoom.scrollLeft=0;};
    img.src=link.href;dialog.showModal();
  });
  dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});
  dialog.addEventListener('close',()=>{img.removeAttribute('src');source?.focus({preventScroll:true});});
})();
