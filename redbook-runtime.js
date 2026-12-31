(() => {
  'use strict';
  const base = 'https://redbook-admin.yuki3316950442.chatgpt.site';
  const ids = ['dual-screen', 'ai-game', 'ai-editor', 'ai-review', 'spring-gala', 'momoyu-ugc', 'worldbook-growth', 'douyin-esports'];
  const isRoot = location.pathname === '/' || location.pathname === '/index.html';
  const onRedbook = isRoot || location.pathname === '/resume.html' || /^\/work\/[a-z-]+\.html$/.test(location.pathname);
  if (!onRedbook || window.top !== window.self) return;
  const params = new URLSearchParams(location.search);
  const isShare = params.has('view');
  const token = params.get('view') || '';
  const tokenValid = params.getAll('view').length === 1 && /^[a-f0-9]{32}$/.test(token);
  const preview = params.get('admin_preview') === '1';
  const page = location.pathname === '/index.html' ? '/' : location.pathname;
  const cards = new Map(ids.map(id => [id, document.getElementById(`project-${id}`)]));
  const workLinks = [...document.querySelectorAll('.main-nav a[href="#work"], .work-slide')];
  const style = document.createElement('style');
  style.textContent = '[data-redbook-hidden]{display:none!important}.redbook-visibility-pending .projects,.redbook-visibility-pending .project-groups{visibility:hidden}#redbook-share-status{margin:24px auto;padding:18px 24px;max-width:1000px;font-size:16px;line-height:1.8;text-align:center}#redbook-share-status[hidden]{display:none}';
  document.head.append(style);
  const key = 'redbook-visibility-github-v1';
  let provider = '';
  const valid = data => data && Number.isSafeInteger(data.revision) && data.visibility && ids.every(id => typeof data.visibility[id] === 'boolean' || ((id === 'ai-editor' || id === 'douyin-esports' || id === 'worldbook-growth' || (!isShare && id === 'momoyu-ugc')) && !Object.hasOwn(data.visibility, id)));
  const validOrder = order => Array.isArray(order) && order.length > 0 && order.length <= ids.length && new Set(order).size === order.length && order.every(id => ids.includes(id));
  const groupIds = ['game-live','worldbook','design','other'];
  const defaultGrouping = {order:groupIds,projects:{'dual-screen':'game-live','douyin-esports':'game-live','ai-game':'worldbook','ai-editor':'worldbook','worldbook-growth':'worldbook','ai-review':'design','spring-gala':'design','momoyu-ugc':'other'}};
  const validGrouping = g => g === undefined || (g && Array.isArray(g.order) && g.order.length===groupIds.length && new Set(g.order).size===groupIds.length && g.order.every(id=>groupIds.includes(id)) && g.projects && !Array.isArray(g.projects) && Object.keys(g.projects).every(id=>ids.includes(id)) && ids.every(id=>groupIds.includes(g.projects[id]) || (id==='ai-editor' && !Object.hasOwn(g.projects,id))));
  function arrange(container,elements) {
    if(!container)return;
    const current=[...container.children];
    if(elements.some((element,index)=>current[index]!==element))elements.forEach(element=>container.appendChild(element));
  }
  let configReady = !isShare;
  let initialTracked = false;
  let statusNode;
  function message(text) {
    if(!isShare) return;
    if(!statusNode) {
      statusNode = document.createElement('p');
      statusNode.id = 'redbook-share-status';
      statusNode.setAttribute('role','status');
      (document.querySelector('main') || document.body).prepend(statusNode);
    }
    statusNode.textContent = text;
    statusNode.hidden = !text;
  }
  const isHidden = (data, id) => data.visibility[id] === false || ((id === 'worldbook-growth' || id === 'ai-editor' || (isShare && id === 'douyin-esports')) && !Object.hasOwn(data.visibility, id));
  function apply(data) {
    const order = validOrder(data.order) ? [...data.order, ...ids.filter(id => !data.order.includes(id))] : ids;
    const grouping = validGrouping(data.grouping) ? (data.grouping || defaultGrouping) : defaultGrouping;
    const groupOf = id => grouping.projects[id] ?? defaultGrouping.projects[id];
    if (isRoot) {
      const grouped = document.getElementById('project-groups');
      if(grouped){
        const sections=grouping.order.map(id=>document.getElementById('work-group-'+id)).filter(Boolean);
        arrange(grouped,sections);
        let lastVisible;
        grouping.order.forEach(groupId=>{
          const section=document.getElementById('work-group-'+groupId);
          const members=order.filter(id=>groupOf(id)===groupId);
          const row=section?.querySelector('.business-tags');
          if(row){
            const tags=new Map([...row.querySelectorAll('[data-redbook-project]')].map(tag=>[tag.dataset.redbookProject,tag]));
            arrange(row,members.map(id=>tags.get(id)).filter(Boolean));
          }
          arrange(document.getElementById('group-projects-'+groupId),members.map(id=>cards.get(id)).filter(Boolean));
          const hidden=members.every(id=>isHidden(data,id));
          section?.toggleAttribute('data-redbook-hidden',hidden);
          section?.classList.remove('is-last-visible');
          if(!hidden)lastVisible=section;
        });
        lastVisible?.classList.add('is-last-visible');
      }else{
        const container=document.querySelector('.projects');
        arrange(container,order.map(id=>cards.get(id)).filter(card=>card&&card.parentElement===container));
      }
    }
    ids.forEach(id => {
      const hidden = isHidden(data, id);
      cards.get(id)?.toggleAttribute('data-redbook-hidden', hidden);
      document.querySelectorAll(`.header-shortcuts a[href^="/work/${id}.html"]`).forEach(link => link.toggleAttribute('data-redbook-hidden', hidden));
    });
    if (isRoot) {
      // A project moved out of its business group should not leave a label behind.
      document.querySelectorAll('.business-tag[data-redbook-project]').forEach(tag => {
        const id = tag.getAttribute('data-redbook-project');
        const section = tag.closest?.('.work-group');
        const moved = section && section.id !== 'work-group-' + groupOf(id);
        tag.toggleAttribute('data-redbook-hidden', !ids.includes(id) || moved || isHidden(data, id));
      });
      const none = ids.every(id => isHidden(data, id));
      document.getElementById('work')?.toggleAttribute('data-redbook-hidden', none);
      workLinks.forEach(node => node.toggleAttribute('data-redbook-hidden',none));
    }
  }
  function unavailable(text) {
    configReady = false;
    apply({visibility:Object.fromEntries(ids.map(id=>[id,false]))});
    message(text);
    document.documentElement.classList.remove('redbook-share-pending');
  }
  // Keep each tab's audience in its URL. Never persist or inherit an audience from another tab.
  function prepareLinks() {
    if(!isShare && !preview) return;
    document.querySelectorAll('a[href]').forEach(link => {
      try {
        const url = new URL(link.getAttribute('href'),location.href);
        if(url.origin !== location.origin) return;
        if(!['/','/index.html','/resume.html','/privacy.html'].includes(url.pathname) && !/^\/work\/[a-z-]+\.html$/.test(url.pathname)) return;
        if(isShare) url.searchParams.set('view',token);
        if(preview) url.searchParams.set('admin_preview','1');
        link.setAttribute('href',url.pathname+url.search+url.hash);
      } catch {}
    });
  }
  apply({visibility:{'worldbook-growth':false}});
  let cached = false;
  if(isShare) {
    apply({visibility:Object.fromEntries(ids.map(id=>[id,false]))});
    message('正在载入分享内容…');
  } else {
    try { const last = JSON.parse(localStorage.getItem(key) || 'null'); if (valid(last) && validGrouping(last.grouping)) { apply(last); cached = true; } } catch {}
    if (isRoot && !cached) document.documentElement.classList.add('redbook-visibility-pending');
  }
  let pending = false;
  async function refresh() {
    if (pending) return;
    if(isShare && !tokenValid) {unavailable('此分享链接暂不可用，请联系分享者获取新链接。');return;}
    pending = true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    let missing = false;
    try {
      const configResponse = await fetch('/redbook-config.json?poll='+Date.now(), {cache:'no-store',credentials:'omit',signal:controller.signal});
      if(!configResponse.ok) throw new Error('Configuration unavailable');
      const config=await configResponse.json();
      if(config.schemaVersion!==1 || !['github','gpt'].includes(config.provider) || !Number.isSafeInteger(config.revision) || config.revision<1 || !Array.isArray(config.profiles)) throw new Error('Invalid configuration');
      provider=config.provider;
      let data;
      if(provider==='github') {
        if(isShare) {
          const matches=config.profiles.filter(profile=>profile.token===token);
          const profile=matches.length===1?matches[0]:null;
          if(!profile || profile.enabled!==true) {missing=true;throw new Error('Share unavailable');}
          data=profile;
        } else data=config.default;
      } else {
        const response=await fetch(base+'/api/visibility'+(isShare?'?view='+encodeURIComponent(token):''),{cache:'no-store',credentials:'omit',signal:controller.signal});
        missing=response.status===404;
        if(!response.ok)throw new Error('Configuration unavailable');
        data=await response.json();
      }
      if(!valid(data) || !validOrder(data.order) || !validGrouping(data.grouping))throw new Error('Invalid configuration');
      apply(data);
      configReady = true;
      if(isShare) {
        document.documentElement.classList.remove('redbook-share-pending');
        message(isRoot && ids.every(id => isHidden(data, id)) ? '此分享方案暂未展示项目。' : '');
      } else {try {localStorage.setItem(key,JSON.stringify(data));}catch{}}
      trackInitial();
    } catch {
      // A share never falls back to main-site settings, including after revocation or network failure.
      if(isShare) unavailable(missing?'此分享链接暂不可用，请联系分享者获取新链接。':'分享内容暂时无法载入，请稍后刷新。');
    } finally {clearTimeout(timer);document.documentElement.classList.remove('redbook-visibility-pending');pending = false;}
  }
  function enabled() {
    if (provider !== 'gpt' || !['yuki52.com','www.yuki52.com'].includes(location.hostname) || !configReady) return false;
    if (preview) return false;
    if (navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.globalPrivacyControl) return false;
    try {if(localStorage.getItem('redbook-analytics-disabled') === '1')return false;}catch{}
    return true;
  }
  function source() {
    if(!document.referrer) return 'direct';
    try {
      const host = new URL(document.referrer).hostname.toLowerCase();
      if(['yuki52.com','www.yuki52.com'].includes(host)) return 'internal';
      if(/(^|\.)(google\.[a-z.]+|bing\.com|baidu\.com|sogou\.com|so\.com|search\.yahoo\.com|duckduckgo\.com)$/.test(host)) return 'search';
      return 'referral';
    } catch {return 'direct';}
  }
  function send(kind,path) {
    if(!enabled() || !crypto.randomUUID) return;
    const body = JSON.stringify({id:crypto.randomUUID(),kind,page:path,source:source(),...(isShare?{view:token}:{})});
    void fetch(base+'/api/collect',{method:'POST',body,headers:{'Content-Type':'text/plain;charset=UTF-8'},credentials:'omit',cache:'no-store',keepalive:true}).catch(()=>{});
  }
  function trackInitial() {
    if(provider!=='gpt' || initialTracked || document.hidden || !configReady)return;
    initialTracked = true;
    send('pageview',page);
  }
  void refresh();
  prepareLinks();
  trackInitial();
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){void refresh();trackInitial();}});
  window.addEventListener('pageshow',event=>{if(event.persisted){initialTracked=false;configReady=!isShare;void refresh();trackInitial();}});
  setInterval(()=>{if(!document.hidden)void refresh();},30000);
  if(isRoot)document.addEventListener('click',event=>{
    const link=event.target instanceof Element?event.target.closest('.project-link'):null;
    if(!link || !link.closest('.project') || link.closest('[data-redbook-hidden]'))return;
    const path=new URL(link.href,location.origin).pathname;
    if(ids.some(id=>path===`/work/${id}.html`))send('project_click',path);
  },{capture:true});
})();
