// 摘句直接取自全文，静态打开首页时也能翻读。换行标出词句，空行分上下片。
const poems = [
  ['虞美人', '春花秋月何时了？往事知多少。\n小楼昨夜又东风，\n故国不堪回首月明中。\n\n雕栏玉砌应犹在，只是朱颜改。\n问君能有几多愁？恰似一江春水向东流。', 2],
  ['相见欢', '无言独上西楼，月如钩。\n寂寞梧桐深院锁清秋。\n\n剪不断，理还乱，是离愁。\n别是一般滋味在心头。', 0],
  ['浪淘沙令', '帘外雨潺潺，春意阑珊。\n罗衾不耐五更寒。\n梦里不知身是客，一晌贪欢。\n\n独自莫凭栏，无限江山。\n别时容易见时难。\n流水落花春去也，天上人间。', 2],
  ['清平乐', '别来春半，触目柔肠断。\n砌下落梅如雪乱，拂了一身还满。\n\n雁来音信无凭，路遥归梦难成。\n离恨恰如春草，更行更远还生。', -1],
];
const find = selector => document.querySelector(selector);
const dialog = find('#poem-leaf');
const guide = find('#study-tour');
const cover = find('#cover');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const verse = find('#verse');
let coverVisible = true;
let current = 0;
let leafChangedAt = performance.now();
document.body.dataset.leaf = current;

// 金霞由江面升起，银辉自月心散开，烟雨斜落，梅色从枝头洇入。
// 只在揭色时临时铺第二张画，前景舟、雁与粒子始终在原处。
const masked = 'registerProperty' in CSS && CSS.supports('mask-image', 'radial-gradient(black, transparent)');
let sky = find('.poem-sky');
let previousSky, wash, lettering;
function finishWash() {
  if (!wash) return;
  wash.cancel();
  wash = null;
  previousSky.remove();
  previousSky = null;
  sky.classList.remove('arriving');
}
function changeSky() {
  // 连点时沿用正在扩张的光晕，不逐帧堆叠整屏山水，也不闪回中间的整幕。
  if (wash && wash.effect.getComputedTiming().progress < .35) {
    sky.dataset.sky = current;
    if (previousSky.dataset.sky === sky.dataset.sky) finishWash();
    return;
  }
  finishWash();
  if (reduced.matches || dialog.open || document.hidden) {
    sky.dataset.sky = current;
    return;
  }
  previousSky = sky;
  sky = previousSky.cloneNode(true);
  sky.dataset.sky = current;
  previousSky.after(sky);
  if (masked) sky.classList.add('arriving');
  wash = sky.animate(masked ? [
    {'--wash': '0%'}, {'--wash': '136%'}
  ] : [{opacity: 0}, {opacity: 1}], {
    duration: 1750, easing: 'cubic-bezier(.25,.48,.33,1)', fill: 'both'
  });
  wash.onfinish = event => {
    if (event.target === wash) finishWash();
  };
}

// 每阕留九秒。手动翻页或从全词、序章返回后，重新留出完整的阅读时间。
let carouselTimer;
function canPlay() {
  return coverVisible && !cover.inert && !document.documentElement.dataset.entry &&
    !document.hidden && !dialog.open && !guide?.open && !document.querySelector('.ai-guide-root.is-open');
}
// 停在读者发问的这一阕，避免回答未到，首页已经自动换词。
document.addEventListener('guide:visibility', syncCarousel);
function syncCarousel() {
  clearTimeout(carouselTimer);
  const playing = canPlay() && !reduced.matches;
  verse.setAttribute('aria-live', playing ? 'off' : 'polite');
  if (playing) carouselTimer = setTimeout(() => {
    if (canPlay() && !reduced.matches) turn(1);
  }, 9000);
}

