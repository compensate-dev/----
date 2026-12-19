// 初览时保留整幅，放大后让所点的笔画尽量落在视窗正中。
window.createInkZoom = function createInkZoom(dialog) {
  const button = dialog.querySelector('.ink-zoom');
  const image = button.querySelector('img');
  const hint = dialog.querySelector('.ink-zoom-hint');
  const pane = document.createElement('span');
  pane.className = 'ink-viewport';
  image.draggable = false;
  button.append(pane);
  pane.append(image);
  let enlarged = false, drag, moved = false;

  function reset() {
    enlarged = false;
    drag = null;
    moved = false;
    button.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-label', `放大墨迹：${image.alt}`);
    button.classList.remove('ink-panning');
    image.style.removeProperty('width');
    image.style.removeProperty('height');
    pane.scrollTo(0, 0);
    hint.textContent = '＋ 轻点放大';
  }

  function enlarge(event) {
    if (!image.complete || !image.naturalWidth) return;
    const box = pane.getBoundingClientRect();
    const fit = Math.min(box.width / image.naturalWidth, box.height / image.naturalHeight);
    const w = image.naturalWidth * fit, h = image.naturalHeight * fit;
    // object-fit 留白不计入定位；窄长的单列字帖可以放得更大。
    const scale = Math.min(8, Math.max(2.5, box.width / w, box.height / h));
    const fraction = (point, origin, size, extent) => event.detail === 0
      ? .5 : Math.max(0, Math.min(1, .5 + (point - origin - size / 2) / extent));
    const x = fraction(event.clientX, box.left, box.width, w);
    const y = fraction(event.clientY, box.top, box.height, h);
    enlarged = true;
    button.setAttribute('aria-pressed', 'true');
    button.setAttribute('aria-label', `还原墨迹：${image.alt}。可拖动或用方向键查看细节`);
    hint.textContent = '拖动看细节　·　轻点还原';
    image.style.width = `${w * scale}px`;
    image.style.height = `${h * scale}px`;
    pane.scrollTo(x * w * scale - pane.clientWidth / 2, y * h * scale - pane.clientHeight / 2);
  }

  button.addEventListener('click', event => {
    if (moved && event.detail) return;
    if (enlarged) reset();
    else enlarge(event);
  });

  // 触屏沿用浏览器的惯性滚动；鼠标、触控笔用抓取手势平移。
  button.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    moved = false;
    if (!enlarged || event.pointerType === 'touch') return;
    drag = { id:event.pointerId, x:event.clientX, y:event.clientY, left:pane.scrollLeft, top:pane.scrollTop };
  });
  button.addEventListener('pointermove', event => {
    if (event.pointerId !== drag?.id) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!moved) {
      if (Math.hypot(dx, dy) < 4) return;
      button.setPointerCapture(event.pointerId);
      button.classList.add('ink-panning');
      moved = true;
    }
    pane.scrollTo(drag.left - dx, drag.top - dy);
  });
  function release(event) {
    if (event.pointerId !== drag?.id) return;
    drag = null;
    button.classList.remove('ink-panning');
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(type, release);
  }
  button.addEventListener('keydown', event => {
    if (!enlarged || event.altKey || event.ctrlKey || event.metaKey) return;
    const delta = { ArrowLeft:[-72,0], ArrowRight:[72,0], ArrowUp:[0,-72], ArrowDown:[0,72] }[event.key];
    if (!delta && event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    if (delta) pane.scrollBy(...delta);
    else reset();
  });
  // 旋转设备时重新适配整张画面，不沿用上一次视口的像素尺寸。
  new ResizeObserver(() => {
    if (enlarged) reset();
  }).observe(button);
  return reset;
};
