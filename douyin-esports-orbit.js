/* Two faces of one rotating band, with stationary original rims and trophy. */
(()=>{
 const hero=document.querySelector('.ecw-unit-0');if(!hero)return;
 const reduced=matchMedia('(prefers-reduced-motion:reduce)'),surfaces=[];
 const images=[...hero.querySelectorAll('img')].filter(i=>i.getAttribute('src')?.endsWith('/1a2179c27e6da873.png'));
 const W=1500,H=664,TW=1536,TH=96,BAND={x:438,y:340,w:632,h:182};
 let visible=false,ready=false,raf=0,last=0,phase=0,textures,points;
 const paused=()=>!visible||reduced.matches||document.hidden;
 const sync=()=>{
  surfaces.forEach(s=>s.canvas.hidden=reduced.matches);
  if(paused()||!ready){cancelAnimationFrame(raf);raf=0;last=0;}
  else if(!raf)raf=requestAnimationFrame(tick);
 };
 const align=()=>surfaces.forEach(({img,canvas})=>{
  canvas.dataset.active=String(img.getBoundingClientRect().width>0);
  const css=getComputedStyle(img);
  for(const p of ['position','left','top','width','height','transform','transformOrigin','objectFit','objectPosition','filter','maskImage','maskComposite'])canvas.style[p]=css[p];
 });
 const bounds=(a,side)=>{
  const dx=314*Math.sin(a),c=Math.cos(a),front=[408-58*c-.035*dx,465-31*c-.035*dx];
  return side?[Math.max(front[1]+2,421+47*c-.03*dx),458+52*c-.025*dx]:front;
 };
 const silhouette=[[729,450],[747,432],[778,433],[784,476],[799,485],[824,495],[835,522],[665,522],[678,497],[704,486],[724,478]];
 function occluded(x,y){
  let inside=false;
  for(let i=0,j=silhouette.length-1;i<silhouette.length;j=i++){
   const [xi,yi]=silhouette[i],[xj,yj]=silhouette[j];
   if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)inside=!inside;
  }
  return inside;
 }
 function build(image){
  const source=document.createElement('canvas');source.width=W;source.height=H;
  const ctx=source.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,W,H);
  const pixels=ctx.getImageData(0,0,W,H).data;
  const pixel=(x,y)=>(Math.max(0,Math.min(H-1,Math.round(y)))*W+Math.max(0,Math.min(W-1,Math.round(x))))*4;
  function unwrap(side,a0,a1){
   const texture=new Uint8ClampedArray(TW*TH*4);
   for(let u=0;u<TW;u++){
    const a=a0+(a1-a0)*u/(TW-1),x=752+314*Math.sin(a),[top,bottom]=bounds(a,side);
    for(let v=0;v<TH;v++){
     const y=top+2+(bottom-top-4)*v/(TH-1),src=pixel(x,y),dest=(v*TW+u)*4;
     const brightness=side?pixels[src+1]:pixels[src]*.7+pixels[src+1]*.3;
     // Transparent lettering texture has blank ends, so wrapping cannot splice rims or shade.
     const edge=Math.min(1,u/(TW*.045),(TW-1-u)/(TW*.045),v/7,(TH-1-v)/7);
     texture[dest]=pixels[src];texture[dest+1]=pixels[src+1];texture[dest+2]=pixels[src+2];
     texture[dest+3]=Math.max(0,Math.min(255,(brightness-(side?100:55))/(side?105:165)*255))*edge;
    }
   }
   return texture;
  }
  textures=[unwrap(0,-1.06,1.08),unwrap(1,-1.15,-.30)];points=[];
  const shades=[[],[]];
  for(let x=BAND.x;x<BAND.x+BAND.w;x++){
   const relative=(x-752)/314;if(Math.abs(relative)>=1)continue;
   const a=Math.asin(relative);
   for(let side=0;side<2;side++){
    const [top,bottom]=bounds(a,side);if(bottom-top<5)continue;
    const dark=[];
    for(let y=Math.ceil(top+3);y<bottom-3;y++){
     if(side&&occluded(x,y))continue;
     const i=pixel(x,y);
     if(pixels[i]<95&&pixels[i+1]<150)dark.push([pixels[i],pixels[i+1],pixels[i+2]]);
    }
    dark.sort((a,b)=>(a[0]+a[1]+a[2])-(b[0]+b[1]+b[2]));
    const shade=dark[Math.floor(dark.length*.3)]||[4,30,110];
    shades[side][x-BAND.x]=shade;
    for(let y=Math.ceil(top+2);y<Math.min(bottom-2,BAND.y+BAND.h);y++){
     if(side&&occluded(x,y))continue;
     const v=Math.max(0,Math.min(TH-1,Math.round((y-top-2)/(bottom-top-4)*(TH-1))));
     const alpha=Math.min(1,(y-top-2)/1.5,(bottom-2-y)/1.5,(314-Math.abs(x-752))/2);
     points.push({dest:((y-BAND.y)*BAND.w+x-BAND.x)*4,x:x-BAND.x,u:(a/Math.PI+.5)*TW*(side?3:1),v:v*TW*4,side,shade,alpha:Math.round(alpha*255)});
    }
   }
  }
  const smooth=shades.map(row=>row.map((color,x)=>{
   const sum=[0,0,0];let count=0;
   for(let d=-8;d<=8;d++){const sample=row[x+d];if(!sample)continue;const weight=9-Math.abs(d);for(let c=0;c<3;c++)sum[c]+=sample[c]*weight;count+=weight;}
   return sum.map(v=>v/count);
  }));
  points.forEach(p=>p.shade=smooth[p.side][p.x]);
 }
 function paint(){
  for(const s of surfaces){
   if(s.canvas.dataset.active!=='true')continue;
   const data=s.data.data;data.fill(0);
   for(const p of points){
    const u=((Math.floor(p.u+phase*TW*(p.side?-3:1))%TW)+TW)%TW,src=p.v+u*4,t=textures[p.side],ink=t[src+3]/255;
    for(let c=0;c<3;c++)data[p.dest+c]=p.shade[c]*(1-ink)+t[src+c]*ink;
    data[p.dest+3]=p.alpha;
   }
   s.ctx.putImageData(s.data,BAND.x,BAND.y);s.canvas.dataset.orbitPhase=phase.toFixed(5);
  }
 }
 function tick(now){
  raf=0;if(paused())return;
  if(last&&now-last<32){raf=requestAnimationFrame(tick);return;}
  phase=(phase+(last?Math.min(now-last,80):0)/26000)%1;last=now;paint();raf=requestAnimationFrame(tick);
 }
 new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;sync();},{threshold:.12}).observe(hero);
 document.addEventListener('visibilitychange',sync);reduced.addEventListener('change',sync);addEventListener('resize',align);
 Promise.all(images.map(img=>img.decode())).then(()=>{
  build(images[0]);
  images.forEach(img=>{
   const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;canvas.className='ecw-orbit-canvas';canvas.setAttribute('aria-hidden','true');img.after(canvas);
   const ctx=canvas.getContext('2d');surfaces.push({img,canvas,ctx,data:ctx.createImageData(BAND.w,BAND.h)});new ResizeObserver(align).observe(img);
  });
  ready=true;align();paint();sync();
 }).catch(()=>{/* Complete original artwork remains visible if decoding fails. */});
})();
