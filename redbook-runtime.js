(() => {
  'use strict';
  const base = 'https://redbook-admin.yuki3316950442.chatgpt.site';
  const ids = ['dual-screen', 'ai-game', 'ai-review', 'spring-gala', 'momoyu-ugc'];
  const isRoot = location.pathname === '/' || location.pathname === '/index.html';
  const onRedbook = isRoot || location.pathname === '/resume.html' || /^\/work\/[a-z-]+\.html$/.test(location.pathname);
  if (!onRedbook || window.top !== window.self) return;
  const cards = new Map(ids.map(id => [id, document.getElementById(`project-${id}`)]));
  const style = document.createElement('style');
  style.textContent = '[data-redbook-hidden]{display:none!important}.redbook-visibility-pending .projects{visibility:hidden}';
  document.head.append(style);
  const key = 'redbook-visibility-v1';
  const valid = data => data && Number.isSafeInteger(data.revision) && data.visibility && ids.every(id => typeof data.visibility[id] === 'boolean' || (id === 'momoyu-ugc' && !Object.hasOwn(data.visibility, id)));
  function apply(data) {
    // Legacy cached settings have no order. A malformed order never overrides visibility.
    const order = Array.isArray(data.order) && data.order.length === ids.length && new Set(data.order).size === ids.length && data.order.every(id => ids.includes(id)) ? data.order : ids;
    if (isRoot) {
      const container = document.querySelector('.projects');
      const elements = order.map(id => cards.get(id)).filter(card => card && card.parentElement === container);
      const current = container ? [...container.children].filter(child => elements.includes(child)) : [];
      if (container && elements.some((card, index) => current[index] !== card)) elements.forEach(card => container.appendChild(card));
    }
    ids.forEach(id => {
      const hidden = data.visibility[id] === false;
      cards.get(id)?.toggleAttribute('data-redbook-hidden', hidden);
      document.querySelectorAll(`.header-shortcuts a[href^="/work/${id}.html"]`).forEach(link => link.toggleAttribute('data-redbook-hidden', hidden));
    });
    if (isRoot) {
      const none = ids.every(id => data.visibility[id] === false);
      document.getElementById('work')?.toggleAttribute('data-redbook-hidden', none);
      document.querySelectorAll('.main-nav a[href="#work"], .work-slide').forEach(node => node.toggleAttribute('data-redbook-hidden',none));
    }
  }
  let cached = false;
  try { const last = JSON.parse(localStorage.getItem(key) || 'null'); if (valid(last)) { apply(last); cached = true; } } catch {}
  if (isRoot && !cached) document.documentElement.classList.add('redbook-visibility-pending');
  let pending = false;
  async function refresh() {
    if (pending) return;
    pending = true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(base + '/api/visibility', {cache:'no-store',credentials:'omit',signal:controller.signal});
      if (!response.ok) throw new Error('Configuration unavailable');
      const data = await response.json();
      if (!valid(data)) throw new Error('Invalid configuration');
      apply(data);
      try { localStorage.setItem(key,JSON.stringify(data)); } catch {}
    } catch { /* Retain last known settings, or existing homepage defaults if offline. */ }
    finally { clearTimeout(timer);document.documentElement.classList.remove('redbook-visibility-pending');pending = false; }
  }
  void refresh();
  window.addEventListener('pageshow', event => {if(event.persisted) void refresh();});
  document.addEventListener('visibilitychange', () => {if(!document.hidden) void refresh();});
  setInterval(() => {if(!document.hidden) void refresh();},30000);

  function enabled() {
    if (!['yuki52.com','www.yuki52.com'].includes(location.hostname)) return false;
    if (new URLSearchParams(location.search).get('admin_preview') === '1') return false;
    if (navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.globalPrivacyControl) return false;
    try { if(localStorage.getItem('redbook-analytics-disabled') === '1') return false; } catch {}
    return true;
  }
  function source() {
    if(!document.referrer) return 'direct';
    try {
      const host = new URL(document.referrer).hostname.toLowerCase();
      if(['yuki52.com','www.yuki52.com'].includes(host)) return 'internal';
      if(/(^|\.)(google\.[a-z.]+|bing\.com|baidu\.com|sogou\.com|so\.com|search\.yahoo\.com|duckduckgo\.com)$/.test(host)) return 'search';
      return 'referral';
    } catch { return 'direct'; }
  }
  function send(kind,page) {
    if(!enabled() || !crypto.randomUUID) return;
    const body = JSON.stringify({id:crypto.randomUUID(),kind,page,source:source()});
    void fetch(base + '/api/collect',{method:'POST',body,headers:{'Content-Type':'text/plain;charset=UTF-8'},credentials:'omit',cache:'no-store',keepalive:true}).catch(() => {});
  }
  const page = location.pathname === '/index.html' ? '/' : location.pathname;
  if(document.hidden) {
    const initialView = () => {if(!document.hidden) {send('pageview',page);document.removeEventListener('visibilitychange',initialView);}};
    document.addEventListener('visibilitychange',initialView);
  } else send('pageview',page);
  window.addEventListener('pageshow',event => {if(event.persisted) send('pageview',page);});
  if(isRoot) document.addEventListener('click', event => {
    const link = event.target instanceof Element ? event.target.closest('.project-link') : null;
    if(!link || !link.closest('.project') || link.closest('[data-redbook-hidden]')) return;
    const path = new URL(link.href,location.origin).pathname;
    if(ids.some(id => path === `/work/${id}.html`)) send('project_click',path);
  },{capture:true});
})();
