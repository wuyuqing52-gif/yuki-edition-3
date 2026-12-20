import {CONFIG_PATH,REPOSITORY,BRANCH,validateConfig,cleanConfig,type SiteConfig} from '../lib/config';
export class ClientError extends Error{constructor(message:string,public status=503){super(message);}}
export type FileState={config:SiteConfig;sha:string};
const endpoint=`https://api.github.com/repos/${REPOSITORY}/contents/${CONFIG_PATH}`;
export function encode(value:string){const bytes=new TextEncoder().encode(value);let raw='';for(const byte of bytes)raw+=String.fromCharCode(byte);return btoa(raw);}
export function decode(value:string){return new TextDecoder().decode(Uint8Array.from(atob(value.replace(/\s/g,'')),c=>c.charCodeAt(0)));}
export class GitHubClient{
 #token='';
 // Keep Window as receiver: native fetch and browser extension wrappers require it.
 constructor(private transport:typeof fetch=(...args)=>globalThis.fetch(...args)){}
 get connected(){return !!this.#token;}
 disconnect(){this.#token='';}
 async #request(method:string,body?:unknown,token=this.#token){
  if(!token)throw new ClientError('请先连接 GitHub。凭据只保存在本页内存中。',401);
  let response:Response;
  try{response=await this.transport(endpoint+(method==='GET'?`?ref=${BRANCH}`:''),{method,cache:'no-store',redirect:'error',headers:{Accept:'application/vnd.github+json',Authorization:`Bearer ${token}`,'X-GitHub-Api-Version':'2022-11-28',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});}
  catch{throw new ClientError(method==='GET'?'GitHub 连接请求未完成，尚未修改仓库。请检查网络或浏览器扩展后重试。':'GitHub 保存请求未完成，结果可能未知，请重新读取仓库确认。',502);}
  if(!response.ok){
   if(response.status===401)throw new ClientError('GitHub 凭据无效或已过期，请重新连接。',401);
   if(response.status===409||response.status===422)throw new ClientError('仓库已被其他页面更新，请重新载入后重试。',409);
   if(response.status===403)throw new ClientError('GitHub 拒绝请求：请检查所选仓库的 Contents 读写权限、凭据有效期或请求频率。',403);
   if(response.status===404)throw new ClientError('GitHub 配置文件不可读，请确认凭据授权了正确的仓库。',404);
   throw new ClientError('GitHub 暂时无法完成请求，请稍后重试。',response.status);
  }
  return response.json() as Promise<Record<string,unknown>>;
 }
 async connect(token:string){
  const candidate=token.trim();if(!candidate||candidate.length>300||/\s/.test(candidate))throw new ClientError('请输入有效的 GitHub fine-grained token。',400);
  const file=await this.#read(candidate);this.#token=candidate;return file;
 }
 async #read(token=this.#token):Promise<FileState>{
  const file=await this.#request('GET',undefined,token);
  if(file.type!=='file'||file.encoding!=='base64'||typeof file.content!=='string'||typeof file.sha!=='string'||!/^[a-f0-9]{40}$/.test(file.sha)||(Number(file.size)||0)>262144)throw new ClientError('GitHub 返回的文件格式异常，未进行覆盖。');
  try{return {config:validateConfig(JSON.parse(decode(file.content))),sha:file.sha};}catch{throw new ClientError('仓库配置格式异常，未进行覆盖。');}
 }
 read(){return this.#read();}
 async write(file:FileState,config:SiteConfig){
  const data=cleanConfig(validateConfig(config));const serialized=JSON.stringify(data,null,2)+'\n';
  if(new TextEncoder().encode(serialized).length>262144)throw new ClientError('配置过大，未提交。',413);
  try{
   const result=await this.#request('PUT',{message:'Update redbook display configuration',branch:BRANCH,sha:file.sha,content:encode(serialized)});
   const commit=result.commit as {sha?:string}|undefined;
   if(!commit?.sha||!/^[a-f0-9]{40}$/.test(commit.sha))throw new ClientError('保存结果未知，请重新载入确认。',502);
   return {config:data,commit:commit.sha};
  }catch(error){
   if(error instanceof ClientError&&error.status===502){
    // A lost response must not cause the next attempt to duplicate a created profile.
    try{const actual=await this.read();if(JSON.stringify(cleanConfig(actual.config))===JSON.stringify(data))return {config:data,commit:actual.sha};}catch{}
   }
   throw error;
  }
 }
}
