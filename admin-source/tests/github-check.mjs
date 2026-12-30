import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {randomUUID,createHash} from 'node:crypto';
import ts from 'typescript';
async function moduleAt(path,imports={},globals={}){const source=await readFile(new URL(path,import.meta.url),'utf8');const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});const exports={};vm.runInNewContext(outputText,{exports,require:name=>{assert.ok(name in imports,'Unexpected import '+name);return imports[name];},Object,JSON,Date,Set,Response,URL,TextEncoder,TextDecoder,Uint8Array,atob,btoa,structuredClone,...globals});return exports;}
const projects=await moduleAt('../lib/projects.ts'),types=await moduleAt('../lib/profile-types.ts');
const grouping=await moduleAt('../lib/grouping.ts',{'./projects':projects});
const configLib=await moduleAt('../lib/config.ts',{'./projects':projects,'./profile-types':types,'./grouping':grouping});
const ids=Array.from(projects.PROJECTS,p=>p.id);const settings={revision:7,visibility:Object.fromEntries(ids.map(id=>[id,id!=='worldbook-growth'])),order:ids,updatedAt:'2026-12-20T00:00:00Z'};
let repo={schemaVersion:1,provider:'github',revision:1,updatedAt:'2026-12-20T00:00:00Z',default:structuredClone(settings),profiles:[]},live=structuredClone(repo),mode='',calls=[],writes=0;
const sha=()=>createHash('sha1').update(JSON.stringify(repo)).digest('hex');
const fetcher=async(url,options={})=>{calls.push({url,options});if(String(url).startsWith('https://api.github.com/')){
 assert.equal(new URL(url).hostname,'api.github.com');assert.equal(options.redirect,'error');assert.ok(options.headers.Authorization.startsWith('Bearer '));
 if(options.method==='GET'){if(mode==='badAuth')return Response.json({}, {status:401});return Response.json({type:'file',encoding:'base64',sha:sha(),size:1000,content:btoa(unescape(encodeURIComponent(JSON.stringify(repo))))});}
 const body=JSON.parse(options.body);if(mode==='conflict'||body.sha!==sha())return Response.json({}, {status:409});
 if(mode==='lostUncommitted'){mode='';throw new Error('network');}
 repo=JSON.parse(decodeURIComponent(escape(atob(body.content))));writes++;
 if(mode==='lostCommitted'){mode='';throw new Error('network');}
 return Response.json({commit:{sha:sha()}});
 }assert.ok(String(url).startsWith('/redbook-config.json?'));assert.equal(options.headers,undefined,'Public requests never receive credentials');return Response.json(live);};
