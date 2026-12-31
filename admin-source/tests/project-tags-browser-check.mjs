import assert from 'node:assert/strict';
import path from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.BASE_URL||'http://127.0.0.1:8137';
const token='a'.repeat(32);
const tags={'ai-game':'游戏设计','ai-editor':'AI Native','worldbook-growth':'WEB设计'};
const ids=Object.keys(tags);
const rest=['dual-screen','douyin-esports','ai-review','spring-gala','momoyu-ugc'];
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
try {
 const page=await browser.newPage(), errors=[];
 let config,revision=0;
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/redbook-config.json?*',r=>r.fulfill({json:config}));
 const group=page.locator('#work-group-worldbook');
 for(const width of [1440,1200,1024,390,320]){
  await page.setViewportSize({width,height:1000});
  for(const shared of [false,true])for(const mask of [7,6,5,4,3,2,1,0]){
   const shown=ids.filter((_,i)=>mask & (1<<i));
   const mainOrder=mask===7 && width===1440 ? ids : [...ids].reverse();
   const order=shared?[ids[2],ids[0],ids[1]]:mainOrder;
   const visibility=Object.fromEntries([...ids,...rest].map(id=>[id,rest.includes(id)||shown.includes(id)]));
   const settings={revision:++revision,visibility,order:[...order,...rest],updatedAt:null};
   config={schemaVersion:1,provider:'github',revision,default:{...settings,order:[...mainOrder,...rest]},profiles:[{...settings,token,enabled:true}]};
   await page.goto(base+'/?case='+revision+(shared?'&view='+token:'')+'#work',{waitUntil:'domcontentloaded'});
   if(shared)await page.waitForFunction(()=>!document.documentElement.classList.contains('redbook-share-pending'));
   else await page.waitForFunction(rev=>JSON.parse(localStorage.getItem('redbook-visibility-github-v1'))?.revision===rev,revision);
   await page.evaluate(()=>document.fonts.ready);
   const expected=order.filter(id=>shown.includes(id));
   assert.deepEqual(await group.locator('.project:visible').evaluateAll(nodes=>nodes.map(n=>n.id.slice(8))),expected);
   assert.deepEqual(await group.locator('.business-tag:visible').allTextContents(),expected.map(id=>tags[id]));
   assert.equal(await group.isVisible(),!!expected.length);
   assert.equal(await group.locator('.business-name').textContent(),'抖音世界书AI生成式游戏主设计师');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   if(mask===7){
    const boxes=await group.locator('.business-tag-paper').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON()));
    assert.ok(Math.abs((boxes[2].left-boxes[1].right)-(boxes[1].left-boxes[0].right))<0.1);
    assert.equal(await group.locator('.business-tag.blue').getAttribute('data-redbook-project'),'worldbook-growth');
    if(process.env.CAPTURE_DIR)await group.locator('.business-header').screenshot({path:path.join(process.env.CAPTURE_DIR,'tags-'+width+'-'+shared+'.png'),style:'.site-header,.skip{visibility:hidden}'});
   }
  }
  console.log('PASS',width,'main/share order and visibility');
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
