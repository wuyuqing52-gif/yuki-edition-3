import {PROJECTS,validVisibility,validOrder,type Settings} from './projects';
import {validProfileId,validShareToken,type DisplayProfile} from './profile-types';
export type PublicProfile=Omit<DisplayProfile,'name'>;
export type SiteConfig={schemaVersion:1;provider:'github'|'gpt';revision:number;updatedAt:string;default:Settings;profiles:PublicProfile[]};
export const CONFIG_PATH='redbook-config.json';
export const REPOSITORY='wuyuqing52-gif/yuki-edition-3';
export const BRANCH='main';
export const GPT_ADMIN='https://redbook-admin.yuki3316950442.chatgpt.site';
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
export function validSettings(value:unknown):value is Settings{
 return record(value)&&Number.isSafeInteger(value.revision)&&(value.revision as number)>0&&validVisibility(value.visibility)&&validOrder(value.order)&&(value.updatedAt===null||typeof value.updatedAt==='string');
}
export function validateConfig(value:unknown):SiteConfig{
 if(!record(value)||value.schemaVersion!==1||!['github','gpt'].includes(String(value.provider))||!Number.isSafeInteger(value.revision)||(value.revision as number)<1||typeof value.updatedAt!=='string'||!validSettings(value.default)||!Array.isArray(value.profiles)||value.profiles.length>100)throw new Error('配置格式无效，请勿覆盖仓库文件');
 const ids=new Set(),tokens=new Set();
 for(const p of value.profiles){
  if(!record(p))throw new Error('展示方案格式无效');
  const row=p as Record<string,unknown>;
  if(!validProfileId(row.id)||!validShareToken(row.token)||typeof row.enabled!=='boolean'||typeof row.createdAt!=='string'||ids.has(row.id)||tokens.has(row.token)||Object.hasOwn(row,'name')||!validSettings(p))throw new Error('展示方案格式无效');
  ids.add(row.id);tokens.add(row.token);
 }
 return value as SiteConfig;
}
export function cleanConfig(config:SiteConfig):SiteConfig{
 const settings=(s:Settings):Settings=>({revision:s.revision,visibility:Object.fromEntries(PROJECTS.map(p=>[p.id,s.visibility[p.id]])) as Settings['visibility'],order:[...s.order],updatedAt:s.updatedAt});
 return {schemaVersion:1,provider:config.provider,revision:config.revision,updatedAt:config.updatedAt,default:settings(config.default),profiles:config.profiles.map(p=>({...settings(p),id:p.id,token:p.token,enabled:p.enabled,createdAt:p.createdAt}))};
}
