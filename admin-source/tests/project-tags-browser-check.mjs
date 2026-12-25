import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(import.meta.dirname,'../..'),original=JSON.parse(await readFile(path.join(root,'redbook-config.json'),'utf8'));
const token='a'.repeat(32);let config,caseNumber=0;
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
try{
 const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('**/redbook-config.json?*',r=>r.fulfill({json:config}));
 for(const width of [1440,1200,1024,390]){
  await page.setViewportSize({width,height:1000});
  for(const shared of [false,true])for(const shown of [[],['ai-game'],['worldbook-growth'],['ai-game','worldbook-growth']]){
   const visibility={...original.default.visibility,'ai-game':shown.includes('ai-game'),'worldbook-growth':shown.includes('worldbook-growth')};
   const settings={...original.default,visibility,order:[...original.default.order].reverse()};config={...original,default:settings,profiles:[{...settings,token,enabled:true}]};
   await page.goto('http://127.0.0.1:8137/?case='+(caseNumber++)+(shared?'&view='+token:'')+'#work');
   if(shared)await page.waitForFunction(()=>!document.documentElement.classList.contains('redbook-share-pending')&&!document.documentElement.classList.contains('redbook-visibility-pending'));
   else await page.waitForFunction(value=>JSON.stringify(JSON.parse(localStorage.getItem('redbook-visibility-github-v1')))===JSON.stringify(value),settings);
   for(const id of ['ai-game','worldbook-growth'])assert.equal(await page.locator('.business-tag[data-redbook-project="'+id+'"]:visible').count(),shown.includes(id)?1:0,JSON.stringify({width,shared,shown,id}));
   assert.equal(await page.locator('#work-group-worldbook:visible').count(),shown.length?1:0);
   assert.equal(await page.locator('#work-group-game-live .business-role h3').textContent(),'代表项目');
   assert.equal(await page.locator('#work-group-game-live .business-name').textContent(),'抖音游戏直播玩法业务主设计师');
   assert.equal(await page.locator('#work-group-worldbook .business-name').textContent(),'抖音世界书AI卡牌游戏主设计师');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'No overflow with the longer role title');
   if(width===1200&&!shared&&shown.length===1&&shown[0]==='ai-game')await page.locator('#work').screenshot({path:path.join(root,'outputs/project-tags-one-visible.png'),style:'.site-header,.skip{visibility:hidden}'});
  }
 }
 assert.deepEqual(errors,[]);console.log('PASS main/share tag visibility at 1440/1200/1024/mobile, all four visibility combinations, sorting independence, empty groups and longer title without overflow');
}finally{await browser.close();}