const clients=await moduleAt('../src/github-client.ts',{'../lib/config':configLib},{fetch:fetcher});
const storage=new Map();const localStore={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
const device=await moduleAt('../src/device-credential.ts',{}, {localStorage:localStore});const api=await moduleAt('../src/github-api.ts',{'../lib/projects':projects,'../lib/profile-types':types,'../lib/config':configLib,'./github-client':clients,'./device-credential':device},{fetch:fetcher,crypto:{randomUUID},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}});
const put=(path,body)=>api.adminFetch(path,{method:'PUT',body:JSON.stringify(body)});const post=body=>api.adminFetch('/api/admin/profiles',{method:'POST',body:JSON.stringify(body)});
assert.deepEqual(await (await api.adminFetch('/api/admin/settings')).json(),settings);
assert.equal((await put('/api/admin/settings',settings)).status,401);
mode='badAuth';await assert.rejects(()=>api.connect('local-test-only'));assert.equal(api.statusSnapshot().connected,false);mode='';
await api.connect('local-test-only');assert.equal(api.statusSnapshot().connected,true);
let r=await put('/api/admin/settings',{...settings,visibility:{...settings.visibility,'ai-game':false},order:[...ids].reverse()});assert.equal(r.status,200);const main=await r.json();assert.equal(main.revision,8);assert.equal(repo.revision,2);assert.equal(api.statusSnapshot().phase,'syncing');
assert.equal((await put('/api/admin/settings',settings)).status,409);
assert.equal((await put('/api/admin/settings',{...main,order:[]})).status,400);
r=await post({name:'Private audience label'});assert.equal(r.status,201);let a=await r.json();assert.deepEqual(a.visibility,main.visibility);assert.deepEqual(a.order,main.order);assert.equal(a.name,'Private audience label');assert.ok(!JSON.stringify(repo).includes('Private audience label'));
r=await post({name:'Other private label',sourceId:a.id});assert.equal(r.status,201);let b=await r.json();assert.notEqual(a.token,b.token);
r=await put('/api/admin/profiles/'+a.id,{...a,name:'Renamed private label',enabled:false,visibility:Object.fromEntries(ids.map(id=>[id,id==='worldbook-growth'])),order:ids});assert.equal(r.status,200);a=await r.json();assert.equal(a.revision,2);assert.equal(a.enabled,false);assert.deepEqual(repo.default,main);assert.deepEqual(repo.profiles.find(p=>p.id===b.id).visibility,b.visibility);assert.ok(!JSON.stringify(repo).includes('Renamed private label'));
assert.equal((await put('/api/admin/profiles/'+a.id,{...a,revision:1})).status,409);
assert.equal((await post({name:'x',sourceId:randomUUID()})).status,404);
mode='conflict';assert.equal((await put('/api/admin/settings',main)).status,409);mode='';
mode='lostCommitted';const before=repo.profiles.length;r=await post({name:'Recovered create'});assert.equal(r.status,201);assert.equal(repo.profiles.length,before+1,'Lost response does not duplicate profile');
mode='lostUncommitted';r=await post({name:'Retry stable create'});assert.equal(r.status,502);r=await post({name:'Retry stable create'});assert.equal(r.status,201);assert.equal(repo.profiles.length,before+2);
live=structuredClone(repo);await api.checkSync();assert.equal(api.statusSnapshot().phase,'synced');
await api.setProvider('gpt');assert.equal(repo.provider,'gpt');assert.equal(api.statusSnapshot().phase,'syncing');await api.setProvider('github');assert.equal(repo.provider,'github');
const backup=JSON.parse(await api.exportBackup());assert.ok(backup.labels[a.id]);assert.ok(!JSON.stringify(backup).includes('local-test-only'));
await api.importConfig(backup);assert.equal(repo.provider,'github');assert.ok(repo.profiles.some(p=>p.token===a.token));
for(const [k,v] of storage)assert.ok(!k.toLowerCase().includes('token')&&!v.includes('local-test-only'),'Credential must not persist');
assert.ok(calls.filter(c=>c.options.headers?.Authorization).every(c=>c.url.startsWith('https://api.github.com/')));
api.disconnect();assert.equal(api.statusSnapshot().connected,false);assert.equal((await put('/api/admin/settings',repo.default)).status,401);
assert.equal((await api.adminFetch('/api/admin/analytics')).status,404);
for(const bad of [{...repo,provider:'other'},{...repo,profiles:[{...repo.profiles[0],name:'secret'}]},{...repo,profiles:[repo.profiles[0],repo.profiles[0]]},{...repo,default:{...main,visibility:{}}}])assert.throws(()=>configLib.validateConfig(bad));
console.log('PASS GitHub auth, SHA conflicts, validation, isolated profiles/main, private local labels, no credential persistence/leak, lost-response recovery, syncing, backups and explicit reversible provider switch; writes='+writes);
const oldIds=ids.filter(id=>!['worldbook-growth','douyin-esports','ai-editor'].includes(id));
const oldSettings={...settings,visibility:Object.fromEntries(oldIds.map(id=>[id,id!=='ai-review'])),order:[...oldIds].reverse()};
const oldProfile={...oldSettings,id:randomUUID(),token:randomUUID().replaceAll('-',''),enabled:true,createdAt:settings.updatedAt};
const oldConfig={...repo,default:oldSettings,profiles:[oldProfile]};
const beforeMigration=JSON.stringify(oldConfig);
const expanded=configLib.validateConfig(oldConfig);
assert.equal(JSON.stringify(oldConfig),beforeMigration,'Reading does not mutate persisted settings');
assert.equal(expanded.default.visibility['douyin-esports'],true);
assert.equal(expanded.default.visibility['worldbook-growth'],false);
assert.equal(expanded.profiles[0].visibility['douyin-esports'],false);
assert.equal(expanded.profiles[0].visibility['worldbook-growth'],false);
assert.equal(expanded.profiles[0].token,oldProfile.token);
assert.equal(expanded.default.revision,oldSettings.revision);
assert.deepEqual(Array.from(expanded.default.order.slice(0,oldIds.length)),oldSettings.order);
assert.equal(expanded.default.visibility['ai-review'],false);
repo=oldConfig;live=structuredClone(oldConfig);await api.connect('local-test-only');
const loaded=await (await api.adminFetch('/api/admin/settings')).json();
assert.equal(loaded.order.length,8);
assert.equal(loaded.visibility['ai-editor'],false);
assert.equal(expanded.profiles[0].visibility['ai-editor'],false);
const savedNew=await put('/api/admin/settings',{...loaded,visibility:{...loaded.visibility,'douyin-esports':false},order:['douyin-esports',...loaded.order.filter(id=>id!=='douyin-esports')]});
assert.equal(savedNew.status,200);assert.equal(repo.default.visibility['douyin-esports'],false);assert.equal(repo.default.order[0],'douyin-esports');
assert.equal(repo.profiles[0].token,oldProfile.token);assert.equal(repo.profiles[0].visibility['douyin-esports'],false);
api.disconnect();
console.log('PASS legacy main/profile expansion, new project toggle and sorting, unchanged tokens/revisions, and no automatic configuration writes');

