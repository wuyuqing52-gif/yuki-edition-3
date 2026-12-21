export const DEVICE_KEY='redbook-github-device-v1';
const MAX_AGE=30*86400000;
type Store=Pick<Storage,'getItem'|'setItem'|'removeItem'>;
export function rememberedToken(storage:Store=localStorage,now=Date.now()):string|null{
 try{const raw=storage.getItem(DEVICE_KEY);if(!raw)return null;const data=JSON.parse(raw);
  if(data.version!==1||typeof data.token!=='string'||!data.token||data.token.length>300||/\s/.test(data.token)||!Number.isFinite(data.expiresAt)||data.expiresAt<=now||data.expiresAt>now+MAX_AGE){storage.removeItem(DEVICE_KEY);return null;}
  return data.token;
 }catch{return null;}
}
export function rememberToken(token:string,storage:Store=localStorage,now=Date.now()){
 storage.setItem(DEVICE_KEY,JSON.stringify({version:1,token:token.trim(),expiresAt:now+MAX_AGE}));
}
export function forgetToken(storage:Store=localStorage){storage.removeItem(DEVICE_KEY);}
