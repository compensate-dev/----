// 月下长卷：滚动位置是唯一的叙事时钟，选章、倒卷、返回页面都走同一条时间线。
(() => {
  const scroll = document.querySelector('.moon-scroll');
  const stage = scroll.querySelector('.moon-stage');
  const aperture = stage.querySelector('.moon-aperture');
  const view = stage.querySelector('.moon-view');
  const verses = [...stage.querySelectorAll('.moon-verse')];
  const tabs = [...stage.querySelectorAll('.moon-index button')];
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const current = window.createMoonCurrent(stage.querySelector('canvas'));
  const stops = [0, .405, .665, 1];
  const clamp = n => Math.max(0, Math.min(1, n));
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = (a, b, p) => {
    const t = clamp((p - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  let width, height, travel, active = -1;
  let visible = false, dirty = true, frame = 0, last = 0;
  let reach, gold, petals;

  // 图中宫阙在 (69%, 32%)，人物在 (40%, 32%)。从宫阙拉远，纳入人影和窗棂。
  function compose(radius, y, reveal, finish) {
    aperture.style.visibility = reveal > 0 ? 'visible' : 'hidden';
    if (!reveal) return;
    const portrait = matchMedia('(max-aspect-ratio: 1/1)').matches;
    const feather = 1 + 23 * Math.sin(reveal * Math.PI) + 65 * Math.sin(finish * Math.PI);
    aperture.style.setProperty('--aperture', `${radius * reveal + feather / 2}px`);
    aperture.style.setProperty('--feather', `${feather}px`);

    const fullWidth = portrait ? Math.max(width, height * .82) : Math.max(width * .84, height * .97);
    const insetWidth = Math.min(height * .71, width * 1.08);
    const size = mix(insetWidth * (1.5 - reveal * .5), fullWidth, finish);
    const startX = width / 2 - size * mix(.69, .55, reveal);
    const endX = portrait ? Math.max(width - size, width / 2 - size * .54) : width - size;
    const startY = y - size * mix(.32, .38, reveal) * 1280 / 1380;
    const endY = portrait ? 0 : Math.min(0, height - size * 1280 / 1380) * .11;
    view.style.width = `${size}px`;
    view.style.transform = `translate3d(${mix(startX,endX,finish)}px,${mix(startY,endY,finish)}px,0)`;
  }

  function setVerse(index, into, out) {
    const el = verses[index];
    const show = into > 0 && out < 1;
    el.style.visibility = show ? 'visible' : 'hidden';
    el.inert = !show || into < .6 || out > .4;
    if (!show) return;
    // 先开墨口，再落整行字，回滚时按原笔路收拢。
    const edge = (into - out) * 125;
    el.style.maskImage = edge === 125 ? 'none' : `linear-gradient(108deg, #000 ${edge - 23}%, transparent ${edge}%)`;
    el.style.opacity = Math.min(1, (into - out) * 1.8);
    el.style.translate = motion.matches ? 'none' : `0 ${(1 - into - out) * 18}px`;
  }

  function render(p) {
    const birth = ease(.23, .39, p);
    const reveal = ease(.45, .625, p);
    const finish = ease(.72, .945, p);
    const pass = ease(.17, .38, p);
    const y = height * mix(.53, .365, birth);
    const moon = Math.min(height * .158, width * .23) * birth;
    const windowRadius = Math.min(height * .233, width * .366);
    const radius = mix(mix(moon, windowRadius, reveal), Math.hypot(width / 2, height - y) + 2, finish);
    stage.style.setProperty('--axis-y', `${y}px`);
    stage.style.setProperty('--diameter', `${radius * 2}px`);
    stage.style.setProperty('--birth', birth);
    stage.style.setProperty('--pass', pass);
    stage.style.setProperty('--open', ease(.565, .625, p));
    stage.style.setProperty('--finish', finish);
    compose(radius, y, reveal, finish);

    reach = .53 + .47 * ease(0, .23, p);
    gold = 1 - ease(.49, .765, p);
    petals = .9 - .9 * ease(.69, .87, p);
    setVerse(0, 1, ease(.175, .265, p));
    setVerse(1, ease(.24, .335, p), ease(.445, .525, p));
    setVerse(2, ease(.525, .61, p), ease(.71, .778, p));
    setVerse(3, ease(.815, .942, p), 0);
    const chapter = p < .23 ? 0 : p < .525 ? 1 : p < .79 ? 2 : 3;
    if (chapter !== active) {
      if (active >= 0) tabs[active].removeAttribute('aria-current');
      tabs[chapter].setAttribute('aria-current', 'step');
      active = chapter;
    }
    const interval = stops.findIndex(stop => stop > p);
    const part = interval < 0 ? 3 : interval - 1 + (p - stops[interval - 1]) / (stops[interval] - stops[interval - 1]);
    stage.style.setProperty('--read', `${part / 3 * 100}%`);
  }

  function tick(time) {
    frame = 0;
    if (dirty) render(clamp(-scroll.getBoundingClientRect().top / travel));
    if (dirty || time - last >= 32) {
      current.draw(motion.matches ? 0 : time / 1000, reach, gold, motion.matches ? 0 : petals, height * .53);
      last = time;
    }
    dirty = false;
    if (!motion.matches && (gold || petals)) schedule();
  }
  function schedule() {
    if (visible && !document.hidden && !frame) frame = requestAnimationFrame(tick);
  }
  function update() {
    dirty = true;
    schedule();
  }
  function resize() {
    width = stage.clientWidth;
    height = stage.clientHeight;
    travel = Math.max(1, scroll.offsetHeight - height);
    current.resize(width, height);
    update();
  }
  function go(i) {
    const top = scroll.getBoundingClientRect().top + window.scrollY + stops[i] * travel;
    window.scrollTo({top, behavior: motion.matches ? 'instant' : 'smooth'});
  }
  tabs.forEach((button, i) => button.addEventListener('click', () => go(i)));
  scroll.classList.add('is-ready');
  resize();
  new ResizeObserver(resize).observe(stage);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  }, {rootMargin:'100px 0px'}).observe(scroll);
  window.addEventListener('scroll', update, {passive:true});
  window.addEventListener('pageshow', update);
  document.addEventListener('visibilitychange', update);
  motion.addEventListener('change', update);
})();
