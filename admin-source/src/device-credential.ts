export const DEVICE_KEY='redbook-github-device-v1';
type Store=Pick<Storage,'getItem'|'setItem'|'removeItem'>;
export function rememberedToken(storage:Store=localStorage):string|null{
 try{const raw=storage.getItem(DEVICE_KEY);if(!raw)return null;const data=JSON.parse(raw);
  if((data.version!==1&&data.version!==2)||typeof data.token!=='string'||!data.token||data.token.length>300||/\s/.test(data.token)){storage.removeItem(DEVICE_KEY);return null;}
  // Keep existing remembered devices too: the former local expiry no longer applies.
  return data.token;
 }catch{return null;}
}
export function rememberToken(token:string,storage:Store=localStorage){
 storage.setItem(DEVICE_KEY,JSON.stringify({version:2,token:token.trim()}));
}
export function forgetToken(storage:Store=localStorage){storage.removeItem(DEVICE_KEY);}
