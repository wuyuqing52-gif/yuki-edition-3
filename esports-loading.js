/* Small reading-position scheduler. No page scroll interception or global image decode. */
(()=>{
'use strict';
const map=JSON.parse(document.getElementById('ecw-module-map').textContent),scripts=new Map(),data=new Map(),jobs=new Map(),warm=new WeakSet();
const units=[...document.querySelectorAll('.ecw-unit')];
function images(scope,priority='auto',hidden=false){
 for(const image of scope.querySelectorAll('img')){
  if(!hidden&&!image.getClientRects().length)continue;
  image.loading='eager';
  const box=image.getBoundingClientRect();
  image.fetchPriority=priority==='high'&&box.bottom>0&&box.top<innerHeight?'high':'auto';
 }
}
function activate(el){
 images(el);if(warm.has(el))return;warm.add(el);el.dataset.ecwWarm='true';
 const callbacks=jobs.get(el)||[];jobs.delete(el);
 for(const callback of callbacks)Promise.resolve().then(callback).catch(()=>{});
}
let observer,direction=1,lastY=scrollY,scrollPending=false;
function observe(el,callback){
 if(warm.has(el)){Promise.resolve().then(callback).catch(()=>{});return;}
 if(!jobs.has(el))jobs.set(el,[]);jobs.get(el).push(callback);observer.observe(el);
 const box=el.getBoundingClientRect(),margin=Math.min(1400,innerHeight*1.25);
 if(box.bottom>-(direction>0?120:margin)&&box.top<innerHeight+(direction>0?margin:120))activate(el);
}
function observers(){
 observer?.disconnect();const margin=Math.min(1400,innerHeight*1.25);
 observer=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){activate(e.target);observer.unobserve(e.target);}},{rootMargin:direction>0?'120px 0px '+margin+'px 0px':margin+'px 0px 120px 0px'});
 units.forEach(el=>{if(!warm.has(el))observer.observe(el);});jobs.forEach((_,el)=>observer.observe(el));
}
function script(name,retry=false){
 if(scripts.has(name)&&!retry)return scripts.get(name);
 const promise=new Promise((resolve,reject)=>{
  const el=document.createElement('script'),url=new URL(map[name],location.href);
  if(retry)url.searchParams.set('retry',String(Date.now()));el.src=url.href;el.async=true;
  el.onload=()=>resolve();el.onerror=()=>{scripts.delete(name);el.remove();reject(new Error('Module failed: '+name));};document.head.append(el);
 });scripts.set(name,promise);return promise;
}
function json(name){if(!data.has(name))data.set(name,fetch(map[name]).then(r=>{if(!r.ok)throw Error(name);return r.json();}).catch(e=>{data.delete(name);throw e;}));return data.get(name);}
window.EsportsLoading={observe,images,script,json};
observers();
const current=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){activate(e.target);images(e.target,'high');}},{threshold:0});units.forEach(el=>current.observe(el));
document.querySelector('.ecw-nav').addEventListener('click',event=>{
 const link=event.target.closest('a');if(!link)return;const chapter=document.getElementById(link.hash.slice(1));
 const first=chapter?.querySelector('.ecw-unit');if(!first)return;
 // A long table-of-contents jump must not warm/play every intervening chapter.
 event.preventDefault();activate(first);images(first,'high');
 history.pushState(null,'',link.href);chapter.scrollIntoView({behavior:'instant',block:'start'});
});
addEventListener('scroll',()=>{if(scrollPending)return;scrollPending=true;requestAnimationFrame(()=>{scrollPending=false;const delta=scrollY-lastY;lastY=scrollY;if(Math.abs(delta)>2){const next=delta>0?1:-1;if(next!==direction){direction=next;observers();}}});},{passive:true});
addEventListener('resize',()=>{observers();for(const el of units){const box=el.getBoundingClientRect();if(box.bottom>0&&box.top<innerHeight)images(el,'high');}},{passive:true});
})();
