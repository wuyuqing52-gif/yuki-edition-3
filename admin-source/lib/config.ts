import {validGrouping} from './grouping';
import {PROJECTS,DEFAULT_VISIBILITY,normalizeOrder,validVisibility,validOrder,type Settings} from './projects';
import {validProfileId,validShareToken,type DisplayProfile} from './profile-types';
export type PublicProfile=Omit<DisplayProfile,'name'>;
export type SiteConfig={schemaVersion:1;provider:'github'|'gpt';revision:number;updatedAt:string;default:Settings;profiles:PublicProfile[]};
export const CONFIG_PATH='redbook-config.json';
export const REPOSITORY='wuyuqing52-gif/yuki-edition-3';
export const BRANCH='main';
export const GPT_ADMIN='https://redbook-admin.yuki3316950442.chatgpt.site';
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
export function validSettings(value:unknown):value is Settings{
 return record(value)&&(value.grouping===undefined||validGrouping(value.grouping))&&Number.isSafeInteger(value.revision)&&(value.revision as number)>0&&validVisibility(value.visibility)&&validOrder(value.order)&&(value.updatedAt===null||typeof value.updatedAt==='string');
}
function normalizeSettings(value:unknown,shared:boolean):Settings{
 if(!record(value)||!record(value.visibility)||!Array.isArray(value.order))throw new Error('项目配置格式无效');
 const visibility=value.visibility;
 const order=value.order;
 const legacyIds=PROJECTS.filter(p=>!['worldbook-growth','douyin-esports','ai-editor'].includes(p.id)).map(p=>p.id);
 if(Object.keys(visibility).some(id=>!PROJECTS.some(p=>p.id===id))||Object.values(visibility).some(v=>typeof v!=='boolean')||legacyIds.some(id=>typeof visibility[id]!=='boolean')||order.some(id=>!PROJECTS.some(p=>p.id===id))||legacyIds.some(id=>!order.includes(id)))throw new Error('项目配置格式无效');
 const group=value.grouping;
 const grouping=record(group)&&record(group.projects)&&!Object.hasOwn(group.projects,'ai-editor')
   ? {...group,projects:{...group.projects,'ai-editor':'worldbook'}} : group;
 const normalized={...value,...(grouping===undefined?{}:{grouping}),visibility:Object.fromEntries(PROJECTS.map(p=>[p.id,Object.hasOwn(visibility,p.id)?visibility[p.id]:shared?false:DEFAULT_VISIBILITY[p.id]])),order:normalizeOrder(value.order)};
 if(!validSettings(normalized))throw new Error('项目配置格式无效');
 return normalized;
}
export function validateConfig(value:unknown):SiteConfig{
 if(!record(value)||value.schemaVersion!==1||!['github','gpt'].includes(String(value.provider))||!Number.isSafeInteger(value.revision)||(value.revision as number)<1||typeof value.updatedAt!=='string'||!Array.isArray(value.profiles)||value.profiles.length>100)throw new Error('配置格式无效，请勿覆盖仓库文件');
 const main=normalizeSettings(value.default,false);
 const ids=new Set(),tokens=new Set();
 const profiles:PublicProfile[]=[];
 for(const p of value.profiles){
  if(!record(p))throw new Error('展示方案格式无效');
  const row=p as Record<string,unknown>;
  if(!validProfileId(row.id)||!validShareToken(row.token)||typeof row.enabled!=='boolean'||typeof row.createdAt!=='string'||ids.has(row.id)||tokens.has(row.token)||Object.hasOwn(row,'name'))throw new Error('展示方案格式无效');
  ids.add(row.id);tokens.add(row.token);
  profiles.push({...normalizeSettings(p,true),id:row.id,token:row.token,enabled:row.enabled,createdAt:row.createdAt});
 }
 return {...value,default:main,profiles} as SiteConfig;
}
export function cleanConfig(config:SiteConfig):SiteConfig{
 const settings=(s:Settings):Settings=>({revision:s.revision,visibility:Object.fromEntries(PROJECTS.map(p=>[p.id,s.visibility[p.id]])) as Settings['visibility'],order:[...s.order],updatedAt:s.updatedAt,...(s.grouping?{grouping:structuredClone(s.grouping)}:{})});
 return {schemaVersion:1,provider:config.provider,revision:config.revision,updatedAt:config.updatedAt,default:settings(config.default),profiles:config.profiles.map(p=>({...settings(p),id:p.id,token:p.token,enabled:p.enabled,createdAt:p.createdAt}))};
}
