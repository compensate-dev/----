// 首帧绘制前判断是否已入境。访客标记只控制序章，不是账号凭证。
const guestEntry = (() => {
  const key = 'liyu-guest-entered';
  function entered() {
    try { if (localStorage.getItem(key) === '1') return true; } catch {}
    try { return sessionStorage.getItem(key) === '1'; } catch { return false; }
  }
  function remember() {
    try { localStorage.setItem(key, '1'); return; } catch {}
    // 隐私模式下仍可看完整场；能写会话存储时，至少本标签页不用重播。
    try { sessionStorage.setItem(key, '1'); } catch {}
  }
  function showHome() {
    delete document.documentElement.dataset.entry;
    document.querySelector('#cover').inert = false;
    document.querySelector('.moon-scroll')?.remove();
    document.dispatchEvent(new Event('portal:ready'));
  }
  if (!entered()) document.documentElement.dataset.entry = 'login';
  return {key, entered, remember, showHome};
})();

document.addEventListener('DOMContentLoaded', () => {
  const gate = document.querySelector('#inkgate');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  // 长卷脚本未能加载时保留原生首页导航。
  if (!document.querySelector('.moon-scroll.is-ready')) guestEntry.showHome();
  // 由落笔处晕向四边，保留新标签打开、键盘访问与浏览器后退语义。
  for (const link of document.querySelectorAll('.door')) link.addEventListener('click', e => {
    if (motion.matches || e.defaultPrevented || e.button || e.ctrlKey || e.shiftKey || e.altKey || e.metaKey) return;
    e.preventDefault();
    if (gate.classList.contains('flow')) return;
    const box = link.getBoundingClientRect();
    gate.style.left = (e.detail ? e.clientX : box.left + box.width / 2) + 'px';
    gate.style.top = (e.detail ? e.clientY : box.top + box.height / 2) + 'px';
    gate.classList.add('flow');
    setTimeout(() => location.assign(link.href), 550);
  });
  window.addEventListener('pageshow', () => gate.classList.remove('flow'));
});
