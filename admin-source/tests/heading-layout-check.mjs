import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(import.meta.dirname,'../..'),config=JSON.parse(await readFile(path.join(root,'redbook-config.json'),'utf8'));
config.default.visibility=Object.fromEntries(Object.keys(config.default.visibility).map(id=>[id,id!=='momoyu-ugc']));
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
try{
 const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('**/redbook-config.json?*',r=>r.fulfill({json:config}));
 for(const width of [1440,1200,1024,390,320]){
  await page.setViewportSize({width,height:1000});await page.goto('http://127.0.0.1:8137/?width='+width+'#work');await page.waitForFunction(value=>JSON.stringify(JSON.parse(localStorage.getItem('redbook-visibility-github-v1')))===JSON.stringify(value),config.default);await page.evaluate(()=>document.fonts.ready);
  assert.equal(await page.locator('#work .section-title').count(),0);assert.equal(await page.locator('#work .work-title').count(),1);assert.equal(await page.locator('#work-group-game-live .business-role h3').textContent(),'代表项目');assert.equal(await page.locator('#work-group-worldbook .business-role h3').textContent(),'代表项目');
  const geometry=await page.evaluate(()=>{const wrap=document.querySelector('#work .wrap'),mast=document.querySelector('.work-mast'),header=document.querySelector('#work-group-game-live .business-header');return {width:wrap.clientWidth,left:wrap.getBoundingClientRect().left,first:header.getBoundingClientRect().top-document.getElementById('work').getBoundingClientRect().top,mast:mast.getBoundingClientRect().height,overflow:document.documentElement.scrollWidth>innerWidth,gaps:['game-live','worldbook'].map(id=>{const role=document.querySelector('#work-group-'+id+' .business-role'),tags=role.querySelector('.business-tags');return {roleGap:parseFloat(getComputedStyle(role).columnGap),tagGap:parseFloat(getComputedStyle(tags).columnGap),margin:parseFloat(getComputedStyle(tags).marginLeft),tagWidth:parseFloat(getComputedStyle(tags.firstElementChild).width)}})};});
  assert.equal(geometry.overflow,false);
  if(width>720){const target=Math.min(1200,width*5/6),scale=target/1200;assert.ok(Math.abs(geometry.width-target)<2);assert.ok(Math.abs(geometry.left-(width-target)/2)<1);for(const [i,gap]of[12,8].entries()){assert.ok(Math.abs(geometry.gaps[i].roleGap-gap*scale)<.1);assert.ok(Math.abs(geometry.gaps[i].tagGap-gap*scale)<.1);assert.equal(geometry.gaps[i].margin,0);assert.ok(Math.abs(geometry.gaps[i].tagWidth-125.8093*scale)<.1);}assert.ok(Math.abs(geometry.first-(58+216*scale))<1);}
  console.log(width,geometry);
  if(width===1440||width===390)await page.locator('#work').screenshot({path:path.join(root,'outputs/new-headings-'+width+'.png'),style:'.site-header,.skip{visibility:hidden}'});
  if(width===1440)for(const id of ['game-live','worldbook'])await page.locator('#work-group-'+id+' .business-header').screenshot({path:path.join(root,'outputs/new-heading-'+id+'.png')});
 }
 assert.deepEqual(errors,[]);console.log('PASS new Figma copy/hierarchy, 12px/8px title and tag gaps, original margins, stable project bindings, desktop/mobile fit');
}finally{await browser.close();}
