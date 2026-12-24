// 首帧绘制前判断是否已入境。访客标记只控制序章，不是账号凭证。
const guestEntry = (() => {
  const key = 'liyu-guest-entered';
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  const cookie = `${key}=1; max-age=31536000; path=/; SameSite=Lax${secure}`;
  function hasCookie() {
    try {
      return document.cookie.split(';').some(item => item.trim() === `${key}=1`);
    } catch { return false; }
  }
  function entered() {
    try { if (localStorage.getItem(key) === '1') return true; } catch {}
    try { if (sessionStorage.getItem(key) === '1') return true; } catch {}
    return hasCookie();
  }
  function remember() {
    // 手机端 WebView 或隐私模式可能只允许其中一种存储，三处都写，避免反复弹出访客登录。
    try { localStorage.setItem(key, '1'); } catch {}
    try { sessionStorage.setItem(key, '1'); } catch {}
    try { document.cookie = cookie; } catch {}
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