// Model native fetch and extension wrappers that reject a non-Window receiver.
async function receiverFetch(...args){assert.equal(this.fetch,receiverFetch,'fetch must retain global receiver');return fetcher(...args);}
const receiverClients=await moduleAt('../src/github-client.ts',{'../lib/config':configLib},{fetch:receiverFetch});
const nativeClient=new receiverClients.GitHubClient();
await nativeClient.connect('local-test-only');
assert.equal(nativeClient.connected,true);
await nativeClient.read();
let file=await nativeClient.read();
await nativeClient.write(file,{...file.config,revision:file.config.revision+1});
nativeClient.disconnect();
const failedClients=await moduleAt('../src/github-client.ts',{'../lib/config':configLib},{fetch:function(){throw new TypeError('Failed to fetch');}});
await assert.rejects(()=>new failedClients.GitHubClient().connect('local-test-only'),/尚未修改仓库/);
console.log('PASS default transport preserves native/extension fetch receiver for connection, read and write; failed GET never claims saved state');

await api.connect('local-test-only',true);assert.ok(storage.has(device.DEVICE_KEY));
assert.equal(device.rememberedToken(localStore),'local-test-only');
assert.ok(!String(await api.exportBackup()).includes('local-test-only'));
api.disconnect();assert.ok(!storage.has(device.DEVICE_KEY));
const mem=new Map(),store={getItem:k=>mem.get(k)||null,setItem:(k,v)=>mem.set(k,v),removeItem:k=>mem.delete(k)};
device.rememberToken('test-only',store);assert.equal(device.rememberedToken(store),'test-only');assert.deepEqual(JSON.parse(mem.get(device.DEVICE_KEY)),{version:2,token:'test-only'});
mem.set(device.DEVICE_KEY,JSON.stringify({version:1,token:'test-only',expiresAt:1}));assert.equal(device.rememberedToken(store),'test-only');
mem.set(device.DEVICE_KEY,JSON.stringify({version:99,token:'test-only'}));assert.equal(device.rememberedToken(store),null);assert.equal(mem.size,0);
device.rememberToken('test-only',store);device.forgetToken(store);assert.equal(mem.size,0);
const broken={getItem:()=>{throw Error();},setItem:()=>{throw Error();},removeItem:()=>{throw Error();}};assert.equal(device.rememberedToken(broken),null);
console.log('PASS optional device persistence, no local expiry, legacy remembered-device compatibility, default non-persistence, forget/disconnect and backup excludes credentials');
async function restored(modeValue){const saved=new Map(),local={getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)};const d=await moduleAt('../src/device-credential.ts',{}, {localStorage:local});d.rememberToken('local-test-only',local);const a=await moduleAt('../src/github-api.ts',{'../lib/projects':projects,'../lib/profile-types':types,'../lib/config':configLib,'./github-client':clients,'./device-credential':d},{fetch:fetcher,crypto:{randomUUID},localStorage:local});mode=modeValue;const ok=await a.restoreDevice();mode='';return {ok,a,saved};}
let restoredResult=await restored('');assert.equal(restoredResult.ok,true);assert.equal(restoredResult.a.statusSnapshot().connected,true);assert.ok(restoredResult.saved.size);
restoredResult=await restored('badAuth');assert.equal(restoredResult.ok,false);assert.equal(restoredResult.saved.size,0);
console.log('PASS auto-connect remembered device and invalid token removal');

