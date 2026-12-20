'use client';
import {adminFetch,subscribe,statusSnapshot} from './github-api';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import ShareLink from './share-link';
import {shareUrl,validProfileName,type DisplayProfile} from '../lib/profile-types';
type EditorSettings = Settings & Partial<DisplayProfile>;
import { PROJECTS, validVisibility, validOrder, type ProjectId, type Settings, type Visibility } from '../lib/projects';

async function responseSettings(response: Response): Promise<EditorSettings> {
  const data = await response.json() as Partial<EditorSettings> & {error?: string};
  if (!response.ok) throw new Error(data?.error || '请求失败，请重新登录或稍后重试');
  if (!data || !Number.isSafeInteger(data.revision) || !validVisibility(data.visibility) || !validOrder(data.order) || !(data.updatedAt === null || typeof data.updatedAt === 'string')) throw new Error('配置格式异常，请稍后重试');
  return data as EditorSettings;
}

export default function ProjectEditor({profileId,onDirtyChange,onSaved}:{profileId?:string;onDirtyChange:(dirty:boolean)=>void;onSaved?:(profile:DisplayProfile)=>void}) {
  const writable=useSyncExternalStore(subscribe,statusSnapshot,statusSnapshot).connected;
  const [saved, setSaved] = useState<EditorSettings | null>(null);
  const [draft, setDraft] = useState<Visibility | null>(null);
  const [draftOrder, setDraftOrder] = useState<ProjectId[]>([]);
  const [orderNotice, setOrderNotice] = useState('');
  const [name,setName]=useState('');
  const [enabled,setEnabled]=useState(true);
  const endpoint=profileId?`/api/admin/profiles/${profileId}`:'/api/admin/settings';
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const visibilityChanges = saved && draft ? PROJECTS.filter(p => saved.visibility[p.id] !== draft[p.id]).length : 0;
  const orderChanged = !!saved && draftOrder.some((id, index) => saved.order[index] !== id);
  const detailsChanged=!!profileId&&!!saved&&(name!==saved.name||enabled!==saved.enabled);
  const changes = visibilityChanges + (orderChanged ? 1 : 0) + (detailsChanged ? 1 : 0);
  const orderedProjects = draftOrder.map(id => PROJECTS.find(project => project.id === id)!);
  const shown = draft ? Object.values(draft).filter(Boolean).length : 0;

  const load = useCallback(async () => {
    setLoading(true); setError(''); setNotice('');
    try {
      const response = await adminFetch(endpoint, {cache: 'no-store'});
      const data = await responseSettings(response);
      setSaved(data); setDraft({...data.visibility}); setDraftOrder([...data.order]); setOrderNotice(''); setName(data.name || ''); setEnabled(data.enabled ?? true);
    } catch (error) { setError(error instanceof Error ? error.message : '读取失败，请检查网络后重试'); }
    finally { setLoading(false); }
  }, [endpoint]);
  useEffect(() => { void load(); }, [load]);
  useEffect(()=>{onDirtyChange(!!changes);},[changes,onDirtyChange]);
  useEffect(()=>()=>onDirtyChange(false),[onDirtyChange]);
  const previewProject=(id:ProjectId)=>saved?.token?shareUrl(saved.token,true,`/work/${id}.html`):`https://yuki52.com/work/${id}.html?admin_preview=1`;
  useEffect(() => {
    if (!changes) return;
    const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [changes]);

  function toggle(id: ProjectId) {
    if(!writable||saving)return;
    setDraft(value => value ? {...value, [id]: !value[id]} : null);
    setNotice('');
  }
  function moveProject(id: ProjectId, direction: -1 | 1) {
    if (!writable || saving || filter !== 'all') return;
    const index = draftOrder.indexOf(id);
    const next = index + direction;
    if (index < 0 || next < 0 || next >= draftOrder.length) return;
    const order = [...draftOrder];
    [order[index], order[next]] = [order[next], order[index]];
    setDraftOrder(order); setNotice('');
    setOrderNotice(`${PROJECTS.find(p => p.id === id)?.title}已移至第 ${next + 1} 位，保存后生效`);
  }
  async function save() {
    if (!writable || !draft || !saved || saving || !changes) return;
    if(profileId&&!validProfileName(name)){setError('请输入 1 至 60 字的方案名称');return;}
    setSaving(true); setError(''); setNotice('');
    try {
      const response = await adminFetch(endpoint, {method: 'PUT', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({revision: saved.revision, visibility: draft, order: draftOrder, ...(profileId?{name:name.trim(),enabled}:{})})});
      const data = await responseSettings(response);
      setSaved(data); setDraft({...data.visibility}); setDraftOrder([...data.order]); setOrderNotice('');
      setName(data.name || '');setEnabled(data.enabled ?? true);
      if(profileId)onSaved?.(data as DisplayProfile);
      setNotice(profileId?'已提交到 GitHub，等待自动同步。仅影响使用此链接的访客。':'已提交到 GitHub，等待自动同步。通常约 1–3 分钟，可能更久。');
    } catch (error) { setError(error instanceof Error ? error.message : '保存失败，请检查网络后重试'); }
    finally { setSaving(false); }
  }

  return <section className="project-editor">
        <div className="page-heading"><div><p className="eyebrow">PROJECT VISIBILITY</p><h1>{profileId?'编辑展示方案':'让好作品被看见'}</h1><p className="subheading">{profileId?'为收到此链接的人选择项目和展示顺序。':'管理直接访问主站时看到的项目和顺序。'}</p></div><span className="scope-label">{profileId?'独立分享方案':'主站默认展示'}</span></div>
        <div className="integration-note connected"><strong>{profileId?'方案独立生效':'主站默认配置'}</strong><span>保存会提交配置到 GitHub 并自动发布。通常约 1–3 分钟；同步完成后刷新或等待页面每 30 秒读取。</span></div>
        {profileId&&saved&&<section className="profile-details"><div className="profile-fields"><label>方案名称<input value={name} maxLength={60} disabled={saving||!writable} onChange={event=>{setName(event.target.value);setNotice('');}} placeholder="例如 游戏设计岗位"/><small>方案名称仅保存在当前浏览器。换设备可导入备份，不上传到公开仓库。</small></label><label className="enable-sharing"><input type="checkbox" checked={enabled} disabled={saving||!writable} onChange={event=>{setEnabled(event.target.checked);setNotice('');}}/>启用分享链接</label></div>{saved.token&&<ShareLink token={saved.token} enabled={saved.enabled===true} dirty={!!changes}/>}<p className="profile-disclaimer">方案不会改变主站默认展示。隐藏项目的原详情链接仍可访问，请勿将此功能用于作品保密。新项目默认不加入已有方案。</p></section>}
        <div className="summary"><div><span className="summary-number">{String(PROJECTS.length).padStart(2,'0')}</span><span>全部项目</span></div><div><span className="summary-number accent">{draft ? String(shown).padStart(2, '0') : '—'}</span><span>首页显示</span></div><div><span className="summary-number muted">{draft ? String(PROJECTS.length - shown).padStart(2, '0') : '—'}</span><span>暂时隐藏</span></div><p>隐藏会移除首页项目卡片和相关快捷入口。<br/>项目内容保留，原详情页链接仍可访问。</p></div>
        <section className="project-panel" aria-label="项目展示管理">
          <div className="panel-header"><div className="tabs" role="group" aria-label="筛选项目">{[['all','全部项目'],['shown','显示中'],['hidden','已隐藏']].map(([id,label]) => <button key={id} type="button" aria-pressed={filter === id} className={filter === id ? 'tab active' : 'tab'} onClick={() => setFilter(id)}>{label}</button>)}</div><span className="panel-caption">排序与首页显示</span></div>
          <div className="sort-hint">{filter === 'all' ? '使用上移、下移调整首页顺序，隐藏项目也会保留位置。保存更改后生效。' : '切换到「全部项目」可调整首页展示顺序。'}</div>
          <p className="sr-only" role="status">{orderNotice}</p>
          {loading ? <div className="empty" role="status">正在读取配置…</div> : draft ? <div className="project-list">{orderedProjects.filter(p => filter === 'all' || (filter === 'shown' ? draft[p.id] : !draft[p.id])).map(p => <article className={`project-row ${draft[p.id] ? '' : 'is-hidden'}`} key={p.id}>
            <span className="project-position" aria-label={`排序第 ${draftOrder.indexOf(p.id) + 1} 位`}>{String(draftOrder.indexOf(p.id) + 1).padStart(2, '0')}</span>
            <a className="cover-link" href={previewProject(p.id)} target="_blank" rel="noreferrer" aria-label={`预览${p.title}`}><img src={`https://yuki52.com${p.cover}`} alt="" loading="lazy"/></a>
            <div className="project-info"><span className="category">{p.category}</span><h2>{p.title}</h2><a className="preview-link" href={previewProject(p.id)} target="_blank" rel="noreferrer">预览项目</a></div>
            {filter === 'all' && <div className="order-controls" role="group" aria-label={`${p.title}排序`}><button className="order-button" disabled={!writable || saving || draftOrder[0] === p.id} aria-label={`上移${p.title}`} onClick={() => moveProject(p.id, -1)}>上移</button><button className="order-button" disabled={!writable || saving || draftOrder.at(-1) === p.id} aria-label={`下移${p.title}`} onClick={() => moveProject(p.id, 1)}>下移</button></div>}
            <div className="visibility-control"><span className={`status-label ${draft[p.id] ? 'visible' : ''}`}>{draft[p.id] ? '显示中' : '已隐藏'}{saved?.visibility[p.id] !== draft[p.id] && <small>未保存</small>}</span><button className="toggle" role="switch" aria-checked={draft[p.id]} aria-label={`${p.title}在首页显示`} disabled={saving||!writable} onClick={() => toggle(p.id)}><span/></button></div>
          </article>)}{PROJECTS.every(p => filter === 'shown' ? !draft[p.id] : filter === 'hidden' ? draft[p.id] : false) && <div className="empty">{filter === 'shown' ? '没有显示中的项目' : '所有项目都在首页展示'}</div>}</div> : <div className="empty"><p>配置暂时未能载入</p><button className="button" onClick={() => void load()}>重新载入</button></div>}
        </section>
        <div className="feedback" aria-live="polite">{error && <div className="error" role="alert"><p>{error}</p><button className="text-link" disabled={saving||!writable} onClick={() => {if (!changes || window.confirm('重新载入会放弃当前未保存的修改，是否继续？')) void load();}}>重新载入</button></div>}{notice && <p className="success">{notice}</p>}</div>
        <footer className="save-bar"><div><strong>{changes ? [visibilityChanges ? `${visibilityChanges} 个项目的显示状态` : '', orderChanged ? '项目顺序' : '', detailsChanged ? '方案信息' : ''].filter(Boolean).join('、') + '待保存' : loading ? '正在读取配置' : saved ? '所有更改已保存' : '配置尚未载入'}</strong><span>{saved?.updatedAt ? `上次保存于 ${new Date(saved.updatedAt).toLocaleString('zh-CN', {timeZone: 'Asia/Shanghai', hour12: false})}` : '当前与首页默认展示一致'}</span></div><div className="save-actions"><button className="button" disabled={!writable || !changes || saving} onClick={() => {if(saved){setDraft({...saved.visibility});setDraftOrder([...saved.order]);setName(saved.name||'');setEnabled(saved.enabled??true);setOrderNotice('已撤销未保存的更改');setError('');setNotice('');}}}>撤销更改</button><button className="button primary" disabled={!writable || !changes || saving} onClick={() => void save()}>{saving ? '正在保存…' : '保存更改'}</button></div></footer>
  </section>;
}