function turn(step) {
  current = (current + step + poems.length) % poems.length;
  leafChangedAt = performance.now();
  document.body.dataset.leaf = current;
  changeSky();
  syncCarousel();
  find('.pager b').textContent = String(current + 1).padStart(2, '0');
  find('.pager').style.setProperty('--progress', `${(current + 1) / poems.length * 100}%`);
  const [title, content, line] = poems[current];
  find('#verse span').textContent = content.split('\n').at(line);
  find('#tune').textContent = title;
  if (dialog.open) showPoem();
  lettering?.cancel();
  if (!reduced.matches && !dialog.open) {
    lettering = verse.animate([
      {opacity: 0, transform: `translateX(${step * 16}px)`},
      {opacity: 1, transform: 'none'}
    ], {duration: 680, easing: 'cubic-bezier(.2,.6,.25,1)'});
  }
}
find('.prev').onclick = find('.backward').onclick = () => turn(-1);
find('.next').onclick = find('.forward').onclick = () => turn(1);
document.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.repeat) return;
  if (cover.inert || guide?.open || (!dialog.open && !coverVisible)) return;
  if (dialog.open && find('#read').hidden) return;
  if (event.key === 'ArrowLeft') turn(-1);
  if (event.key === 'ArrowRight') turn(1);
});
// 只识别横向滑动，保留长文纵向滚动和双指缩放。
for (const area of [find('.scene'), dialog]) {
  let start;
  area.addEventListener('touchstart', e => {
    start = e.touches.length === 1 ? e.touches[0] : null;
  }, {passive:true});
  area.addEventListener('touchend', e => {
    if (!start || (dialog.open && find('#read').hidden)) return;
    const end = e.changedTouches[0];
    const dx = end.clientX - start.clientX;
    if (Math.abs(dx) > Math.max(48, Math.abs(end.clientY - start.clientY)*2)) turn(dx < 0 ? 1 : -1);
    start = null;
  });
}
function openLeaf(title, content, isIntro = false) {
  find('#source').textContent = isIntro ? '李煜词境' : '南唐 · 李煜';
  find('#heading').textContent = title;
  find('#text').textContent = content;
  find('#text').classList.toggle('prose', isIntro);
  find('#read').hidden = isIntro;
  if (!isIntro) {
    const firstLine = content.split(/[，。？、！]/, 1)[0];
    find('#read').href = `pages/learn.html?read=${encodeURIComponent(firstLine)}#voice`;
  }
  if (!dialog.open) {
    dialog.showModal();
    updateMotion();
  }
  dialog.scrollTop = 0;
}
function showPoem() {
  const [title, content] = poems[current];
  openLeaf(title, content.replace('？恰似','？\n恰似'));
}
find('#verse').onclick = showPoem;
const preface = '李煜写水，有两种声音。\n\n“车如流水马如龙”，是《望江南》里梦回上苑的喧闹。到了《虞美人》，同一个“流”字落在全词最后，眼前只剩一江春水。\n\n从金陵到汴京，隔着一场故国之梦。读他的生平，看词里的物象，或在书斋里亲手写下一句，都可以从这里开始。';
function openPreface() {
  openLeaf('一梦江愁 · 小序', preface, true);
}
find('#about').onclick = openPreface;
// 首访序章遮罩揭尽后，正式进入首页前先展开小序；合上后再由序章放行首页引导。
window.openPortalPreface = onClose => {
  if (!dialog) { onClose?.(); return; }
  const finish = () => {
    dialog.removeEventListener('close', finish);
    onClose?.();
  };
  dialog.addEventListener('close', finish);
  try {
    openPreface();
  } catch {
    dialog.removeEventListener('close', finish);
    onClose?.();
  }
};
dialog.onclick = event => {
  if (event.target !== dialog) return;
  const rect = dialog.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
};

// 首页曲目只在正式首页播放。离开时记下断点并暂停，回来仍从原位置继续；不干预子页音乐逻辑。
const audio = find('audio');
const music = find('#music');
const homeAudio = {
  time: 'liyu-home-audio-time',
  playing: 'liyu-home-audio-playing',
  volume: 'liyu-audio-volume'
};
const readSession = key => {
  try { return sessionStorage.getItem(key); } catch { return null; }
};
const writeSession = (key, value) => {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, String(value));
  } catch {}
};
let desiredPlaying = readSession(homeAudio.playing) !== 'false';
let homeVisible = !document.documentElement.dataset.entry;
let leavingHome = false, playToken = 0, autoplayBlocked = false, checkpoint = -1;

