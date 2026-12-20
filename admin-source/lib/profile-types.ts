import type {Settings, Visibility, ProjectId} from './projects';
export type DisplayProfile = Settings & {id:string; name:string; token:string; enabled:boolean; createdAt:string};
export type ProfileInput = {revision:number; name:string; enabled:boolean; visibility:Visibility; order:ProjectId[]};
export const validProfileId = (value:unknown): value is string => typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(value);
export const validShareToken = (value:unknown): value is string => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);
export const validProfileName = (value:unknown): value is string => typeof value === 'string' && value.trim().length > 0 && value.trim().length <= 60 && !/[\u0000-\u001f\u007f]/.test(value);
export function shareUrl(token:string, preview=false, path='/') {
  const url = new URL(path,'https://yuki52.com');
  url.searchParams.set('view',token);
  if(preview) url.searchParams.set('admin_preview','1');
  return url.href;
}
