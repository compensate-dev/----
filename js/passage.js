// 首页落墨，分页面揭卷。只在本标签页传递一次目的地，不改链接、历史或登录标记。
(() => {
  const root = document.documentElement;
  const key = 'liyu-portal-passage';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let timer;

  function clear() {
    clearTimeout(timer);
    document.querySelector('.door.is-departing')?.classList.remove('is-departing');
    delete root.dataset.passage;
    delete root.dataset.portal;
    delete root.dataset.feather;
  }

  function prepare(portal) {
    root.dataset.portal = portal;
    if ('registerProperty' in CSS && CSS.supports('mask-image', 'radial-gradient(black, transparent)')) {
      root.dataset.feather = '';
    }
  }

  // 恢复历史快照时不能带回覆盖全屏的最后一帧。
  window.addEventListener('pagehide', clear);
  if (document.currentScript.hasAttribute('data-home')) {
    const gate = document.querySelector('#inkgate');
    for (const link of document.querySelectorAll('#doors a[data-portal]')) {
      link.addEventListener('click', event => {
        if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey ||
            event.altKey || event.shiftKey || reduced.matches || link.target || link.hasAttribute('download')) return;
        if (root.dataset.passage) {
          event.preventDefault();
          return;
        }
        const from = link.querySelector('.emblem').getBoundingClientRect();
        const portal = link.dataset.portal;
        prepare(portal);
        // 让转场圆窗从真实图标起步，兼容手机竖排、滚动位置以及键盘激活。
        const to = gate.firstElementChild.getBoundingClientRect();
        if (!to.width) return clear();
        gate.style.setProperty('--dx', `${from.left + from.width / 2 - to.left - to.width / 2}px`);
        gate.style.setProperty('--dy', `${from.top + from.height / 2 - to.top - to.height / 2}px`);
        gate.style.setProperty('--ratio', from.width / to.width);
        gate.style.setProperty('--origin', `${from.left + from.width / 2}px ${from.top + from.height / 2}px`);
        event.preventDefault();
        link.classList.add('is-departing');
        root.dataset.passage = 'leave';
        timer = setTimeout(() => {
          try {
            sessionStorage.setItem(key, JSON.stringify({ portal, url:link.href, time:Date.now() }));
          } catch { /* 禁用存储时仍能正常到达。 */ }
          timer = setTimeout(clear, 3500); // 停止加载或取消导航时恢复首页
          location.assign(link.href);
        }, 460);
      });
    }
    return;
  }

  // 在首帧绘制前接住上一页的圆窗。刷新、历史回退和分支直达不播放。
  let trip;
  try {
    const saved = sessionStorage.getItem(key);
    if (!saved) return;
    sessionStorage.removeItem(key);
    trip = JSON.parse(saved);
  } catch { return; }
  if (reduced.matches || trip?.url !== location.href || Date.now() - trip.time > 10000 ||
      performance.getEntriesByType('navigation')[0]?.type !== 'navigate') return;
  prepare(trip.portal);
  root.dataset.passage = 'hold';
  // 从可绘制的第一帧开始计时，避免网络、样式表或主线程阻塞吃掉动画。
  requestAnimationFrame(() => {
    if (root.dataset.passage === 'hold') timer = setTimeout(clear, 3500);
  });
  document.addEventListener('DOMContentLoaded', () => {
    // 脚本及首屏布局就绪即可揭幕，不等视频、画廊与序列帧全部加载。
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (root.dataset.passage !== 'hold') return;
      if (reduced.matches) return clear();
      clearTimeout(timer);
      root.dataset.passage = 'reveal';
      timer = setTimeout(clear, 1100);
    }));
  }, {once:true});
})();