function savedPosition() {
  const position = Number(readSession(homeAudio.time) || 0);
  return Number.isFinite(position) && position > 0 ? position : 0;
}
function savePosition(includeZero = false) {
  if (!Number.isFinite(audio.currentTime)) return;
  if (audio.currentTime > 0 || includeZero) writeSession(homeAudio.time, audio.currentTime.toFixed(3));
}
function restorePosition() {
  const position = savedPosition();
  if (!(position > 0) || audio.readyState < 1) return;
  if (Number.isFinite(audio.duration) && position >= audio.duration - 1.5) {
    try { audio.currentTime = 0; } catch {}
    return;
  }
  const last = Number.isFinite(audio.duration) ? Math.max(0, audio.duration - .08) : position;
  try { audio.currentTime = Math.min(position, last); } catch {}
}
function showPlayback() {
  const playing = !audio.paused && !audio.ended;
  music.setAttribute('aria-pressed', String(playing));
  find('#sound').textContent = playing ? '暂停' : autoplayBlocked ? '点击开启' : '听曲';
}
function startPlayback() {
  desiredPlaying = true;
  writeSession(homeAudio.playing, 'true');
  if (leavingHome || !homeVisible) return;
  const token = ++playToken;
  const play = () => {
    if (token !== playToken || leavingHome || !desiredPlaying || !homeVisible) return;
    restorePosition();
    const result = audio.play();
    result?.then(() => {
      if (token !== playToken) return;
      autoplayBlocked = false;
      showPlayback();
    }).catch(error => {
      if (token !== playToken || error?.name === 'AbortError') return;
      autoplayBlocked = true;
      showPlayback();
    });
  };
  if (audio.readyState >= 1) play();
  else {
    audio.addEventListener('loadedmetadata', play, { once: true });
    if (audio.networkState === 0 || audio.error) audio.load();
  }
}
function pausePlayback({ rememberState = true } = {}) {
  playToken++;
  savePosition();
  if (rememberState) {
    desiredPlaying = false;
    writeSession(homeAudio.playing, 'false');
  }
  audio.pause();
  showPlayback();
}
function enterHome() {
  homeVisible = true;
  leavingHome = false;
  audio.volume = Number(readSession(homeAudio.volume) ?? .45);
  if (desiredPlaying) startPlayback();
  else {
    if (audio.readyState >= 1) restorePosition();
    else audio.addEventListener('loadedmetadata', restorePosition, { once: true });
    showPlayback();
  }
}
function leaveHome() {
  if (!homeVisible) return;
  homeVisible = false;
  leavingHome = true;
  playToken++;
  savePosition();
  writeSession(homeAudio.playing, desiredPlaying ? 'true' : 'false');
  audio.pause();
  showPlayback();
}

audio.onplaying = () => {
  autoplayBlocked = false;
  checkpoint = audio.currentTime;
  showPlayback();
};
audio.onplay = showPlayback;
audio.onpause = () => {
  if (!leavingHome) savePosition();
  showPlayback();
};
audio.ontimeupdate = () => {
  if (leavingHome || audio.paused) return;
  if (checkpoint >= 10 && audio.currentTime + 5 < checkpoint) {
    writeSession(homeAudio.time, '0');
    checkpoint = 0;
    return;
  }
  if (Math.abs(audio.currentTime - checkpoint) >= .75) {
    checkpoint = audio.currentTime;
    savePosition();
  }
};
audio.onerror = () => {
  autoplayBlocked = true;
  find('#sound').textContent = '重试';
  music.setAttribute('aria-pressed', 'false');
};
music.onclick = () => {
  autoplayBlocked = false;
  if (audio.paused) startPlayback();
  else pausePlayback();
};
document.addEventListener('pointerdown', event => {
  if (autoplayBlocked && desiredPlaying && homeVisible && !event.target.closest('#music,a[href]')) startPlayback();
}, { passive: true });
document.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
  if (autoplayBlocked && desiredPlaying && homeVisible && !event.target.closest('button,a,input,textarea,select')) startPlayback();
});
document.addEventListener('portal:ready', enterHome);
document.addEventListener('portal:pause', () => {
  homeVisible = false;
  if (!audio.paused) pausePlayback({ rememberState: false });
});
if (homeVisible) enterHome();
window.addEventListener('pagehide', () => {
  leaveHome();
  dialog.close();
});
window.addEventListener('pageshow', event => {
  if (event.persisted && !document.documentElement.dataset.entry) enterHome();
});

