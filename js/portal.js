// 摘句直接取自全文，静态打开首页时也能翻读。换行标出词句，空行分上下片。
const poems = [
  ['虞美人', '春花秋月何时了？往事知多少。\n小楼昨夜又东风，\n故国不堪回首月明中。\n\n雕栏玉砌应犹在，只是朱颜改。\n问君能有几多愁？恰似一江春水向东流。', 2],
  ['相见欢', '无言独上西楼，月如钩。\n寂寞梧桐深院锁清秋。\n\n剪不断，理还乱，是离愁。\n别是一般滋味在心头。', 0],
  ['浪淘沙令', '帘外雨潺潺，春意阑珊。\n罗衾不耐五更寒。\n梦里不知身是客，一晌贪欢。\n\n独自莫凭栏，无限江山。\n别时容易见时难。\n流水落花春去也，天上人间。', 2],
  ['清平乐', '别来春半，触目柔肠断。\n砌下落梅如雪乱，拂了一身还满。\n\n雁来音信无凭，路遥归梦难成。\n离恨恰如春草，更行更远还生。', -1],
];
const find = selector => document.querySelector(selector);
const dialog = find('dialog');
const cover = find('#cover');
let current = 0;
let leafChangedAt = performance.now();
document.body.dataset.leaf = current;
function turn(step) {
  current = (current + step + poems.length) % poems.length;
  leafChangedAt = performance.now();
  document.body.dataset.leaf = current;
  find('.pager b').textContent = String(current + 1).padStart(2, '0');
  find('.pager').style.setProperty('--progress', `${(current + 1) / poems.length * 100}%`);
  const [title, content, line] = poems[current];
  find('#verse span').textContent = content.split('\n').at(line);
  find('#tune').textContent = title;
  if (dialog.open) showPoem();
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    find('#verse').animate([{opacity:0,transform:`translateX(${step*10}px)`},{opacity:1,transform:'none'}],{duration:380});
  }
}
find('.prev').onclick = find('.backward').onclick = () => turn(-1);
find('.next').onclick = find('.forward').onclick = () => turn(1);
document.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.repeat) return;
  if (cover.inert || (!dialog.open && !coverVisible)) return;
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
  find('#read').href = `pages/ci.html#${title}`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
function showPoem() {
  const [title, content] = poems[current];
  openLeaf(title, content.replace('？恰似','？\n恰似'));
}
find('#verse').onclick = showPoem;
find('#about').onclick = () => openLeaf('一梦江愁 · 小序', '李煜写水，有两种声音。\n\n“车如流水马如龙”，是《望江南》里梦回上苑的喧闹。到了《虞美人》，同一个“流”字落在全词最后，眼前只剩一江春水。\n\n从金陵到汴京，隔着一场故国之梦。读他的生平，看词里的物象，或在书斋里亲手写下一句，都可以从这里开始。', true);
dialog.onclick = event => {
  if (event.target !== dialog) return;
  const rect = dialog.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
};

// 与内页共用会话进度。首次来访先静音，等访客主动点曲后再加载音频。
const audio = find('audio');
const music = find('#music');
function savePosition() {
  if (!audio.currentTime) return;
  sessionStorage.setItem('liyu-audio-time', String(audio.currentTime));
  sessionStorage.setItem('liyu-audio-time-at', String(Date.now()));
}
function play() {
  const position = Number(sessionStorage.getItem('liyu-audio-time'));
  audio.volume = Number(sessionStorage.getItem('liyu-audio-volume') ?? .45);
  if (position > 0) audio.currentTime = position;
  audio.play().catch(error => {
    if (error.name !== 'AbortError') find('#sound').textContent = '重试';
  });
}
function showPlayback() {
  music.setAttribute('aria-pressed', String(!audio.paused));
  find('#sound').textContent = audio.paused ? '听曲' : '暂停';
}
audio.onplaying = showPlayback;
audio.onpause = showPlayback;
music.onclick = () => {
  sessionStorage.setItem('liyu-audio-enabled', String(audio.paused));
  if (audio.paused) play();
  else {
    savePosition();
    audio.pause();
  }
};
window.addEventListener('pagehide', () => {
  if (!audio.paused) savePosition();
  audio.pause();
  dialog.close();
});
window.addEventListener('pageshow', () => {
  if (sessionStorage.getItem('liyu-audio-enabled') === 'true') play();
});

