import assert from 'node:assert/strict';import vm from 'node:vm';import {readFile} from 'node:fs/promises';
const code=await readFile(new URL('../integration/redbook-runtime.js',import.meta.url),'utf8');const ids=['dual-screen','ai-game','ai-review','spring-gala','momoyu-ugc','worldbook-growth','douyin-esports','ai-editor'];
const token='0123456789abcdef0123456789abcdef';
function node(href){return {hidden:false,href,attributes:{href},setAttribute(k,v){this.attributes[k]=v;if(k==='href')this.href=v;},getAttribute(k){return this.attributes[k];},toggleAttribute(k,v){this.hidden=v;}};}
const settings=(shown=ids,order=ids)=>({revision:1,visibility:Object.fromEntries(ids.map(id=>[id,shown.includes(id)])),order,updatedAt:null});
async function run({share,query,path='/',provider='github',shown=ids,order=ids,fail=false,disabled=false,preview=false,dnt=false,cached,duplicate=false}={}){
 const tags=Object.fromEntries(['ai-game','worldbook-growth','ai-editor'].map(id=>{const tag=node();tag.attributes['data-redbook-project']=id;return [id,tag];}));
 const cards=Object.fromEntries(ids.map(id=>[id,node()])),work=node(),shortcut=node(),nav=node(),slide=node(),classes=new Set(),sent=[],events={},storage=new Map(),links=['/','/resume.html','/work/ai-game.html','#work','/privacy.html','/website/','/edition-3/','https://outside.example/'].map(node),messages=[];
 if(cached)storage.set('redbook-visibility-github-v1',JSON.stringify(cached));const container={children:ids.map(id=>cards[id]),appendCount:0,appendChild(n){this.children=this.children.filter(x=>x!==n);this.children.push(n);this.appendCount++;}};container.children.forEach(n=>n.parentElement=container);
 const main={prepend:n=>messages.push(n)};const doc={body:main,head:{append(){}},hidden:false,referrer:'',documentElement:{classList:{add:x=>classes.add(x),remove:x=>classes.delete(x)}},createElement:()=>node(),getElementById:id=>id==='work'?work:cards[id.replace('project-','')],querySelector:s=>s==='.projects'?container:s==='main'?main:null,querySelectorAll:s=>s==='.business-tag[data-redbook-project]'?Object.values(tags):s==='a[href]'?links:s.includes('ai-game')?[shortcut]:s.includes('.work-slide')?[nav,slide]:[],addEventListener:(k,fn)=>{events[k]=fn;}};
 const win={addEventListener:(k,fn)=>{events[k]=fn;}};win.self=win;win.top=win;
 const search=query??((share!==undefined?'?view='+share:'')+(preview?(share!==undefined?'&':'?')+'admin_preview=1':''));const config={schemaVersion:1,provider,revision:1,default:settings(),profiles:[{...settings(shown,order),token,enabled:!disabled}]};if(duplicate)config.profiles.push({...config.profiles[0]});
 const response={config,fail};const context={document:doc,window:win,location:{pathname:path,hostname:'yuki52.com',origin:'https://yuki52.com',href:'https://yuki52.com'+path+search,search},navigator:{doNotTrack:dnt?'1':'0'},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},AbortController,URL,URLSearchParams,Element:class{},crypto:{randomUUID:()=>crypto.randomUUID()},setTimeout:()=>1,clearTimeout(){},setInterval:fn=>{events.poll=fn;},fetch:async(url,options)=>{sent.push({url,options});if(String(url).startsWith('/redbook-config.json')){if(response.fail)throw new Error('offline');return {ok:true,json:async()=>response.config};}if(String(url).includes('/api/visibility'))return {ok:true,status:200,json:async()=>settings(shown,order)};return {ok:true};}};
 vm.runInNewContext(code,context);await new Promise(r=>setImmediate(r));return {tags,cards,work,shortcut,nav,slide,classes,sent,storage,container,events,links,messages,response};
}
let r=await run();assert.equal(r.sent.length,1);assert.ok(r.sent[0].url.startsWith('/redbook-config.json'));assert.ok(r.sent.every(c=>!c.url.includes('chatgpt.site')));
r=await run({share:token,shown:['worldbook-growth'],order:[...ids].reverse(),cached:settings()});assert.equal(r.cards['worldbook-growth'].hidden,false);assert.equal(r.cards['ai-game'].hidden,true);assert.deepEqual(r.container.children,[...ids].reverse().map(id=>r.cards[id]));assert.deepEqual(JSON.parse(r.storage.get('redbook-visibility-github-v1')),settings());assert.equal(r.sent.length,1);
for(let i=0;i<5;i++)assert.equal(new URL(r.links[i].href,'https://yuki52.com').searchParams.get('view'),token);assert.deepEqual(r.links.slice(5).map(l=>l.href),['/website/','/edition-3/','https://outside.example/']);const moves=r.container.appendCount;r.events.poll();await new Promise(r=>setImmediate(r));assert.equal(r.container.appendCount,moves);
r.response.config.profiles[0].enabled=false;r.events.poll();await new Promise(r=>setImmediate(r));assert.ok(r.work.hidden&&r.nav.hidden&&r.slide.hidden);assert.equal(r.sent.filter(c=>c.url.includes('chatgpt.site')).length,0);
for(const options of [{share:token,disabled:true},{share:token,fail:true},{share:token,duplicate:true},{share:token,order:[]},{share:'a'.repeat(32)}]){r=await run(options);assert.ok(r.work.hidden);assert.equal(r.sent.filter(c=>c.url.includes('chatgpt.site')).length,0);assert.ok(r.messages[0].textContent);}
for(const query of ['?view=','?view=bad','?view='+token+'&view='+token]){r=await run({query});assert.ok(r.work.hidden);assert.equal(r.sent.length,0);}
r=await run({share:token,shown:[]});assert.ok(r.work.hidden);assert.match(r.messages[0].textContent,/暂未展示/);
r=await run({share:token,path:'/work/worldbook-growth.html',fail:true});assert.match(r.messages[0].textContent,/分享内容暂时无法载入/);assert.equal(r.work.hidden,false);
r=await run({provider:'gpt',share:token,shown:['ai-game']});assert.equal(r.cards['ai-game'].hidden,false);assert.equal(r.sent.filter(c=>c.url.includes('/api/visibility')).length,1);assert.equal(r.sent.filter(c=>c.url.includes('/api/collect')).length,1);
for(const options of [{preview:true},{dnt:true}]){r=await run({provider:'gpt',share:token,...options});assert.equal(r.sent.filter(c=>c.url.includes('/api/collect')).length,0);}
for(const path of ['/website/','/edition-3/']){r=await run({path});assert.equal(r.sent.length,0);}
console.log('PASS same-origin GitHub data and zero external analytics, profile visibility/order, cache isolation, URL propagation, revoked/invalid/offline/empty shares, current detail wording, no DOM churn, other-edition scope and explicit GPT rollback');

