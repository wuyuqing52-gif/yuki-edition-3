import {PROJECTS,type Settings} from '../lib/projects';
import {validProfileId,validProfileName,type DisplayProfile} from '../lib/profile-types';
import {CONFIG_PATH,validateConfig,cleanConfig,validSettings,type SiteConfig,type PublicProfile} from '../lib/config';
import {ClientError,GitHubClient} from './github-client';
import {rememberedToken,rememberToken,forgetToken} from './device-credential';
const client=new GitHubClient();
type Status={connected:boolean;phase:'idle'|'syncing'|'synced'|'uncertain';revision:number;commit:string;message:string};
let status:Status={connected:false,phase:'idle',revision:0,commit:'',message:'尚未连接 GitHub，可查看当前已发布配置。'};
let last:SiteConfig|null=null;let busy=false;let labels:Record<string,string>={};
try{const v=JSON.parse(localStorage.getItem('redbook-profile-labels')||'{}');if(v&&typeof v==='object'&&!Array.isArray(v))labels=Object.fromEntries(Object.entries(v).filter(([id,name])=>validProfileId(id)&&validProfileName(name))) as Record<string,string>;}catch{}
const listeners=new Set<()=>void>();
export const subscribe=(listener:()=>void)=>{listeners.add(listener);return ()=>{listeners.delete(listener);};};
export const statusSnapshot=()=>status;
function update(patch:Partial<Status>){status={...status,...patch};listeners.forEach(fn=>fn());}
function label(id:string,name:string){labels[id]=name.trim();try{localStorage.setItem('redbook-profile-labels',JSON.stringify(labels));}catch{update({message:'配置已提交，但浏览器无法保存本机备注。请导出备份。'});}}
function display(p:PublicProfile,index=0):DisplayProfile{return {...p,name:labels[p.id]||`展示方案 ${index+1}`};}
export async function published(){const r=await fetch('/'+CONFIG_PATH+'?check='+Date.now(),{cache:'no-store',credentials:'omit'});if(!r.ok)throw new ClientError('暂时无法读取主站配置。');return validateConfig(await r.json());}
export async function checkSync(){try{const live=await published();if(!status.revision){last=live;update({revision:live.revision,phase:'synced',message:'已读取主站当前发布配置。连接 GitHub 后可保存修改。'});}else if(live.revision>=status.revision)update({phase:'synced',message:'最新配置已在主站同步。'});else update({phase:'syncing',message:'已提交到 GitHub，等待 Pages 自动同步。通常约 1–3 分钟，也可能更久。'});}catch{update({message:'暂时无法确认主站同步状态，可稍后重试。'});}}
async function read(){const config=client.connected?(await client.read()).config:await published();last=config;if(client.connected&&config.revision>status.revision){update({revision:config.revision,phase:'syncing'});void checkSync();}else if(!client.connected&&!status.revision)update({revision:config.revision,phase:'synced',message:'已读取主站当前发布配置。连接 GitHub 后可保存修改。'});return config;}
export async function connect(token:string,remember=false){const file=await client.connect(token);last=file.config;let message='已连接 GitHub。本次凭据仅在页面内存中，刷新后需重新连接。';try{if(remember){rememberToken(token);message='已连接 GitHub，并在此浏览器持续记住，不设本地期限。可随时忘记此设备。';}else forgetToken();}catch{message='已连接 GitHub，但本机存储不可用，未能记住设备；刷新后需重新连接。';}update({connected:true,revision:file.config.revision,phase:'syncing',message});void checkSync();}
export function disconnect(){client.disconnect();try{forgetToken();}catch{}update({connected:false,message:'已断开 GitHub，并清除本页和此设备保存的凭据。'});}
let restoreAttempt:Promise<boolean>|null=null;
export function restoreDevice():Promise<boolean>{if(restoreAttempt)return restoreAttempt;return restoreAttempt=(async()=>{const token=rememberedToken();if(!token)return false;update({message:'正在使用此设备保存的凭据连接 GitHub…'});try{const file=await client.connect(token);last=file.config;update({connected:true,revision:file.config.revision,phase:'syncing',message:'已自动连接 GitHub。凭据仅保存在当前浏览器，可随时忘记此设备。'});void checkSync();return true;}catch(e){if(e instanceof ClientError&&e.status===401){try{forgetToken();}catch{}update({message:'设备凭据已失效并清除，请重新连接 GitHub。'});}else update({message:'自动连接暂未成功，请检查网络或点击连接重试。设备凭据未更改。'});return false;}})();}
async function change(mutate:(config:SiteConfig)=>void){
 if(busy)throw new ClientError('另一个保存正在进行，请稍后重试。',409);
 busy=true;
 try{
  const file=await client.read();const data=structuredClone(file.config);mutate(data);data.revision++;data.updatedAt=new Date().toISOString();
  const saved=await client.write(file,data);last=saved.config;update({revision:saved.config.revision,commit:saved.commit,phase:'syncing',message:'配置已提交，等待 GitHub Pages 自动同步。'});void checkSync();return saved.config;
 }catch(e){if(e instanceof ClientError&&e.status===502)update({phase:'uncertain',message:'保存结果未知，请重新读取仓库确认。'});throw e;}finally{busy=false;}
}
let attemptedCreate:{key:string;profile:PublicProfile}|null=null;
export async function adminFetch(path:string,options:RequestInit={}):Promise<Response>{
 try{
  const method=options.method||'GET';let body:Record<string,unknown>={};
  if(method!=='GET'){try{body=JSON.parse(String(options.body));if(!body||typeof body!=='object'||Array.isArray(body))throw new Error();}catch{throw new ClientError('配置内容无效。',400);}}
  if(path==='/api/admin/settings'){
   if(method==='GET')return Response.json((await read()).default);
   if(method!=='PUT'||!validSettings({...body,updatedAt:null}))throw new ClientError('主站配置无效。',400);
   const result=await change(c=>{if(c.default.revision!==body.revision)throw new ClientError('主站已在其他页面更新，请重新载入。',409);c.default={revision:c.default.revision+1,visibility:body.visibility as Settings['visibility'],order:body.order as Settings['order'],...((body.grouping??c.default.grouping)?{grouping:structuredClone((body.grouping??c.default.grouping) as NonNullable<Settings['grouping']>)}:{}),updatedAt:new Date().toISOString()};});return Response.json(result.default);
  }
  if(path==='/api/admin/profiles'){
   if(method==='GET')return Response.json({profiles:(await read()).profiles.map(display)});
   if(method!=='POST'||!validProfileName(body.name)||(body.sourceId!==undefined&&!validProfileId(body.sourceId)))throw new ClientError('方案名称或复制来源无效。',400);
   const key=JSON.stringify([body.name,body.sourceId]);
   if(attemptedCreate?.key!==key)attemptedCreate={key,profile:{id:crypto.randomUUID(),token:crypto.randomUUID().replaceAll('-',''),enabled:true,revision:1,visibility:{} as Settings['visibility'],order:[],createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()}};
   const candidate=attemptedCreate.profile;
   const result=await change(c=>{if(c.profiles.some(p=>p.id===candidate.id))return;if(c.profiles.length>=100)throw new ClientError('最多支持 100 套方案。',400);const source=body.sourceId?c.profiles.find(p=>p.id===body.sourceId):c.default;if(!source)throw new ClientError('复制来源不存在，请重新载入。',404);candidate.visibility={...source.visibility};candidate.order=[...source.order];if(source.grouping)candidate.grouping=structuredClone(source.grouping);else delete candidate.grouping;c.profiles.unshift(structuredClone(candidate));});
   label(candidate.id,String(body.name));attemptedCreate=null;return Response.json(display(result.profiles.find(p=>p.id===candidate.id)!),{status:201});
  }
  const match=/^\/api\/admin\/profiles\/([a-f0-9-]+)$/.exec(path);
  if(match&&validProfileId(match[1])){
   if(method==='GET'){const data=await read();const index=data.profiles.findIndex(p=>p.id===match[1]);if(index<0)throw new ClientError('方案不存在。',404);return Response.json(display(data.profiles[index],index));}
   if(method!=='PUT'||!validProfileName(body.name)||typeof body.enabled!=='boolean'||!validSettings({...body,updatedAt:null}))throw new ClientError('方案配置无效。',400);
   const result=await change(c=>{const p=c.profiles.find(p=>p.id===match[1]);if(!p)throw new ClientError('方案不存在。',404);if(p.revision!==body.revision)throw new ClientError('方案已在其他页面更新，请重新载入。',409);p.revision++;p.visibility=body.visibility as Settings['visibility'];p.order=body.order as Settings['order'];if(body.grouping)p.grouping=structuredClone(body.grouping as NonNullable<Settings['grouping']>);p.enabled=body.enabled as boolean;p.updatedAt=new Date().toISOString();});label(match[1],String(body.name));return Response.json(display(result.profiles.find(p=>p.id===match[1])!));
  }
  throw new ClientError('GitHub 版不提供此接口。',404);
 }catch(e){return Response.json({error:e instanceof Error?e.message:'操作失败'}, {status:e instanceof ClientError?e.status:503});}
}
export async function exportBackup(){const config=await read();return JSON.stringify({format:'redbook-github-backup-v1',config:cleanConfig(config),labels},null,2);}
export function importLabels(value:unknown){if(!value||typeof value!=='object')throw new Error('备份格式无效');const data=(value as {labels?:unknown}).labels;if(!data||typeof data!=='object'||Array.isArray(data))throw new Error('未找到本机备注');for(const [id,name] of Object.entries(data))if(validProfileId(id)&&validProfileName(name))label(id,name);update({});}
export async function importConfig(value:unknown){const data=(value as {config?:unknown})?.config??value;const incoming=validateConfig(data);await change(c=>{c.provider=incoming.provider;c.default={...incoming.default,revision:c.default.revision+1,updatedAt:new Date().toISOString()};c.profiles=incoming.profiles.map(p=>({...p,revision:Math.max(p.revision,c.profiles.find(old=>old.id===p.id)?.revision||0)+1,updatedAt:new Date().toISOString()}));});if(value&&typeof value==='object'&&'labels' in value)importLabels(value);}
export async function setProvider(provider:'github'|'gpt'){return change(c=>{c.provider=provider;});}
export const currentProvider=()=>last?.provider||'github';
export const projectCount=PROJECTS.length;
