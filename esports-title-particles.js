/* Adapted from the user-provided title-particle scene. */
(()=>{
'use strict';
function createTitleScene(canvas){
 const W=770,H=431.2,TAU=Math.PI*2,ratio=Math.min(2,window.devicePixelRatio||1);
 const fontStack='"Douyin Sans","抖音美好体","PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
 const surface=(scale=ratio)=>{const el=document.createElement('canvas');el.width=Math.round(W*scale);el.height=Math.round(H*scale);const g=el.getContext('2d');g.scale(scale,scale);return g};
 canvas.width=Math.round(W*ratio);canvas.height=Math.round(H*ratio);
 const ctx=canvas.getContext('2d',{alpha:false});ctx.scale(ratio,ratio);
 const base=surface(.4), type=surface(2), dust=surface(1),halo=surface(.25);
 const seed=n=>()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);

 function gradient(g,x,y,X,Y,stops){const v=g.createLinearGradient(x,y,X,Y);for(const stop of stops)v.addColorStop(...stop);return v}
 function light(g,x,y,w,h,c){g.save();g.translate(x,y);g.scale(w,h);let gr=g.createRadialGradient(0,0,0,0,0,1);gr.addColorStop(0,c);gr.addColorStop(1,'rgba(25,45,109,0)');g.fillStyle=gr;g.fillRect(-1,-1,2,2);g.restore()}
 // 柔光随循环轻微漂移，低分辨率背景和文字分开绘制。
 const background=gradient(base,0,0,0,H,[[0,'#101126'],[.52,'#181e47'],[1,'#090d22']]);
 function backdrop(t){
   const s=Math.sin(t), c=Math.cos(t);
   base.fillStyle=background;
   base.fillRect(0,0,W,H);
   light(base,46+48*s,175+26*c,439,260,'#6257d0aa');
   light(base,692+37*c,252-30*s,416,245,'#276cd6a6');
   light(base,374-40*s,248-14*c,363,188,'#3582d36b');
   ctx.drawImage(base.canvas,0,0,W,H);
 }
 const ease=v=>{v=Math.min(1,Math.max(0,v));return v*v*(3-2*v)};
 let particles=[],current=null;
 function setTitle(input){
   const text=String(input??'').replace(/\s+/g,' ').trim()||'比赛标题';
   if(text===current)return;current=text;canvas.setAttribute('aria-label',text);
   const rng=seed(9211);type.clearRect(0,0,W,H);type.save();
   const chars=typeof Intl.Segmenter==='function'?Array.from(new Intl.Segmenter('zh').segment(text),o=>o.segment):Array.from(text);
   const face=n=>'700 '+n+'px '+fontStack;
   type.font=face(81);let lines=[text];
   if(type.measureText(text).width>1650){let best=Infinity;for(let i=1;i<chars.length;i++){const a=chars.slice(0,i).join('').trim(),b=chars.slice(i).join('').trim();const score=Math.max(type.measureText(a).width,type.measureText(b).width);if(score<best){best=score;lines=[a,b]}}}
   const size=Math.min(lines.length===1?81:44,81*660/Math.max(1,...lines.map(s=>type.measureText(s).width)));
   type.font=face(size);type.textAlign='center';type.textBaseline='alphabetic';
   const width=Math.max(...lines.map(s=>type.measureText(s).width));
   type.translate(W/2,H/2-3);type.transform(1,0,-.16,1,0,0);
   type.fillStyle=gradient(type,-width/2,0,width/2,0,[[0,'#aba8ff'],[.28,'#fff'],[.64,'#fff'],[1,'#96efff']]);
   lines.forEach((line,i)=>{const m=type.measureText(line);type.fillText(line,0,(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2+(i-(lines.length-1)/2)*size*1.12)});
   type.restore();
   // 只在标题变化时读取字形。将实际有墨迹的像素分层采样，并按水平方向分组，避免粒子穿过中心形成亮斑。
   const px=type.getImageData(0,312,1540,238).data,pts=[];
   for(let x=0;x<770;x++)for(let y=0;y<119;y++){const k=((y*2)*1540+2*x)*4;const a=(px[k+3]+px[k+7]+px[k+6163]+px[k+6167])/1020;if(a>.08)pts.push([x+.5,y+156.5,a])}
   const n=Math.min(5700,pts.length),dest=[];particles=[];
   for(let j=1;dest.length<n;j++){
     // 等面积采样椭圆，边缘逐渐淡出。
     const a=j*2.39996323,r=Math.sqrt((j*.75487766625)%1);
     const x=W/2+374*r*Math.cos(a),y=H/2+201*r*Math.sin(a);
     dest.push({x,y,r,sort:x+(rng()-.5)*135});
   }
   dest.sort((a,b)=>a.sort-b.sort);
   for(let i=0;i<n;i++){let [x,y,alpha]=pts[Math.min(pts.length-1,Math.floor((i+rng())*pts.length/n))];const z=dest[i],q=rng()*TAU;
     particles.push({x,y,dx:z.x-x,dy:z.y-y,wait:rng()*.22,phase:q,bend:(rng()-.5)*52,spin:(rng()-.5)*35,
       rest:Math.min(2.35,Math.sqrt(pts.length/n)*1.1),size:.55+1.55*rng()**2,alpha,fade:(.38+rng()*.56)*(1-.52*ease((z.r-.83)/.17))})}
 }
 const tint=gradient(dust,35,0,735,0,[[0,'#9480ff'],[.36,'#dde0ff'],[.52,'#fff'],[.8,'#94edff'],[1,'#4edaff']]);
 function draw(ms){
   const f=(ms%5000)/5000,t=f*TAU;backdrop(t);
   const travel=Math.max(0,Math.min(1,(f-.17)/.295,(.93-f)/.31));
   const ink=1-ease(travel/.29);
   if(ink>.001){ctx.save();ctx.globalAlpha=ink;ctx.shadowColor='#070b23cf';ctx.shadowBlur=5*ratio;ctx.shadowOffsetY=5*ratio;ctx.drawImage(type.canvas,0,0,W,H);ctx.restore()}
   if(travel>0){
     dust.clearRect(0,0,W,H);dust.fillStyle=tint;
     for(const p of particles){
       const u=ease((travel-p.wait)/(1-p.wait)),arc=u*(1-u)*4,drift=Math.sin(t*2+p.phase);
       // 保留原来的独立相位和周期，只扩大各自的漂移半径，贴近边缘时收敛。
       const dx=26-18*ease((Math.abs(p.x+p.dx-W/2)-332)/42);
       const dy=22-12*ease((Math.abs(p.y+p.dy-H/2)-167)/34);
       const x=p.x+u*(p.dx+drift*dx)+p.bend*arc,y=p.y+u*(p.dy+Math.cos(t*2+p.phase)*dy)+p.spin*arc;
       const s=p.rest+(p.size-p.rest)*ease(u*3);
       dust.globalAlpha=(1-ink)*p.alpha*(1-u+u*p.fade*(.86+.14*drift));dust.fillRect(x-s*.5,y-s*.5,s,s);
     }dust.globalAlpha=1;
     halo.clearRect(0,0,W,H);halo.drawImage(dust.canvas,0,0,W,H);
     ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha=.48;ctx.drawImage(halo.canvas,0,0,W,H);ctx.globalAlpha=.96;ctx.drawImage(dust.canvas,0,0,W,H);ctx.restore()
   }
 }
 return {setTitle,draw};
}


window.EsportsTitleParticles={create:createTitleScene};
})();
