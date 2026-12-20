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
  // 长卷脚本未能加载时保留原生首页导航。
  if (!document.querySelector('.moon-scroll.is-ready')) guestEntry.showHome();
});
