// 摘句直接取自全文，静态打开首页时也能翻读。换行标出词句，空行分上下片。
const poems = [
  ['虞美人', '春花秋月何时了？往事知多少。\n小楼昨夜又东风，\n故国不堪回首月明中。\n\n雕栏玉砌应犹在，只是朱颜改。\n问君能有几多愁？恰似一江春水向东流。', -1],
  ['相见欢', '无言独上西楼，月如钩。\n寂寞梧桐深院锁清秋。\n\n剪不断，理还乱，是离愁。\n别是一般滋味在心头。', 0],
  ['浪淘沙令', '帘外雨潺潺，春意阑珊。\n罗衾不耐五更寒。\n梦里不知身是客，一晌贪欢。\n\n独自莫凭栏，无限江山。\n别时容易见时难。\n流水落花春去也，天上人间。', 2],
  ['清平乐', '别来春半，触目柔肠断。\n砌下落梅如雪乱，拂了一身还满。\n\n雁来音信无凭，路遥归梦难成。\n离恨恰如春草，更行更远还生。', -1],
];
const find = selector => document.querySelector(selector);
const dialog = find('dialog');
let current = 0;
function turn(step) {
  current = (current + step + poems.length) % poems.length;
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
const canvas = find('canvas');
const context = canvas.getContext('2d');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const motes = Array.from({length:180}, () => ({x:Math.random(), y:Math.random(), speed:Math.random(), size:Math.random()}));
let frame, last = 0;
function resize() {
  canvas.width = canvas.clientWidth;
  canvas.height = canvas.clientHeight;
}
function draw(now) {
  frame = requestAnimationFrame(draw);
  if (now - last < 40) return;
  last = now;
  const {width, height} = canvas;
  const mobile = width <= 740;
  const t = now / 1000;
  context.clearRect(0, 0, width, height);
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
      context.fillRect(p.x*width+Math.sin(t*.25+i)*12, ((p.y-t*.008+1)%1)*height, 1.5, 1.5);
    }
  }
}
function updateMotion() {
  cancelAnimationFrame(frame);
  context.clearRect(0,0,canvas.width,canvas.height);
  if (!document.hidden && !dialog.open && !reduced.matches) frame = requestAnimationFrame(draw);
}
dialog.addEventListener('toggle', updateMotion);
new ResizeObserver(resize).observe(canvas);
reduced.addEventListener('change', updateMotion);
document.addEventListener('visibilitychange', updateMotion);
updateMotion();
