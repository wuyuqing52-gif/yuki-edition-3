'use client';
import {adminFetch,subscribe,statusSnapshot} from './github-api';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import ShareLink from './share-link';
import {shareUrl,validProfileName,type DisplayProfile} from '../lib/profile-types';
import {GROUPS,groupingOf,validGrouping,moveWithinGroup,type Grouping,type GroupId} from '../lib/grouping';
type EditorSettings = Settings & Partial<DisplayProfile>;
import { PROJECTS, validVisibility, validOrder, type ProjectId, type Settings, type Visibility } from '../lib/projects';

async function responseSettings(response: Response): Promise<EditorSettings> {
  const data = await response.json() as Partial<EditorSettings> & {error?: string};
  if (!response.ok) throw new Error(data?.error || '请求失败，请重新登录或稍后重试');
  if (!data || !Number.isSafeInteger(data.revision) || !validVisibility(data.visibility) || !validOrder(data.order) || (data.grouping!==undefined&&!validGrouping(data.grouping)) || !(data.updatedAt === null || typeof data.updatedAt === 'string')) throw new Error('配置格式异常，请稍后重试');
  return data as EditorSettings;
}

export default function ProjectEditor({profileId,onDirtyChange,onSaved}:{profileId?:string;onDirtyChange:(dirty:boolean)=>void;onSaved?:(profile:DisplayProfile)=>void}) {
  const writable=useSyncExternalStore(subscribe,statusSnapshot,statusSnapshot).connected;
  const [saved, setSaved] = useState<EditorSettings | null>(null);
  const [draft, setDraft] = useState<Visibility | null>(null);
  const [grouping,setGrouping]=useState<Grouping>(groupingOf({}));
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
  const groupingChanged=!!saved&&JSON.stringify(grouping)!==JSON.stringify(groupingOf(saved));
  const changes = (groupingChanged?1:0)+visibilityChanges + (orderChanged ? 1 : 0) + (detailsChanged ? 1 : 0);
  const orderedProjects = draftOrder.map(id => PROJECTS.find(project => project.id === id)!);
  const shown = draft ? Object.values(draft).filter(Boolean).length : 0;

  const load = useCallback(async () => {
    setLoading(true); setError(''); setNotice('');
    try {
      const response = await adminFetch(endpoint, {cache: 'no-store'});
      const data = await responseSettings(response);
      setSaved(data); setDraft({...data.visibility}); setDraftOrder([...data.order]);setGrouping(groupingOf(data)); setOrderNotice(''); setName(data.name || ''); setEnabled(data.enabled ?? true);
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
    const order=moveWithinGroup(draftOrder,grouping,id,direction);
    setDraftOrder(order);setNotice('');setOrderNotice(`${PROJECTS.find(p=>p.id===id)?.title}的组内顺序已调整，保存后生效`);
  }
  function moveGroup(id:GroupId,direction:-1|1){
    if(!writable||saving||filter!=='all')return;
    const order=[...grouping.order],index=order.indexOf(id),next=index+direction;
    if(next<0||next>=order.length)return;
    [order[index],order[next]]=[order[next],order[index]];
    setGrouping({...grouping,order});setNotice('');setOrderNotice('分组顺序已调整，保存后生效');
  }
  function assign(id:ProjectId,group:GroupId){
    if(!writable||saving)return;
    setGrouping({...grouping,projects:{...grouping.projects,[id]:group}});setNotice('');
  }
  function drop(event:React.DragEvent,group:GroupId,target?:ProjectId){
    event.preventDefault();event.stopPropagation();if(!writable||saving||filter!=='all')return;
    const source=event.dataTransfer.getData('text/plain');
    if(source.startsWith('group:')){
      const id=source.slice(6) as GroupId;if(!grouping.order.includes(id)||id===group)return;
      const order=grouping.order.filter(x=>x!==id);order.splice(order.indexOf(group),0,id);setGrouping({...grouping,order});
    }else if(source.startsWith('project:')){
      const id=source.slice(8) as ProjectId;if(!draftOrder.includes(id)||id===target)return;
      const order=draftOrder.filter(x=>x!==id);
      if(target)order.splice(order.indexOf(target),0,id);else{const siblings=order.filter(x=>grouping.projects[x]===group);const index=siblings.length?order.indexOf(siblings.at(-1)!)+1:order.length;order.splice(index,0,id);}
      setDraftOrder(order);setGrouping({...grouping,projects:{...grouping.projects,[id]:group}});
    }
    setNotice('');setOrderNotice('分组或项目顺序已调整，保存后生效');
  }

  async function save() {
    if (!writable || !draft || !saved || saving || !changes) return;
    if(profileId&&!validProfileName(name)){setError('请输入 1 至 60 字的方案名称');return;}
    setSaving(true); setError(''); setNotice('');
    try {
      const response = await adminFetch(endpoint, {method: 'PUT', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({revision: saved.revision, visibility: draft, order: draftOrder, grouping, ...(profileId?{name:name.trim(),enabled}:{})})});
      const data = await responseSettings(response);
      setSaved(data); setDraft({...data.visibility}); setDraftOrder([...data.order]);setGrouping(groupingOf(data)); setOrderNotice('');
      setName(data.name || '');setEnabled(data.enabled ?? true);
      if(profileId)onSaved?.(data as DisplayProfile);
      setNotice(profileId?'已提交到 GitHub，等待自动同步。仅影响使用此链接的访客。':'已提交到 GitHub，等待自动同步。通常约 1–3 分钟，可能更久。');
    } catch (error) { setError(error instanceof Error ? error.message : '保存失败，请检查网络后重试'); }
    finally { setSaving(false); }
  }

  return <section className="project-editor">
        <div className="page-heading"><div><p className="eyebrow">PROJECT VISIBILITY</p><h1>{profileId?'编辑展示方案':'让好作品被看见'}</h1><p className="subheading">{profileId?'为收到此链接的人独立设置分组、项目和展示顺序。':'管理主站的分组顺序、组内项目顺序和显隐。'}</p></div><span className="scope-label">{profileId?'独立分享方案':'主站默认展示'}</span></div>
        <div className="integration-note connected"><strong>{profileId?'方案独立生效':'主站默认配置'}</strong><span>保存会提交配置到 GitHub 并自动发布。通常约 1–3 分钟；同步完成后刷新或等待页面每 30 秒读取。</span></div>
        {profileId&&saved&&<section className="profile-details"><div className="profile-fields"><label>方案名称<input value={name} maxLength={60} disabled={saving||!writable} onChange={event=>{setName(event.target.value);setNotice('');}} placeholder="例如 游戏设计岗位"/><small>方案名称仅保存在当前浏览器。换设备可导入备份，不上传到公开仓库。</small></label><label className="enable-sharing"><input type="checkbox" checked={enabled} disabled={saving||!writable} onChange={event=>{setEnabled(event.target.checked);setNotice('');}}/>启用分享链接</label></div>{saved.token&&<ShareLink token={saved.token} enabled={saved.enabled===true} dirty={!!changes}/>}<p className="profile-disclaimer">方案不会改变主站默认展示。隐藏项目的原详情链接仍可访问，请勿将此功能用于作品保密。新项目默认不加入已有方案。</p></section>}
        <div className="summary"><div><span className="summary-number">{String(PROJECTS.length).padStart(2,'0')}</span><span>全部项目</span></div><div><span className="summary-number accent">{draft ? String(shown).padStart(2, '0') : '—'}</span><span>首页显示</span></div><div><span className="summary-number muted">{draft ? String(PROJECTS.length - shown).padStart(2, '0') : '—'}</span><span>暂时隐藏</span></div><p>隐藏会移除首页项目卡片和相关快捷入口。<br/>项目内容保留，原详情页链接仍可访问。</p></div>
        <section className="project-panel" aria-label="项目展示管理">
          <div className="panel-header"><div className="tabs" role="group" aria-label="筛选项目">{[['all','全部项目'],['shown','显示中'],['hidden','已隐藏']].map(([id,label]) => <button key={id} type="button" aria-pressed={filter === id} className={filter === id ? 'tab active' : 'tab'} onClick={() => setFilter(id)}>{label}</button>)}</div><span className="panel-caption">排序与首页显示</span></div>
          <div className="sort-hint">{filter === 'all' ? '拖动分组标题调整板块顺序，拖动项目调整组内顺序或移动到其他组；也可使用上移、下移和分组选择框。隐藏项目保留位置，空组在首页自动收起。' : '切换到「全部项目」可调整首页展示顺序。'}</div>
          <p className="sr-only" role="status">{orderNotice}</p>
          {loading ? <div className="empty" role="status">正在读取配置…</div> : draft ? <div className="project-list">{grouping.order.map(groupId=>{const group=GROUPS.find(g=>g.id===groupId)!;const members=orderedProjects.filter(p=>grouping.projects[p.id]===groupId);const visible=members.filter(p=>filter==='all'||(filter==='shown'?draft[p.id]:!draft[p.id]));return <details className="editor-group" key={groupId} open onDragOver={event=>event.preventDefault()} onDrop={event=>drop(event,groupId)}><summary className="editor-group-heading" draggable={writable&&!saving&&filter==='all'} onDragStart={event=>{event.stopPropagation();event.dataTransfer.setData('text/plain','group:'+groupId);}}><span className="drag-grip" aria-hidden="true">⠿</span><strong>{group.title}</strong><small>{members.length} 个项目 · {members.filter(p=>draft[p.id]).length} 个显示</small><span className="group-sort-buttons">{filter==='all'&&<><button type="button" className="order-button" disabled={!writable||saving||grouping.order[0]===groupId} aria-label={`上移分组${group.title}`} onClick={event=>{event.preventDefault();moveGroup(groupId,-1);}}>上移</button><button type="button" className="order-button" disabled={!writable||saving||grouping.order.at(-1)===groupId} aria-label={`下移分组${group.title}`} onClick={event=>{event.preventDefault();moveGroup(groupId,1);}}>下移</button></>}</span></summary>{visible.map(p => <article className={`project-row ${draft[p.id] ? '' : 'is-hidden'}`} key={p.id} draggable={writable&&!saving&&filter==='all'} onDragStart={event=>{event.stopPropagation();event.dataTransfer.setData('text/plain','project:'+p.id);}} onDragOver={event=>event.preventDefault()} onDrop={event=>drop(event,groupId,p.id)}>
            <span className="project-position" aria-label={`排序第 ${members.findIndex(member=>member.id===p.id) + 1} 位`}>{String(members.findIndex(member=>member.id===p.id) + 1).padStart(2, '0')}</span>
            <a className="cover-link" href={previewProject(p.id)} target="_blank" rel="noreferrer" aria-label={`预览${p.title}`}><img src={`https://yuki52.com${p.cover}`} alt="" loading="lazy"/></a>
            <div className="project-info"><span className="category">{p.category}</span><h2>{p.title}</h2><a className="preview-link" href={previewProject(p.id)} target="_blank" rel="noreferrer">预览项目</a></div>
            {filter === 'all' && <div className="order-controls" role="group" aria-label={`${p.title}排序`}><button className="order-button" disabled={!writable || saving || members[0]?.id === p.id} aria-label={`上移${p.title}`} onClick={() => moveProject(p.id, -1)}>上移</button><button className="order-button" disabled={!writable || saving || members.at(-1)?.id === p.id} aria-label={`下移${p.title}`} onClick={() => moveProject(p.id, 1)}>下移</button></div>}
            <label className="project-group-select"><span className="sr-only">{p.title}所属分组</span><select value={groupId} disabled={!writable||saving} onChange={event=>assign(p.id,event.target.value as GroupId)}>{GROUPS.map(g=><option key={g.id} value={g.id}>{g.title}</option>)}</select></label><div className="visibility-control"><span className={`status-label ${draft[p.id] ? 'visible' : ''}`}>{draft[p.id] ? '显示中' : '已隐藏'}{saved?.visibility[p.id] !== draft[p.id] && <small>未保存</small>}</span><button className="toggle" role="switch" aria-checked={draft[p.id]} aria-label={`${p.title}在首页显示`} disabled={saving||!writable} onClick={() => toggle(p.id)}><span/></button></div>
          </article>)}{!visible.length&&<div className="group-empty">{members.length?'当前筛选下无项目':'此组暂无项目，可拖入或通过项目分组选择框移入；空组不会显示在首页。'}</div>}</details>;})}{PROJECTS.every(p => filter === 'shown' ? !draft[p.id] : filter === 'hidden' ? draft[p.id] : false) && <div className="empty">{filter === 'shown' ? '没有显示中的项目' : '所有项目都在首页展示'}</div>}</div> : <div className="empty"><p>配置暂时未能载入</p><button className="button" onClick={() => void load()}>重新载入</button></div>}
        </section>
        <div className="feedback" aria-live="polite">{error && <div className="error" role="alert"><p>{error}</p><button className="text-link" disabled={saving||!writable} onClick={() => {if (!changes || window.confirm('重新载入会放弃当前未保存的修改，是否继续？')) void load();}}>重新载入</button></div>}{notice && <p className="success">{notice}</p>}</div>
        <footer className="save-bar"><div><strong>{changes ? [visibilityChanges ? `${visibilityChanges} 个项目的显示状态` : '', orderChanged ? '项目顺序' : '', groupingChanged?'分组设置':'', detailsChanged ? '方案信息' : ''].filter(Boolean).join('、') + '待保存' : loading ? '正在读取配置' : saved ? '所有更改已保存' : '配置尚未载入'}</strong><span>{saved?.updatedAt ? `上次保存于 ${new Date(saved.updatedAt).toLocaleString('zh-CN', {timeZone: 'Asia/Shanghai', hour12: false})}` : '当前与首页默认展示一致'}</span></div><div className="save-actions"><button className="button" disabled={!writable || !changes || saving} onClick={() => {if(saved){setDraft({...saved.visibility});setDraftOrder([...saved.order]);setGrouping(groupingOf(saved));setName(saved.name||'');setEnabled(saved.enabled??true);setOrderNotice('已撤销未保存的更改');setError('');setNotice('');}}}>撤销更改</button><button className="button primary" disabled={!writable || !changes || saving} onClick={() => void save()}>{saving ? '正在保存…' : '保存更改'}</button></div></footer>
  </section>;
}