// 水面反光、疏雨与落梅共用一层画布。切到后台或选择减少动态效果时停止绘制。
const canvas = find('.painting canvas');
const context = canvas.getContext('2d');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const motes = Array.from({length:180}, () => ({x:Math.random(), y:Math.random(), speed:Math.random(), size:Math.random()}));
const scene = find('.scene');
const painting = find('.painting');
let coverVisible = true;
let parTargetX = 0, parTargetY = 0, parX = 0, parY = 0;
let frame, last = 0;
function resize() {
  canvas.width = canvas.clientWidth;
  canvas.height = canvas.clientHeight;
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
    const x = axis - width * .04 - travel * width * (.46 + i * .035);
    const grad = ctx.createLinearGradient(x - span, x, x + span, x);
    grad.addColorStop(0, 'rgba(255,235,180,0)');
    grad.addColorStop(.5, `rgba(255,226,158,${.17 * enter * (1 - travel * .42)})`);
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
  const tones = ['#b67c3f', '#c08a49', '#966332', '#d09a54'];
  for (let i = 0; i < 17; i++) {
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

  // 清秋冷露：细小菱光缓慢明灭，与第一幕暖金飞絮形成冷暖对照。
  for (let i = 0; i < 24; i++) {
    const p = motes[126 + i];
    const x = (p.x * .68 + .29) * width;
    const y = (.12 + p.y * .48) * height;
    const glow = Math.max(0, Math.sin(t * (.65 + p.speed) + i * 1.9));
    ctx.globalAlpha = glow * (.18 + p.size * .43) * enter;
    ctx.fillStyle = '#c9dfdb';
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    const d = 1 + p.size * 2.4;
    ctx.fillRect(-d / 2, -d / 2, d, d);
    ctx.restore();
  }
  ctx.restore();
}

function draw(now) {
  frame = requestAnimationFrame(draw);
  if (now - last < 32) return;
  last = now;
  const {width, height} = canvas;
  const mobile = width <= 740;
  const t = now / 1000;
  const enter = Math.min(1, (now - leafChangedAt) / 520);
  parX += (parTargetX - parX) * .075;
  parY += (parTargetY - parY) * .075;
  updateParallax();
  context.clearRect(0, 0, width, height);
  context.save();
  // 月下水纹向两侧散开，雨天缩成密集的细圈。
  const rain = current === 2;
  context.strokeStyle = rain ? '#bedddd' : '#fff0bf';
  context.lineWidth = .8;
  for (let i = 0; i < (rain ? 48 : 12); i++) {
    const p = motes[i];
    const phase = (p.speed + t * (rain ? .78 : .17)) % 1;
    const radius = (rain ? 13 : width * .055) * phase;
    const x = width * ((mobile ? .76 : .73) + (p.x - .5) * (rain ? .85 : .32));
    const y = height * ((mobile ? .74 : .595) + p.y * .12);
    context.globalAlpha = Math.sin(phase * Math.PI) * (rain ? .28 : .32);
    context.beginPath();
    context.ellipse(x, y, radius, radius * .13, 0, 0, Math.PI * 2);
    context.stroke();
  }
  context.fillStyle = '#ffe5a2';
  for (const [i, p] of motes.entries()) {
    if (current === 2) {
      const y = (p.y + t * (.41 + p.speed * .37)) % 1;
      const x = (p.x + .1 - y * .1) % 1;
      context.fillStyle = '#c7e3e4';
      context.globalAlpha = .1 + p.size * .23;
      context.setTransform(1, 0, -.18, 1, x * width, y * height);
      context.fillRect(0, 0, .75, 7 + p.size * 22);
      context.resetTransform();
    } else if (current === 3 && i < 34) {
      const x = (p.x + Math.sin(t * .7 + i) * .035 + t * .018) % 1;
      const y = (p.y + t * (.025 + p.speed * .049)) % 1;
      context.globalAlpha = (.24 + p.size * .65) * Math.min(1, (1-y)*7);
      context.fillStyle = '#ffc5a5';
      context.beginPath();
      context.ellipse(x*width, y*height, 1.6+p.size*4, .4+Math.abs(Math.sin(t+i))*2, i+t*.7, 0, Math.PI*2);
      context.fill();
    } else if (i < 76) {
      const x = (mobile ? .76 : .73) + (p.x-.5) * (.09 + p.y * .22);
      const y = (mobile ? .735 : .59) + p.y * .113;
      context.fillStyle = '#ffe5a2';
      context.globalAlpha = Math.max(0, Math.sin(t*(1+p.speed)+i)) * .64 * (1-p.y);
      context.fillRect(x*width + Math.sin(t+i)*6, y*height, 2+p.size*12, 1);
    } else if (i < 116) {
      context.globalAlpha = p.size * (.3 + .25*Math.sin(t+i));
      context.fillStyle = current === 1 ? '#c9dfdb' : '#ffe5a2';
      context.fillRect(p.x*width+Math.sin(t*.25+i)*12, ((p.y-t*.008+1)%1)*height, 1.5, 1.5);
    }
  }
  if (current === 0) drawSpringCurrent(context, width, height, t, enter);
  if (current === 1) drawAutumnThought(context, width, height, t, enter);
  context.restore();
}
function updateMotion() {
  cancelAnimationFrame(frame);
  context.clearRect(0,0,canvas.width,canvas.height);
  if (reduced.matches) {
    resetParallax();
  }
  if (coverVisible && !document.documentElement.dataset.entry && !document.hidden && !dialog.open && !reduced.matches) frame = requestAnimationFrame(draw);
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
dialog.addEventListener('toggle', updateMotion);
new ResizeObserver(resize).observe(canvas);
reduced.addEventListener('change', updateMotion);
document.addEventListener('visibilitychange', updateMotion);
document.addEventListener('portal:pause', updateMotion);
document.addEventListener('portal:ready', updateMotion);
updateMotion();
