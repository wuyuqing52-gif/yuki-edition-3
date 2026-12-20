'use client';
import {adminFetch,subscribe,statusSnapshot} from './github-api';
import {useCallback,useEffect,useState,useSyncExternalStore} from 'react';
import ProjectEditor from './project-editor';
import ShareLink from './share-link';
import {validProfileName,type DisplayProfile} from '../lib/profile-types';
export default function ProfilesPanel({onDirtyChange,onAnalytics}:{onDirtyChange:(value:boolean)=>void;onAnalytics:(id:string)=>void}){
  const writable=useSyncExternalStore(subscribe,statusSnapshot,statusSnapshot).connected;
  const [profiles,setProfiles]=useState<DisplayProfile[]>([]);
  const [editing,setEditing]=useState<string|null>(null);
  const [dirty,setDirty]=useState(false);
  const [loading,setLoading]=useState(true);
  const [creating,setCreating]=useState(false);
  const [name,setName]=useState('');
  const [source,setSource]=useState('default');
  const [error,setError]=useState('');
  const [showCreate,setShowCreate]=useState(false);
  const onEditorDirty=useCallback((value:boolean)=>{setDirty(value);onDirtyChange(value);},[onDirtyChange]);
  const load=useCallback(async()=>{
    setLoading(true);setError('');
    try{const response=await adminFetch('/api/admin/profiles',{cache:'no-store'});const data=await response.json() as {profiles:DisplayProfile[];error?:string};if(!response.ok)throw new Error(data.error||'读取失败');setProfiles(data.profiles);}
    catch(e){setError(e instanceof Error?e.message:'读取失败');}finally{setLoading(false);}
  },[]);
  useEffect(()=>{void load();},[load]);
  async function create(event:React.FormEvent){
    event.preventDefault();if(creating||!writable)return;
    if(!validProfileName(name)){setError('请输入 1 至 60 字的方案名称');return;}
    setCreating(true);setError('');
    try{const response=await adminFetch('/api/admin/profiles',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:name.trim(),...(source==='default'?{}:{sourceId:source})})});const data=await response.json() as DisplayProfile & {error?:string};if(!response.ok)throw new Error(data.error||'创建失败');setProfiles(previous=>[data,...previous]);setName('');setShowCreate(false);setEditing(data.id);}
    catch(e){setError(e instanceof Error?e.message:'创建失败');}finally{setCreating(false);}
  }
  function back(){if(dirty&&!window.confirm('返回列表会放弃尚未保存的更改，是否继续？'))return;setEditing(null);onEditorDirty(false);void load();}
  if(editing)return <><button className="button profile-back" onClick={back}>返回方案列表</button><ProjectEditor key={editing} profileId={editing} onDirtyChange={onEditorDirty} onSaved={profile=>setProfiles(items=>items.map(item=>item.id===profile.id?profile:item))}/></>;
  return <section className="profiles-panel"><div className="page-heading"><div><p className="eyebrow">CURATED PORTFOLIOS</p><h1>把合适的作品，分享给合适的人</h1><p className="subheading">每套方案拥有独立的项目顺序和分享链接，主站默认展示保持独立。</p></div><button className="button primary" disabled={loading||!writable} onClick={()=>setShowCreate(value=>!value)}>{showCreate?'收起':'新建展示方案'}</button></div>
    <div className="integration-note"><strong>按链接展示</strong><span>对方无需登录。链接可以转发，隐藏作品的原详情地址仍可访问。</span></div>
    {error&&<div className="error" role="alert"><span>{error}</span><button className="text-link" onClick={()=>void load()}>重新载入</button></div>}
    {showCreate&&<form className="profile-create" onSubmit={create}><h2>新建展示方案</h2><div className="profile-fields"><label>方案名称<input autoFocus value={name} maxLength={60} placeholder="例如 游戏设计岗位" onChange={event=>setName(event.target.value)} disabled={creating} required/></label><label>复制配置来源<select value={source} onChange={event=>setSource(event.target.value)} disabled={creating}><option value="default">主站当前配置</option>{profiles.map(p=><option key={p.id} value={p.id}>{p.name}{p.enabled?'':'（已停用）'}</option>)}</select></label></div><p>创建后可以独立调整项目，确认保存后再将链接发给对方。方案名称仅保存在当前浏览器。请在同步完成后分享链接。</p><button className="button primary" disabled={creating||!writable||!name.trim()}>{creating?'正在创建…':'创建并编辑'}</button></form>}
    {loading?<div className="empty" role="status">正在读取展示方案…</div>:profiles.length?<div className="profile-cards">{profiles.map(profile=><article className="profile-card" key={profile.id}><div className="profile-card-heading"><div><h2>{profile.name}</h2><p>{Object.values(profile.visibility).filter(Boolean).length} 个项目展示 · {profile.enabled?'分享已启用':'分享已停用'}</p></div><div className="profile-actions"><button className="button primary" onClick={()=>setEditing(profile.id)}>编辑方案</button></div></div><ShareLink token={profile.token} enabled={profile.enabled}/></article>)}</div>:!error&&<div className="empty profiles-empty"><h2>为下一位收件人准备一份作品集</h2><p>例如「游戏设计岗位」「AI 产品岗位」。先复制主站配置，再选择对方适合看到的项目。</p><button className="button" disabled={!writable} onClick={()=>setShowCreate(true)}>创建第一套方案</button></div>}
  </section>;
}
