// 首访和重温共用一份长卷，每次从原始模板起笔，不沿用上一轮的遮罩和按钮状态。
(() => {
  const root = document.documentElement;
  const replay = document.querySelector('#replay');
  replay.addEventListener('click', () => {
    if (!root.dataset.entry) playPrologue(true);
  });
  if (root.dataset.entry) playPrologue(false);
  replay.hidden = false;
})();

function playPrologue(replaying) {
  const root = document.documentElement;
  const cover = document.querySelector('#cover');
  const template = document.querySelector('#prologue');
  const scroll = template.content.firstElementChild.cloneNode(true);
  const stage = scroll.querySelector('.moon-stage');
  const aperture = stage.querySelector('.moon-aperture');
  const view = stage.querySelector('.moon-view');
  const verses = [...stage.querySelectorAll('.moon-verse')];
  const chapters = ['金陵', '辞庙', '望月', '春水'];
  const login = stage.querySelector('.moon-login');
  const touch = stage.querySelector('.moon-touch');
  const status = stage.querySelector('.moon-status');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const current = window.createMoonCurrent?.(stage.querySelector('canvas'));
  const farewell = .405;
  // 点月后共用一个时钟：前一镜还在推近时，下一镜已开始展开。
  const revealAt = 6500, endAt = 8100;
  const clamp = n => Math.max(0, Math.min(1, n));
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = (a, b, p) => {
    const t = clamp((p - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  let width, height, active = -1;
  let frame = 0, last = 0, previous = null, elapsed = 0, progress = 0;
  let waitingPreface = false;
  let extent, feather, gap;
  let reach, gold, petals;
  const tideDuration = 2200;
  let tide = 0, tideAtTouch = 0, lightStrength = 1;

  // 月轮升定，金辉先越过山脊，银蓝紧随其后。点得再早也从当下的光色接入下一镜。
  function moonlight(amount, strength = 1) {
    if (amount === tide && strength === lightStrength) return;
    tide = amount;
    lightStrength = strength;
    const bloom = ease(0, .19, tide) * (1 - ease(.2, .68, tide));
    stage.style.setProperty('--silver', ease(.12, .48, tide) * strength);
    stage.style.setProperty('--bloom', bloom * strength);
    stage.style.setProperty('--front', `${tide * 134 - 5}%`);
  }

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
    // 月窗拉开后镜头仍缓缓向前，留出读词的时间，不在两阕间定格。
    const push = motion.matches ? 1 : 1 + .075 * ease(0, endAt, elapsed);
    const size = mix(insetWidth * (1.5 - reveal * .5), fullWidth, finish) * push;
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
    // 先开墨口，再落整行字。
    const edge = (into - out) * 125;
    el.style.maskImage = edge === 125 ? 'none' : `linear-gradient(108deg, #000 ${edge - 23}%, transparent ${edge}%)`;
    el.style.opacity = Math.min(1, (into - out) * 1.8);
    el.style.translate = motion.matches ? 'none' : `0 ${(1 - into - out) * 18}px`;
  }

  function render(p) {
    const birth = ease(.23, .39, p);
    const reveal = ease(farewell, .625, p);
    const finish = ease(.698, .945, p);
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

    reach = 1 - gap * (1 - ease(0, .23, p));
    gold = 1 - ease(.49, .765, p);
    petals = .9 - .9 * ease(.69, .87, p);
    setVerse(0, 1, ease(.175, .265, p));
    setVerse(1, ease(.24, .335, p), ease(.42, .505, p));
    setVerse(2, ease(.505, .58, p), ease(.70, .765, p));
    setVerse(3, ease(.765, .841, p), 0);
    const chapter = p < .23 ? 0 : p < .525 ? 1 : p < .79 ? 2 : 3;
    if (chapter !== active) {
      active = chapter;
      status.textContent = `${chapters[chapter]}。${verses[chapter].querySelector('p:last-child').textContent}`;
    }
  }

  function schedule() {
    if (root.dataset.entry && !waitingPreface && !document.hidden && !frame) frame = requestAnimationFrame(tick);
  }
  function phase(name) {
    root.dataset.entry = name;
    previous = null;
    elapsed = 0;
    schedule();
  }
  // 遮罩揭尽后先停在首页与序章的交界：自动展开小序，合上后再正式进入首页并触发引导。
  function showPreface() {
    if (waitingPreface) return;
    waitingPreface = true;
    cancelAnimationFrame(frame);
    frame = 0;
    // 减少动态时也把遮罩一次性揭尽，让小序背后直接是正式首页。
    if (root.dataset.entry !== 'reveal') root.dataset.entry = 'reveal';
    measureMask();
    openMask(1);
    const finish = () => home();
    try {
      if (typeof window.openPortalPreface === 'function') window.openPortalPreface(finish);
      else finish();
    } catch {
      finish();
    }
  }
  function home() {
    waitingPreface = false;
    cancelAnimationFrame(frame);
    observer.disconnect();
    events.abort();
    guestEntry.showHome();
    cover.querySelector(replaying ? '#replay' : '.brand').focus({preventScroll:true});
  }

  // 读取正式首页中的月心，手机横竖屏切换后仍从同一轮月亮揭开。
  function measureMask() {
    const rect = cover.querySelector('.moon').getBoundingClientRect();
    const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
    extent = Math.hypot(Math.max(x, width - x), Math.max(y, height - y)) + 2;
    feather = Math.min(width, height) * .09;
    scroll.style.setProperty('--home-moon', `${x}px ${y}px`);
    scroll.style.setProperty('--softness', `${feather}px`);
  }
  function openMask(t) {
    scroll.style.setProperty('--hole', `${mix(-feather, extent, ease(0, 1, t))}px`);
  }
  function resize() {
    width = stage.clientWidth;
    height = stage.clientHeight;
    if (!width || !height) return;
    // 首帧在两束金线之间给题签留白，只在尺寸变化时量取宽度。
    gap = Math.min(.86, Math.max(.32, (login.offsetWidth + 48) / width));
    current?.resize(width, height);
    render(progress);
    if (root.dataset.entry === 'reveal') {
      measureMask();
      if (waitingPreface) openMask(1);
    }
    last = -Infinity;
    schedule();
  }

  // 只累计前台时间。点月后不重置 elapsed，遮罩与春水的最后一段推镜重叠。
  function tick(time) {
    frame = 0;
    elapsed += previous === null ? 0 : Math.max(0, time - previous);
    previous = time;
    const state = root.dataset.entry;
    const still = motion.matches;
    if (state === 'depart') {
      progress = farewell * (still ? 1 : ease(0, 3150, elapsed));
      render(progress);
      if (progress === farewell) {
        phase('waiting');
        if (still) moonlight(1);
        touch.hidden = false;
        touch.focus({preventScroll:true});
      } else schedule();
    } else if (state === 'waiting' && tide < 1) {
      moonlight(still ? 1 : clamp(elapsed / tideDuration));
      if (tide < 1) schedule();
    } else if (state === 'window' || state === 'river' || state === 'reveal') {
      if (elapsed >= (still ? 4300 : endAt)) {
        if (!replaying) return showPreface();
        return home();
      }
      if (still) {
        // 减少动态时保留两幅静画，免去推镜和扩散。
        progress = elapsed < 1900 ? .665 : 1;
      } else {
        // 月窗先开，随后减速；江水接住月窗的余势，徐徐铺满全屏。
        progress = farewell + (.665 - farewell) * ease(0, 2700, elapsed)
          + (1 - .665) * ease(2000, 6900, elapsed);
      }
      // 光锋继续向外走，明暗单独收束；不在开窗时倒放变色。
      moonlight(still ? 1 : clamp(tideAtTouch + elapsed / tideDuration), still ? 0 : 1 - ease(420, 2380, elapsed));
      render(progress);
      if (state === 'window' && progress >= .698) root.dataset.entry = 'river';
      if (!still && elapsed >= revealAt) {
        if (state !== 'reveal') {
          root.dataset.entry = 'reveal';
          measureMask();
        }
        openMask((elapsed - revealAt) / (endAt - revealAt));
      }
      schedule();
    }
    if (current && (still || time - last >= 32)) {
      current.draw(still ? 0 : time / 1000, reach, gold, still ? 0 : petals, height * .53, tide);
      last = time;
    }
    if (current && !still && (gold || petals)) schedule();
  }

  const events = new AbortController();
  const options = {signal: events.signal};
  login.addEventListener('click', () => {
    if (root.dataset.entry !== 'login') return;
    if (!replaying) guestEntry.remember();
    login.disabled = true;
    phase('depart');
  }, options);
  touch.addEventListener('click', () => {
    if (root.dataset.entry !== 'waiting') return;
    tideAtTouch = tide;
    touch.hidden = true;
    phase('window');
  }, options);
  document.addEventListener('visibilitychange', () => {
    cancelAnimationFrame(frame);
    frame = 0;
    previous = null;
    schedule();
  }, options);
  motion.addEventListener('change', schedule, options);
  if (replaying) {
    const back = stage.querySelector('.moon-return');
    back.hidden = false;
    back.addEventListener('click', home, options);
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') home();
    }, options);
  } else {
    // 首访时才同步其他标签页的登录状态，避免打断主动重温。
    window.addEventListener('storage', e => {
      if (e.key === guestEntry.key && e.newValue === '1' && root.dataset.entry === 'login') home();
    }, options);
    window.addEventListener('pageshow', e => {
      if ((e.persisted || root.dataset.entry === 'login') && guestEntry.entered()) home();
    }, options);
  }
  const observer = new ResizeObserver(resize);
  root.dataset.entry = 'login';
  cover.inert = true;
  document.dispatchEvent(new Event('portal:pause'));
  view.loading = 'eager';
  template.after(scroll);
  window.scrollTo(0, 0);
  resize();
  observer.observe(stage);
  scroll.classList.add('is-ready');
  if (replaying) login.focus({preventScroll:true});
}