// 水面反光、疏雨与落梅共用一层画布。切到后台或选择减少动态效果时停止绘制。
const canvas = find('.painting canvas');
const context = canvas.getContext('2d');
const motes = Array.from({length:180}, () => ({x:Math.random(), y:Math.random(), speed:Math.random(), size:Math.random()}));
const scene = find('.scene');
const painting = find('.painting');
const boat = find('.boat');
let boatX, boatY, boatWidth;
let parTargetX = 0, parTargetY = 0, parX = 0, parY = 0;
let frame, last = 0;
function resize() {
  canvas.width = canvas.clientWidth;
  canvas.height = canvas.clientHeight;
  // 用画面中的实测船宽作标尺，避免每帧读取布局。
  boatX = boat.offsetLeft;
  boatY = boat.offsetTop;
  boatWidth = boat.offsetWidth;
}

function resetParallax() {
  parTargetX = parTargetY = parX = parY = 0;
  ['far','moon','bird','boat','city','light'].forEach(name => {
    painting.style.removeProperty(`--par-${name}-x`);
    painting.style.removeProperty(`--par-${name}-y`);
  });
}

function updateParallax() {
  const set = (name, x, y) => {
    painting.style.setProperty(`--par-${name}-x`, `${(-parX * x).toFixed(2)}px`);
    painting.style.setProperty(`--par-${name}-y`, `${(-parY * y).toFixed(2)}px`);
  };
  set('far', 7, 4);
  set('moon', 16, 8);
  set('bird', 13, 6);
  set('boat', 19, 8);
  set('city', 23, 9);
  set('light', 10, 5);
}