// Header labels track stable project IDs in both main and independent share views.
r=await run();assert.equal(r.tags['ai-game'].hidden,false);assert.equal(r.tags['worldbook-growth'].hidden,false);
r.response.config.default.visibility['worldbook-growth']=false;r.events.poll();await new Promise(r=>setImmediate(r));assert.equal(r.tags['ai-game'].hidden,false);assert.equal(r.tags['worldbook-growth'].hidden,true);
r.response.config.default.visibility['ai-game']=false;r.response.config.default.visibility['worldbook-growth']=true;r.response.config.default.order=[...ids].reverse();r.events.poll();await new Promise(r=>setImmediate(r));assert.equal(r.tags['ai-game'].hidden,true);assert.equal(r.tags['worldbook-growth'].hidden,false);
delete r.response.config.default.visibility['worldbook-growth'];r.events.poll();await new Promise(r=>setImmediate(r));assert.equal(r.tags['worldbook-growth'].hidden,true,'Legacy missing growth visibility is hidden');
for(const shown of [[],['ai-game'],['worldbook-growth'],['ai-game','worldbook-growth']]){r=await run({share:token,shown,order:[...ids].reverse()});for(const id of ['ai-game','worldbook-growth'])assert.equal(r.tags[id].hidden,!shown.includes(id));}
for(const options of [{share:token,fail:true},{share:token,disabled:true},{share:'invalid'}]){r=await run(options);assert.ok(r.tags['ai-game'].hidden&&r.tags['worldbook-growth'].hidden);}
r=await run({share:token,shown:['ai-game']});r.response.config.profiles[0].visibility['ai-game']=false;r.response.config.profiles[0].visibility['worldbook-growth']=true;r.events.poll();await new Promise(r=>setImmediate(r));assert.equal(r.tags['ai-game'].hidden,true);assert.equal(r.tags['worldbook-growth'].hidden,false);
console.log('PASS project-bound header tags, main/share/legacy visibility, polling changes, sorting independence and revoked/unavailable shares');

for(const share of [undefined,token]){
 const x=await run({share});
 const settings=share?x.response.config.profiles[0]:x.response.config.default;
 for(const enabled of [undefined,true,false]){
  if(enabled===undefined)delete settings.visibility['ai-editor'];else settings.visibility['ai-editor']=enabled;
  x.events.poll();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(x.cards['ai-editor'].hidden,enabled!==true);assert.equal(x.tags['ai-editor'].hidden,enabled!==true);
 }
}
console.log('PASS AI editor hidden by default, enable and hide in main and share');
