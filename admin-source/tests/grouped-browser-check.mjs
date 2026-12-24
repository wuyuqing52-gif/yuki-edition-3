import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(import.meta.dirname,'../..');
const original=JSON.parse(await readFile(path.join(root,'redbook-config.json'),'utf8'));
let repo=structuredClone(original),publicConfig=repo;
const ids=Object.keys(repo.default.visibility),order=['douyin-esports','dual-screen','ai-game','worldbook-growth','ai-review','spring-gala','momoyu-ugc'];
const grouping={order:['game-live','worldbook','design','other'],projects:{'dual-screen':'game-live','douyin-esports':'game-live','ai-game':'worldbook','worldbook-growth':'worldbook','ai-review':'design','spring-gala':'design','momoyu-ugc':'other'}};
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:1100}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.route('**/redbook-config.json?*',route=>route.fulfill({json:publicConfig}));
await page.route('https://api.github.com/**',async route=>{
 if(route.request().method()==='PUT'){const body=route.request().postDataJSON();repo=JSON.parse(Buffer.from(body.content,'base64').toString());publicConfig=repo;await route.fulfill({json:{commit:{sha:'b'.repeat(40)}}});}
 else await route.fulfill({json:{type:'file',encoding:'base64',sha:'a'.repeat(40),size:JSON.stringify(repo).length,content:Buffer.from(JSON.stringify(repo)).toString('base64')}});
});
await page.route('https://yuki52.com/assets/**',async route=>{try{await route.fulfill({body:await readFile(path.join(root,new URL(route.request().url()).pathname))});}catch{await route.abort();}});
async function home(){await page.goto('http://127.0.0.1:8137/#work');await page.waitForFunction(value=>JSON.stringify(JSON.parse(localStorage.getItem('redbook-visibility-github-v1')))===JSON.stringify(value),publicConfig.default);await page.evaluate(()=>document.fonts.ready);}
// Design preview only: never changes repository visibility or order.
publicConfig={...repo,default:{...repo.default,order,visibility:Object.fromEntries(ids.map(id=>[id,id!=='momoyu-ugc']))}};
await home();await page.locator('#work').screenshot({style:'.site-header,.skip{visibility:hidden}',path:path.join(root,'outputs/grouped-home-desktop.png')});
const geometry=await page.locator('#work .group-cover').evaluateAll(images=>images.map(i=>({src:i.getAttribute('src'),loaded:i.complete&&i.naturalWidth>0,ratio:i.clientWidth/i.clientHeight})));
assert.ok(geometry.every(g=>g.loaded&&Math.abs(g.ratio-560/315)<.02));
assert.equal(await page.locator('.work-group:visible').count(),3);
await page.setViewportSize({width:390,height:844});await page.locator('#work').scrollIntoViewIfNeeded();await page.locator('#work').screenshot({style:'.site-header,.skip{visibility:hidden}',path:path.join(root,'outputs/grouped-home-mobile.png')});
assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
// Actual legacy config: grouping is read-only fallback, existing visibility and group-relative order retained.
publicConfig=repo;await page.setViewportSize({width:1440,height:1100});await home();
assert.deepEqual(await page.locator('#group-projects-game-live .project').evaluateAll(nodes=>nodes.map(n=>n.id)),['project-dual-screen','project-douyin-esports']);
assert.equal(await page.locator('#project-momoyu-ugc:visible').count(),0);assert.equal(await page.locator('#project-worldbook-growth:visible').count(),0);
// Modified grouping and empty-group removal, with no repeated DOM reordering after polling.
publicConfig={...repo,default:{...repo.default,grouping:{...grouping,order:['design','worldbook','game-live','other'],projects:{...grouping.projects,'dual-screen':'design'}},visibility:Object.fromEntries(ids.map(id=>[id,['dual-screen','ai-review'].includes(id)]))}};await home();
assert.deepEqual(await page.locator('.work-group:visible').evaluateAll(nodes=>nodes.map(n=>n.id)),['work-group-design']);
assert.equal(await page.locator('#project-dual-screen').evaluate(n=>n.parentElement.id),'group-projects-design');
// Independent share grouping, revoked/invalid shares never fall back to main.
const shareToken='0123456789abcdef0123456789abcdef';
publicConfig={...repo,profiles:[{...repo.default,token:shareToken,enabled:true,grouping:{...grouping,order:['design','game-live','worldbook','other']},visibility:Object.fromEntries(ids.map(id=>[id,id==='ai-review']))}]};
await page.goto('http://127.0.0.1:8137/?view='+shareToken+'#work');await page.waitForFunction(()=>!document.documentElement.classList.contains('redbook-share-pending'));
assert.deepEqual(await page.locator('.work-group:visible').evaluateAll(nodes=>nodes.map(n=>n.id)),['work-group-design']);
assert.ok(await page.locator('#project-ai-review a').getAttribute('href').then(href=>href.includes('view='+shareToken)));
publicConfig.profiles[0].enabled=false;await page.reload();await page.waitForFunction(()=>!document.documentElement.classList.contains('redbook-share-pending'));assert.equal(await page.locator('.work-group:visible').count(),0);
publicConfig.profiles[0].enabled=true;publicConfig.profiles[0].grouping={order:[],projects:{}};await page.reload();await page.waitForFunction(()=>!document.documentElement.classList.contains('redbook-share-pending'));assert.equal(await page.locator('.work-group:visible').count(),0);
// Admin: no real token, no external write. Exercising main and profile isolation.
repo=structuredClone(original);publicConfig=repo;await page.goto('http://127.0.0.1:8137/admin/');
await page.getByRole('button',{name:'连接 GitHub',exact:true}).first().click();await page.locator('input[type=password]').fill('local-test-only');await page.getByRole('button',{name:'连接',exact:true}).click();
await page.waitForFunction(()=>!document.querySelector('.connection-overlay')&&document.querySelectorAll('.editor-group').length===4&&[...document.querySelectorAll('.order-button')].some(b=>!b.disabled)&&document.querySelector('.save-bar strong')?.textContent==='所有更改已保存');
await page.locator('.project-editor').screenshot({style:'.save-bar{position:static}',path:path.join(root,'outputs/grouped-admin-desktop.png')}).catch(()=>page.locator('.project-editor').screenshot({path:path.join(root,'outputs/grouped-admin-desktop.png')}));
const untouchedProfiles=structuredClone(repo.profiles),oldVisibility=structuredClone(repo.default.visibility),oldOrder=structuredClone(repo.default.order);
await page.getByRole('button',{name:'上移抖音游戏赛事能力建设',exact:true}).click();
await page.getByRole('button',{name:'上移分组团队提效与视觉设计',exact:true}).click();
await page.getByLabel('摸摸鱼 UGC 视频专项所属分组').selectOption('design');
assert.deepEqual(repo.default.order,oldOrder,'Unsaved draft does not write');
await page.getByRole('button',{name:'保存更改',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.save-bar strong')?.textContent==='所有更改已保存');
assert.deepEqual(repo.default.visibility,oldVisibility);assert.deepEqual(repo.profiles,untouchedProfiles);assert.deepEqual(repo.default.grouping.order,['game-live','design','worldbook','other']);assert.equal(repo.default.grouping.projects['momoyu-ugc'],'design');assert.ok(repo.default.order.indexOf('douyin-esports')<repo.default.order.indexOf('dual-screen'));
// Native drag within group, group drag, cross-group drag, then undo (no repository write).
await page.locator('.editor-group').evaluateAll(nodes=>nodes.forEach(n=>n.open=false));
const groupHeaders=page.locator('.editor-group-heading');await groupHeaders.filter({hasText:'抖音世界书'}).dragTo(groupHeaders.filter({hasText:'抖音游戏直播'}),{sourcePosition:{x:80,y:20},targetPosition:{x:80,y:20}});
await page.waitForFunction(()=>document.querySelector('.editor-group-heading strong')?.textContent==='抖音世界书');
assert.equal(await page.locator('.editor-group-heading strong').first().textContent(),'抖音世界书');
await page.locator('.editor-group').evaluateAll(nodes=>nodes.forEach(n=>n.open=n.querySelector('strong')?.textContent==='抖音游戏直播'));
await page.locator('.project-editor').scrollIntoViewIfNeeded();
const row=page.locator('.project-row').filter({has:page.getByRole('heading',{name:'游戏直播间双屏探索',exact:true})});await row.dragTo(page.locator('.editor-group-heading').filter({hasText:'抖音世界书'}),{sourcePosition:{x:12,y:25},targetPosition:{x:80,y:20}});
await page.waitForFunction(()=>[...document.querySelectorAll('.project-row')].find(n=>n.textContent.includes('游戏直播间双屏探索'))?.querySelector('select')?.value==='worldbook');
assert.equal(await page.getByLabel('游戏直播间双屏探索所属分组').inputValue(),'worldbook');await page.getByRole('button',{name:'撤销更改',exact:true}).click();assert.equal(await page.getByLabel('游戏直播间双屏探索所属分组').inputValue(),'game-live');await page.locator('.editor-group').evaluateAll(nodes=>nodes.forEach(n=>n.open=true));
await page.setViewportSize({width:390,height:844});await page.locator('.project-editor').screenshot({style:'.save-bar{position:static}',path:path.join(root,'outputs/grouped-admin-mobile.png')});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
assert.ok(await page.locator('.project-row').evaluateAll(rows=>rows.every(row=>{const controls=row.querySelector('.order-controls'),visibility=row.querySelector('.visibility-control');if(!controls||!visibility)return true;return controls.getBoundingClientRect().right<=visibility.getBoundingClientRect().left;})),'Mobile sorting and visibility controls do not overlap');
assert.deepEqual(errors,[]);await browser.close();console.log('PASS desktop/mobile design assets and geometry, legacy order/visibility, dynamic groups/empty groups, admin sorting/assignment/native drag/undo, no real credentials or writes');
