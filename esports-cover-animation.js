/* Mesh pulse and rounded-perimeter progress from the supplied AI头图生成.html.
   Rendering only: the portfolio owns the clock, visibility and interaction. */
(()=>{
'use strict';
function create(canvas,{attempt=0}={}){
 const W=552,H=309,R=12,S=2;
 const font='"PingFang SC","Microsoft YaHei",system-ui,sans-serif';
 const images={},ctx=canvas.getContext('2d');
 canvas.width=W*S;canvas.height=H*S;ctx.scale(S,S);
 const clamp=t=>Math.min(1,Math.max(0,t)),ease=t=>clamp(t)**2*(3-2*clamp(t));
 const panel=document.createElement('canvas');panel.width=W*S;panel.height=H*S;
 const grid=panel.getContext('2d');grid.scale(S,S);
function round(c,x,y,w,h,r){c.beginPath();c.roundRect(x,y,w,h,r)}
function box(x,y,w,h,r,fill){round(ctx,x,y,w,h,r);ctx.fillStyle=fill;ctx.fill()}
function text(value,x,y,size,weight,col,align='center',family=font){
 ctx.font=weight+' '+size+'px '+family;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=col;ctx.fillText(value,x,y+.4)
}
function ramp(c,x,y,X,Y,stops){const g=c.createLinearGradient(x,y,X,Y);for(const [u,v] of stops)g.addColorStop(u,v);return g}
function light(c,x,y,r,col,a){const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,'transparent');c.globalAlpha=a;c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);c.globalAlpha=1}
// 从中心向外传播的脉冲。位置、线条明度与交点高光共享同一个局部波形。
const nodes=[], cols=26,rows=16;
for(let row=0;row<rows;row++){
  for(let col=0;col<cols;col++){
    const x=(col-1)*24,y=H/2+(row-7.5)*24;
    const dx=x-W/2,dy=y-H/2,dist=Math.hypot(dx*.81,dy);
    const angle=Math.atan2(dy,dx*.81);
    const d=dist+Math.min(1,dist/130)*(4.8*Math.sin(angle*3+.4)+2.5*Math.cos(angle*5));
    nodes.push({x,y,d,nx:dx/(dist+16),ny:dy/(dist+16),fade:1-.68*ease((dist-188)/93)});
  }
}
const tones=ramp(grid,0,0,W,H,[[0,'#a699ff'],[.32,'#c7cfff'],[.57,'#e7f6ff'],[1,'#81e3ff']]);
// 保持传播速度，延长两次起波的间隔。9 秒循环正好包含 3 个周期。
const waveSpeed=211/2.25, pulsePeriod=3, spacing=waveSpeed*pulsePeriod;
function mesh(t){
  grid.clearRect(0,0,W,H);
  const radius=waveSpeed*t+19;
  grid.save();
  grid.lineWidth=.72;grid.lineCap='round';grid.strokeStyle='#fff';
  for(let i=0;i<nodes.length;i++){
    const n=nodes[i];
    const z=(n.d-radius)/spacing;
    const delta=(z-Math.round(z))*spacing;
    const peak=Math.exp(-((delta/35)**2));
    const wake=Math.exp(-(((delta+53)/23)**2));
    // 每一波在远端柔和消隐，避免边缘与下一波的中心同时高亮。
    const attenuation=n.fade*(1-ease((n.d-delta-237)/46));
    const amp=(peak-.33*wake)*attenuation;
    n.lum=(peak+.16*wake)*attenuation;
    n.u=n.x+3.7*n.nx*amp;
    n.v=n.y+(3.35*n.ny-2.8)*amp;
    for(let axis=0;axis<2;axis++){
      if(axis===0?i%cols===0:i<cols)continue;
      const from=nodes[i-(axis===0?1:cols)];
      grid.globalAlpha=.045+.25*(from.lum+n.lum)*.5;
      grid.beginPath();grid.moveTo(from.u,from.v);grid.lineTo(n.u,n.v);grid.stroke()
    }
  }
  for(const n of nodes){
    if(n.u<4||n.u>W-4||n.v<4||n.v>H-4)continue;
    if(n.lum>.08)light(grid,n.u,n.v,3+6*n.lum,'#fff',.15*n.lum*n.lum);
    grid.globalAlpha=Math.min(1,.115+.92*n.lum);
    const size=5.1+3.1*n.lum;
    if(images.grid)grid.drawImage(images.grid,694,322,12,12,n.u-size/2,n.v-size/2,size,size);
    else{grid.fillStyle='#fff';grid.fillRect(n.u-size/2,n.v-.4,size,.8);grid.fillRect(n.u-.4,n.v-size/2,.8,size)}
  }
  grid.globalAlpha=1;grid.globalCompositeOperation='source-in';grid.fillStyle=tones;grid.fillRect(0,0,W,H);
  grid.restore();
  ctx.drawImage(panel,0,0,W,H);
}
// 按真实圆角周长计算进度，圆角与直边保持相同速度。
const inset=.85,r=R-inset,straight=W-2*R,vertical=H-2*R,arc=Math.PI*r/2;
const perimeter=2*(straight+vertical)+4*arc;
function point(d){
 if(d<=straight)return [R+d,inset];
 d-=straight;if(d<=arc)return [W-R+r*Math.sin(d/r),R-r*Math.cos(d/r)];
 d-=arc;if(d<=vertical)return [W-inset,R+d];
 d-=vertical;if(d<=arc)return [W-R+r*Math.cos(d/r),H-R+r*Math.sin(d/r)];
 d-=arc;if(d<=straight)return [W-R-d,H-inset];
 d-=straight;if(d<=arc)return [R-r*Math.sin(d/r),H-R+r*Math.cos(d/r)];
 d-=arc;if(d<=vertical)return [inset,H-R-d];
 d-=vertical;return [R-r*Math.cos(d/r),R-r*Math.sin(d/r)];
}
const track=new Path2D();track.moveTo(R,inset);track.lineTo(W-R,inset);track.arcTo(W-inset,inset,W-inset,R,r);track.lineTo(W-inset,H-R);track.arcTo(W-inset,H-inset,W-R,H-inset,r);track.lineTo(R,H-inset);track.arcTo(inset,H-inset,inset,H-R,r);track.lineTo(inset,R);track.arcTo(inset,inset,R,inset,r);
const progressColor=ramp(ctx,0,0,W,H,[[0,'#8871ff'],[.38,'#788dff'],[.73,'#58dcff'],[1,'#6be9eb']]);
function border(p){
 ctx.save();ctx.lineWidth=1;ctx.strokeStyle='#ffffff33';ctx.stroke(track);
 if(p>0){
   const length=p*perimeter,[x,y]=point(length);
   ctx.setLineDash([length,perimeter+1]);ctx.lineCap='round';
   ctx.strokeStyle=progressColor;ctx.lineWidth=1.7;ctx.shadowColor='#5269ffcb';ctx.shadowBlur=7*S;ctx.stroke(track);
   ctx.shadowBlur=0;ctx.stroke(track);
   const tip=ctx.createRadialGradient(x,y,0,x,y,100);
   tip.addColorStop(0,'#ffffff');tip.addColorStop(.18,'#97fdff');tip.addColorStop(1,'#68eaff00');
   ctx.strokeStyle=tip;ctx.lineWidth=2;ctx.stroke(track);
   ctx.setLineDash([]);ctx.save();ctx.beginPath();ctx.rect(0,0,Math.min(277,R+length),3);ctx.clip();
   if(images.streak)ctx.drawImage(images.streak,12,.3,265,1);ctx.restore();
   light(ctx,x,y,13,'#60deff',.32);light(ctx,x,y,4,'#e8ffff',.92);
 }
 ctx.restore();
}
function badge(p){
 box(12.5,12.5,104,28,5,'#3d3e48');
 text('生成中',45,26.5,15,500,'white','center','"Douyin Sans",'+font);
 text(Math.round(p*100)+'%',88,26.5,15,400,'white','center','"Douyin Number ABC",'+font);
}

 let selected=0,old=0,lastDraw=[0,0,0,0,1];
function art(i,x,y,width,height){ctx.drawImage(images['art'+i],x,y,width,height)}
function preview(t,p,k,swap){
 ctx.save();round(ctx,0,0,W,H,R);ctx.clip();
 ctx.fillStyle='#161722';ctx.fillRect(0,0,W,H);
 if(k<1){mesh(t);border(p);ctx.globalAlpha=1-ease(k*1.6);badge(p);ctx.globalAlpha=1}
 if(k>0){
    ctx.globalAlpha=k;
    if(swap<1){art(old,0,0,W,H);ctx.globalAlpha*=swap}
    art(selected,0,0,W,H);
    ctx.strokeStyle='#ffffff21';ctx.lineWidth=1;round(ctx,.5,.5,W-1,H-1,R-.5);ctx.stroke()
 }
 ctx.restore();
}

 function draw(ms,progress=0,reveal=0,index=0,swap=1){
  lastDraw=[ms,progress,reveal,index,swap];
  if(index!==selected){old=selected;selected=index;}
  ctx.clearRect(0,0,W,H);
  // A procedural mesh is immediately available, even on a cold/slow network.
  // Only the final reveal needs its selected artwork; progress never goes blank.
  preview(ms/1000,clamp(progress),images['art'+index]?clamp(reveal):0,clamp(swap));
  canvas.dataset.progress=String(Math.round(clamp(progress)*100));
  canvas.dataset.reveal=String(clamp(reveal));
  canvas.dataset.selection=String(index);
 }
 const sources={"grid": "/assets/esports-ai/generation-grid-lossless.webp", "streak": "/assets/esports-ai/generation-streak.svg", "art0": "/assets/esports-ai/cover-blue-lossless.webp", "art1": "/assets/esports-ai/cover-purple-lossless.webp", "art2": "/assets/esports-ai/cover-ice-lossless.webp"};
 const ready=Promise.all(Object.entries(sources).map(async([key,src])=>{
  const image=new Image();const url=new URL(src,location.href);if(attempt)url.searchParams.set('ai_retry',String(attempt));image.src=url.href;await image.decode();images[key]=image;
 })).then(()=>{draw(...lastDraw);});
 draw(0);
 return {draw,ready};
}
window.EsportsCoverAnimation={create};
})();