// Grouping is additive: legacy configuration and backups keep their visibility/order/tokens.
const layout=structuredClone(grouping.DEFAULT_GROUPING);layout.order.reverse();layout.projects['momoyu-ugc']='design';
assert.equal(grouping.validGrouping(layout),true);assert.equal(grouping.validGrouping({...layout,order:['design']}),false);
assert.equal(grouping.validGrouping({...layout,projects:{...layout.projects,'ai-game':'unknown'}}),false);
assert.deepEqual(Array.from(grouping.moveWithinGroup(ids,grouping.DEFAULT_GROUPING,'dual-screen',1)).filter(id=>grouping.DEFAULT_GROUPING.projects[id]==='game-live'),['douyin-esports','dual-screen']);
mode='';repo=structuredClone(configLib.validateConfig(oldConfig));live=structuredClone(repo);await api.connect('local-test-only');
const beforeGrouping=structuredClone(repo);let groupedResponse=await put('/api/admin/settings',{...repo.default,grouping:layout});assert.equal(groupedResponse.status,200);
assert.deepEqual(repo.default.grouping,layout);assert.deepEqual(repo.default.visibility,beforeGrouping.default.visibility);assert.deepEqual(repo.default.order,beforeGrouping.default.order);assert.deepEqual(repo.profiles,beforeGrouping.profiles);
const groupedMain=structuredClone(repo.default);const oldEditor={...groupedMain};delete oldEditor.grouping;assert.equal((await put('/api/admin/settings',oldEditor)).status,200);assert.deepEqual(repo.default.grouping,layout,'Old clients preserve existing grouping');
groupedResponse=await post({name:'Grouped audience'});const groupedProfile=await groupedResponse.json();assert.deepEqual(groupedProfile.grouping,layout);
const independent=structuredClone(grouping.DEFAULT_GROUPING);assert.equal((await put('/api/admin/profiles/'+groupedProfile.id,{...groupedProfile,grouping:independent})).status,200);assert.deepEqual(repo.default.grouping,layout);assert.deepEqual(repo.profiles.find(p=>p.id===groupedProfile.id).grouping,independent);
assert.equal((await put('/api/admin/settings',{...repo.default,grouping:{...layout,order:[]}})).status,400);
const groupedBackup=JSON.parse(await api.exportBackup());assert.deepEqual(groupedBackup.config.default.grouping,layout);await api.importConfig(groupedBackup);assert.deepEqual(repo.default.grouping,layout);api.disconnect();
console.log('PASS additive grouping, independent profiles, legacy client preservation, group-only project moves, validation and backup restore');
