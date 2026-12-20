'use client';
import {adminFetch} from './github-api';
import {useState,useSyncExternalStore} from 'react';
import {subscribe,statusSnapshot} from './github-api';
import {shareUrl} from '../lib/profile-types';
export default function ShareLink({token,enabled,dirty=false}:{token:string;enabled:boolean;dirty?:boolean}) {
  const [message,setMessage]=useState('');
  const sync=useSyncExternalStore(subscribe,statusSnapshot,statusSnapshot);
  const pending=sync.phase==='syncing'||sync.phase==='uncertain';
  const url=shareUrl(token);
  async function copy(){try{await navigator.clipboard.writeText(url);setMessage('分享链接已复制');}catch{setMessage('自动复制未成功，请选中链接后复制。');}}
  return <div className="share-link"><label>独立分享链接<input readOnly value={url} aria-label="独立分享链接" onFocus={event=>event.target.select()}/></label><div className="profile-actions"><button className="button" disabled={!enabled||dirty||pending} onClick={()=>void copy()}>复制链接</button>{enabled&&!dirty&&!pending&&<a className="button" href={shareUrl(token,true)} target="_blank" rel="noreferrer">预览已保存方案</a>}</div><p className="share-help" role="status">{pending?'配置正在同步，完成后可复制链接和预览。':dirty?'请先保存更改，再复制链接或预览。':!enabled?'此链接已停用，访客将看到链接不可用的提示。':message||'对方无需登录，收到此链接的人可以继续转发。'}</p></div>;
}
