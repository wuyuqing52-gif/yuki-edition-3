/* Load only the source pages needed by this inline view. All artwork stays in shared assets. */
(() => {
  const page=Math.max(1,Math.min(64,Number(new URLSearchParams(location.search).get('inlinePage'))||1));
  const original=XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open=function(method,url,...args){
    const address=new URL(url,location.href);
    if(address.origin===location.origin&&address.pathname.endsWith('/assets/header.json')) url=`./headers/page-${String(page).padStart(2,'0')}.json`;
    return original.call(this,method,url,...args);
  };
})();