// 第一幕·虞美人：东风托起金尘，江水把月色拉成一条条向东的流金。
function drawSpringCurrent(ctx, width, height, t, enter) {
  const mobile = width <= 740;
  const axis = width * (mobile ? .76 : .73);
  const riverY = height * (mobile ? .76 : .59);
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.lineCap = 'round';

  // 江流：贴着原有水纹横向游走，不新增水面，只让春水有方向。
  for (let i = 0; i < 8; i++) {
    const travel = (t * (.05 + i * .004) + i * .137) % 1;
    const y = riverY + height * (.012 + i * .013);
    const span = width * (.1 + i * .018);
    const x = axis - width * .04 - (1 - travel) * width * (.46 + i * .035);
    const grad = ctx.createLinearGradient(x - span, y, x + span, y);
    grad.addColorStop(0, 'rgba(255,235,180,0)');
    grad.addColorStop(.5, `rgba(255,213,136,${.23 * enter * Math.sin(travel * Math.PI)})`);
    grad.addColorStop(1, 'rgba(255,235,180,0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 1 + i * .12;
    ctx.beginPath();
    ctx.moveTo(x - span, y);
    ctx.bezierCurveTo(x - span * .35, y - 5, x + span * .32, y + 6, x + span, y + 1);
    ctx.stroke();
  }

  // 东风：月前几缕断续风带，缓慢穿城而过。
  for (let i = 0; i < 4; i++) {
    const x = width * (.4 + i * .115) + Math.sin(t * .16 + i) * 18;
    const y = height * (.18 + i * .077) + (mobile ? height * .085 : 0);
    const len = width * (.11 + i * .013);
    ctx.setLineDash([len * .34, len * .12, len * .09, len * .15]);
    ctx.lineDashOffset = -t * (11 + i * 3.5);
    ctx.strokeStyle = `rgba(244,210,143,${(.105 + i * .018) * enter})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x - len, y + Math.sin(t * .4 + i) * 7);
    ctx.bezierCurveTo(x - len * .32, y - 24, x + len * .34, y + 25, x + len, y - 3);
    ctx.stroke();
  }

  // 飞絮：极轻的春日金尘随风横渡，和第四幕成片落梅区分。
  ctx.setLineDash([]);
  for (let i = 0; i < 34; i++) {
    const p = motes[118 + i];
    const x = ((p.x + t * (.014 + p.speed * .025)) % 1) * width;
    const y = (p.y + Math.sin(t * .32 + i * 1.7) * .018) * height;
    ctx.globalAlpha = (.2 + p.size * .5) * (.45 + .55 * Math.sin(t * (.55 + p.speed) + i) ** 2) * enter;
    ctx.fillStyle = '#ffe2a0';
    ctx.beginPath();
    ctx.arc(x, y, .55 + p.size * 1.25, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// 梧桐叶：五裂叶形加叶脉与细柄，确保它看起来是秋梧，而非另一片花瓣。
function drawWutongLeaf(ctx, x, y, size, rotation, alpha, tone) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.scale(size, size);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = tone;
  ctx.beginPath();
  ctx.moveTo(0, .92);
  ctx.lineTo(-.12, .5);
  ctx.bezierCurveTo(-.34, .66, -.52, .62, -.5, .4);
  ctx.lineTo(-.96, .28);
  ctx.lineTo(-.5, .15);
  ctx.lineTo(-.7, -.12);
  ctx.lineTo(-.35, -.02);
  ctx.lineTo(-.34, -.4);
  ctx.lineTo(-.09, -.17);
  ctx.lineTo(0, -.72);
  ctx.lineTo(.09, -.17);
  ctx.lineTo(.34, -.4);
  ctx.lineTo(.35, -.02);
  ctx.lineTo(.7, -.12);
  ctx.lineTo(.5, .15);
  ctx.lineTo(.96, .28);
  ctx.lineTo(.5, .4);
  ctx.bezierCurveTo(.52, .62, .34, .66, .12, .5);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(250,217,154,.34)';
  ctx.lineWidth = .045;
  ctx.beginPath();
  ctx.moveTo(0, .46);
  ctx.lineTo(0, -.46);
  ctx.moveTo(0, .22);
  ctx.lineTo(-.56, .25);
  ctx.moveTo(0, .22);
  ctx.lineTo(.56, .25);
  ctx.moveTo(0, .05);
  ctx.lineTo(-.36, -.1);
  ctx.moveTo(0, .05);
  ctx.lineTo(.36, -.1);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(93,57,29,.72)';
  ctx.lineWidth = .075;
  ctx.beginPath();
  ctx.moveTo(0, .68);
  ctx.quadraticCurveTo(.06, 1, .18, 1.12);
  ctx.stroke();
  ctx.restore();
}

// 第二幕·相见欢：冷露、梧桐叶与若断若续的“离愁丝”，把“理还乱”画出来。
function drawAutumnThought(ctx, width, height, t, enter) {
  const mobile = width <= 740;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.lineCap = 'round';

  // 离愁丝：几根细线在右上相缠，时聚时散；不形成写实蛛网。
  for (let i = 0; i < 5; i++) {
    const baseY = height * (.2 + i * .09) + (mobile ? height * .09 : 0);
    ctx.strokeStyle = `rgba(196,215,210,${(.075 + i * .013) * enter})`;
    ctx.lineWidth = .72;
    ctx.setLineDash([18 + i * 3, 9, 5, 13 + i]);
    ctx.lineDashOffset = t * (i % 2 ? 1 : -1) * (7 + i * 1.6);
    ctx.beginPath();
    for (let k = 0; k <= 38; k++) {
      const u = k / 38;
      const x = width * (.43 + u * .58);
      const y = baseY
        + Math.sin(u * Math.PI * 2.2 + t * .21 + i * 1.2) * (mobile ? 10 : 17 + i * 2)
        + Math.sin(u * Math.PI * 4.8 - i * .8 - t * .07) * (mobile ? 3 : 6);
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // 一处回环：像剪不断的线头，在月中和树影之间轻轻呼吸。
  ctx.setLineDash([]);
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = `rgba(218,208,176,${.07 * enter})`;
    ctx.lineWidth = .7;
    ctx.beginPath();
    for (let k = 0; k <= 72; k++) {
      const a = k / 72 * Math.PI * 4.2 + i * 2.1;
      const r = (mobile ? 12 : 19) + i * 6 + Math.sin(a * 2 + t * .18) * (4 + i);
      const x = width * (mobile ? .78 : .82) + Math.cos(a) * r * 1.35 + i * 9;
      const y = height * (mobile ? .37 : .42) + Math.sin(a) * r + Math.sin(t * .3 + i) * 5;
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // 梧桐叶：只在右半庭院旋落，保留左侧题字的可读留白。
  const tones = ['#b68853', '#daa668', '#a57650', '#efd191'];
  for (let i = 0; i < (mobile ? 9 : 15); i++) {
    const p = motes[28 + i];
    const phase = (p.y + t * (.07 + p.speed * .075)) % 1;
    const x = (p.x * (mobile ? .34 : .42) + (mobile ? .62 : .52)
      + Math.sin(t * (.42 + p.speed) + i) * .034 + phase * .03) * width;
    const y = (-.08 + phase * 1.16) * height;
    const fade = Math.min(1, phase * 9) * Math.min(1, (1 - phase) * 7);
    const size = (mobile ? 5.2 : 7.2) + p.size * (mobile ? 5 : 8.5);
    const rotation = t * (.35 + p.speed * .85) * (i % 2 ? 1 : -1) + i * .7;
    drawWutongLeaf(ctx, x, y, size, rotation, (.43 + p.size * .25) * fade * enter * (mobile ? .72 : 1), tones[i % tones.length]);
  }

  // 清秋疏星留在高处，几颗较亮的星才有细芒。
  for (let i = 0; i < (mobile ? 11 : 22); i++) {
    const p = motes[126 + i];
    const x = (.32 + p.x * .66) * width;
    const y = (.045 + p.y * (mobile ? .38 : .28)) * height;
    const glow = .54 + .46 * Math.sin(t * (.65 + p.speed) + i * 1.9);
    ctx.globalAlpha = glow * (.28 + p.size * .62) * enter;
    ctx.fillStyle = '#e1f2ff';
    const d = .65 + p.size * 1.15;
    ctx.fillRect(x - d / 2, y - d / 2, d, d);
    if (p.size > .82) {
      ctx.globalAlpha *= .52;
      ctx.fillRect(x - .45, y - 2.5 * d, .9, 5 * d);
      ctx.fillRect(x - 1.5 * d, y - .45, 3 * d, .9);
    }
  }
  ctx.restore();
}

// 四阕的倒影与天气同色。梅瓣分向光的花面与背光的薄边，翻转时由宽变窄。
const waterTints = ['#ffdf99', '#c9e4ff', '#bbede6', '#ffcdcb'];
const blossomTints = ['#ffced6', '#ffe6d9', '#f29bad', '#fff3e9'];

// 远岸只见一线月白，近处散成宽窄不一的碎光。相邻的波峰共用一阵起伏。
function drawRiver(ctx, width, height, t, tint, rain, enter) {
  const mobile = width <= 740;
  const horizon = height * (mobile ? .741 : .596) - parY * 4;
  const axis = boatX - parX * 13;
  const depth = height * (mobile ? .117 : .156);
  const spread = Math.min(width * .25, boatWidth * 1.22);
  ctx.save();
  ctx.fillStyle = tint;
  for (let i = 0; i < (mobile ? 88 : 152); i++) {
    const p = motes[i];
    const side = 2 * p.x - 1;
    const crest = Math.sin(p.y * 39 - t * 1.7 + side * 3);
    const glint = .5 + .5 * Math.sin(i + t * (1.1 + p.speed * 1.9) + crest);
    const light = glint * glint * (1 - side * side) * (1 - p.y * p.y);
    if (light < .055) continue;
    const x = axis + side * spread * (.24 + .65 * p.y) + crest * 6;
    const y = horizon + p.y * depth + crest * 1.5;
    const length = (2 + boatWidth * (.02 + .07 * p.y) * p.size) * (.6 + glint);
    const weight = .6 + (p.size + p.y) * .72;
    ctx.globalAlpha = enter * light * (rain ? .32 : .83);
    ctx.beginPath();
    ctx.moveTo(x - length, y);
    ctx.quadraticCurveTo(x, y - weight, x + length, y + crest);
    ctx.quadraticCurveTo(x + length * .25, y + weight, x - length, y);
    ctx.fill();
  }

  // 船身随视差缓动；只画水面向光的一段，不在船边套整圈椭圆。
  const hullX = boatX - boatWidth * .065 - parX * 19;
  const hullY = boatY - boatWidth * .018 - parY * 8;
  ctx.lineCap = 'round';
  ctx.strokeStyle = tint;
  for (let i = 0; i < 8; i++) {
    const p = motes[i + 93];
    const phase = (t * (.15 + p.speed * .05) + i / 8) % 1;
    const span = boatWidth * (.33 + (.29 + p.x * .17) * phase);
    const y = hullY + phase * boatWidth * (.048 + p.y * .03);
    const start = .13 + .35 * p.size;
    const end = start + .32 + p.x * .59;
    ctx.globalAlpha = Math.sin(phase * Math.PI) * enter * (rain ? .23 : .43);
    ctx.lineWidth = 1.25 - phase * .65;
    ctx.beginPath();
    if (i % 2) ctx.ellipse(hullX, y, span, span * .062, 0, start, end);
    else ctx.ellipse(hullX, y, span, span * .06, 0, Math.PI - end, Math.PI - start);
    ctx.stroke();
  }
  if (rain) {
    for (let i = 0; i < (mobile ? 30 : 54); i++) {
      const p = motes[i];
      const phase = (p.speed + t * (.65 + p.size * .52)) % 1;
      const radius = (3 + 13 * p.y) * phase;
      const x = width * ((mobile ? .37 : .32) + p.x * (mobile ? .63 : .68));
      const y = horizon + p.y * depth;
      ctx.globalAlpha = Math.sin(phase * Math.PI) * enter * (.24 + p.size * .32);
      ctx.lineWidth = 1 - phase * .45;
      ctx.beginPath();
      ctx.ellipse(x, y, radius, radius * .16, 0, i, i + 4.8);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawWeather(leaf, width, height, t, enter) {
  const mobile = width <= 740;
  const rain = leaf === 2;
  const tint = waterTints[leaf];
  if (boatWidth) drawRiver(context, width, height, t, tint, rain, enter);
  const petals = leaf === 3 ? (mobile ? 21 : 34) : 0;
  const count = rain ? (mobile ? 110 : motes.length) : (leaf === 1 ? 0 : petals + 40);
  for (let i = 0; i < count; i++) {
    const p = motes[i];
    if (rain) {
      const y = (p.y + t * (.41 + p.speed * .37)) % 1;
      const x = (p.x * width + (1 - y) * height * .16) % width;
      context.fillStyle = tint;
      context.globalAlpha = (.11 + p.size * .25) * enter;
      context.setTransform(1, 0, -.16, 1, x, y * height);
      context.fillRect(0, 0, .55 + p.size * .45, 6 + p.size * 19);
      context.resetTransform();
    } else if (i < petals) {
      const x = (p.x + Math.sin(t * .7 + i) * .035 + 1 - (t * .018) % 1) % 1;
      const y = (p.y + t * (.025 + p.speed * .049)) % 1;
      const roll = Math.sin(t * (1 + p.speed) + i);
      const size = (2 + p.size * 5) * (mobile ? .78 : 1);
      context.globalAlpha = (.26 + p.size * .62) * Math.min(1, y * 9, (1 - y) * 7) * enter;
      context.fillStyle = blossomTints[i % blossomTints.length];
      context.save();
      context.translate(x * width, y * height);
      context.rotate(i + t * .7 + roll * .5);
      context.scale(size, size * (.17 + .83 * Math.abs(roll)));
      context.beginPath();
      context.moveTo(-1, 0);
      context.bezierCurveTo(.2, -.94, 1.12, -.62, .9, .06);
      context.bezierCurveTo(.61, .83, -.38, .48, -1, 0);
      context.fill();
      context.restore();
    } else {
      context.globalAlpha = p.size * (.3 + .25*Math.sin(t+i)) * enter;
      context.fillStyle = tint;
      context.fillRect(p.x*width+Math.sin(t*.25+i)*12, ((p.y+1-(t*.008)%1)%1)*height, 1.5, 1.5);
    }
  }
  if (leaf === 0) drawSpringCurrent(context, width, height, t, enter);
  if (leaf === 1) drawAutumnThought(context, width, height, t, enter);
}

// 换词时承接上一帧各幕的权重，连续快翻也不会闪回完整的一场雨。
const weatherOpacity = poems.map(() => 0);
let weatherFrom = weatherOpacity.slice(), weatherStart = leafChangedAt;
function draw(now) {
  frame = requestAnimationFrame(draw);
  if (now - last < 32) return;
  last = now;
  const {width, height} = canvas;
  parX += (parTargetX - parX) * .075;
  parY += (parTargetY - parY) * .075;
  updateParallax();
  context.clearRect(0, 0, width, height);
  context.save();
  if (weatherStart !== leafChangedAt) {
    weatherFrom = weatherOpacity.slice();
    weatherStart = leafChangedAt;
  }
  const age = Math.max(0, Math.min(1, (now - weatherStart) / 920));
  const fade = age * age * (3 - 2 * age);
  for (let i = 0; i < weatherOpacity.length; i++) {
    const alpha = weatherFrom[i] * (1 - fade) + (i === current ? fade : 0);
    weatherOpacity[i] = alpha;
    if (alpha > .01) drawWeather(i, width, height, now / 1000, alpha);
  }
  context.restore();
}
function updateMotion() {
  syncCarousel();
  cancelAnimationFrame(frame);
  context.clearRect(0,0,canvas.width,canvas.height);
  if (reduced.matches) {
    resetParallax();
    lettering?.cancel();
  }
  if (canPlay() && !reduced.matches) frame = requestAnimationFrame(draw);
  else finishWash();
}

new IntersectionObserver(([entry]) => {
  coverVisible = entry.isIntersecting;
  updateMotion();
}).observe(painting);

scene.addEventListener('pointermove', event => {
  if (reduced.matches || dialog.open) return;
  parTargetX = (event.clientX / innerWidth - .5) * 2;
  parTargetY = (event.clientY / innerHeight - .5) * 2;
}, {passive:true});
scene.addEventListener('pointerleave', () => {
  parTargetX = parTargetY = 0;
});
window.addEventListener('blur', () => {
  parTargetX = parTargetY = 0;
});
dialog.addEventListener('close', updateMotion);
guide?.addEventListener('toggle', updateMotion);
new ResizeObserver(resize).observe(canvas);
reduced.addEventListener('change', updateMotion);
document.addEventListener('visibilitychange', updateMotion);
document.addEventListener('portal:pause', updateMotion);
document.addEventListener('portal:ready', updateMotion);
updateMotion();
