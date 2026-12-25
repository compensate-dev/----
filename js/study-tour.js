// 首页游览和三门练习各记一次，直接进评鉴也算书法这一次。
(() => {
  const q = selector => document.querySelector(selector);
  const doors = q('#doors');
  const tour = document.createElement('dialog');
  tour.id = 'study-tour';
  tour.setAttribute('aria-labelledby','tour-title');
  tour.setAttribute('aria-describedby','tour-copy');
  tour.innerHTML = `
    <div class="tour-light" aria-hidden="true"></div>
    <section class="tour-note">
      <header><span class="tour-name"></span><button type="button" class="tour-skip">跳过引导</button></header>
      <div aria-live="polite" aria-atomic="true">
        <h2 id="tour-title"></h2><p id="tour-copy"></p>
      </div>
      <footer>
        <span class="tour-count"></span>
        <button type="button" class="tour-prev">上一步</button>
        <button type="button" class="tour-next" autofocus>下一步</button>
      </footer>
    </section>`;
  document.body.append(tour);
  const note = q('.tour-note'), light = q('.tour-light');
  const next = q('.tour-next'), prev = q('.tour-prev');
  const seen = new Set();
  const labels = {brush:'书法评鉴', write:'填词写作', voice:'吟诵练习'};
  const lessons = {
    portal: [
      ['#doors .story','先读生平叙事','从金陵走到汴京，看看李煜经历了什么，才写下「故国不堪回首月明中」。'],
      ['#doors .study','再入词学书斋','带着他的故事，听一阕词，临一幅字，或选个词牌，写下自己的心事。'],
      ['#doors .objects','最后逛文创雅集','从词中走回日常。挑一枚月钩梧桐签，或把「煜」字小印收入案头，留作纪念。'],
      ['.ai-guide-seal','有疑问，问 AI 梦客','右下角这方朱印会陪你走遍全站。读到不懂的词句、想对读两阕词、做随堂小测，点它就能问，还能点「听」让它把回答读出来。']
    ],
    brush: [
      ['.ink-mount[tabindex="0"]','选一幅习帖','拖动展墙或滚轮换帖。点开作品，放大看笔画，读赏析和临写提示。'],
      ['.ink-modes','从总览找帖','点「总览」看全部作品，选中一幅就能细读。点「展墙」回到这里。'],
      ['.ink-options a','给临作请评','选好范帖后，点「临作 · AI 评鉴」上传照片。确认评鉴后，可看笔画、结体和章法三项建议。'],
      ['.ink-enter','走进三维回廊','想换个视角，可以从这里进入回廊，边走边赏帖。随时可返回二维展厅。']
    ],
    grade: [
      ['.ink-example','对照原帖','点开原帖看章法和用笔。照着临写后，把纸面放平，拍下整幅作品。'],
      ['#drop','放上你的临作','点击选图或拖入照片。预览时，检查四边是否完整、字迹是否清晰。'],
      ['#review','请李煜评鉴','确认后才会发送照片。批笺会从笔画、结体和章法三个方面给出建议。']
    ],
    write: [
      ['.cw-book[aria-current=true] .cw-binding','挑选词牌','左右滑动，点封面读谱。也可打开「词牌总目」，按字数选调。'],
      ['.cw-leaf .cw-line','读懂一句词','上面是范词，下面是平仄。「中」可平可仄，斜线处稍停。点一句，还能看它和哪些字押韵。','folio'],
      ['.cw-start','选好范围再落笔','双调可以只练上片或下片，也可以写全阕。点「依谱填词」，每种练习的草稿会分别保存在本机。','folio'],
      ['.cw-reference .cw-line','边写边校谱','用标点或换行分句，连写会按谱断句。朱底提示平仄不合，点字就能回到原稿修改。','draft'],
      ['#review','请李煜评分','写满四个汉字就能送评。读完意象、措辞、章法三项批笺，还可切回词谱继续改稿。','draft']
    ],
    voice: [
      ['.ci-catalogue','找到想读的词','打开词集总目，输入词牌或记得的一句词，就能找到篇目。'],
      ['.ci-volume[aria-pressed=true] .ci-cover','选词展卷','左右滑动，点中间的书册展卷。也可用方向键选词，回车打开。'],
      ['.ci-read-aloud','先听范读','点「朗读本阕」听一遍，留意句中停顿和句尾收音。'],
      ['.ci-train','自己读一遍','点「吟诵练习」打开录音页，也可以导入已有的音频。'],
      ['#voice .tools','录下自己的声音','点击「开始录音」，读完再点结束，时长 2 至 90 秒。录音留在本机，评分只分析节奏和音量。','rehearsal'],
      ['#review','查看节奏建议','点这里查看时长、停连和强弱的分析。再听听自己的录音，试着调整换气的位置。','rehearsal']
    ]
  };
  let course, steps, index, stage, target, frame, queued, origin;
  const clamp = (v, min, max) => Math.max(min,Math.min(max,v));
  const resize = new ResizeObserver(schedule);
  function schedule() {
    if (target && !frame) frame = requestAnimationFrame(layout);
  }
  function layout() {
    frame = 0;
    if (!target || !tour.open) return;
    let box = target.getBoundingClientRect();
    if (!box.width || !box.height) return stop();
    const w = tour.clientWidth, h = tour.clientHeight, gap = h < 380 ? 11 : 18, margin = 12;
    if (doors && (box.top < 8 || box.bottom > h-8)) {
      target.scrollIntoView({block:'end',behavior:'instant'});
      box = target.getBoundingClientRect();
    }
    note.classList.toggle('tour-tall-target',!doors && box.height > 80 && box.width < w * .32);
    const width = note.offsetWidth, height = note.offsetHeight;
    let x = clamp(box.left-9,4,w-4), y = clamp(box.top-8,4,h-4);
    let right = clamp(box.right+9,4,w-4), bottom = clamp(box.bottom+8,4,h-4);
    const cx = (x+right)/2, cy = (y+bottom)/2;
    let left = clamp(cx-width/2,margin,w-width-margin);
    let top = clamp(cy-height/2,margin,h-height-margin);
    const verticalSpace = height + gap + margin, sideSpace = width + gap + margin;
    let side;
    if (h-bottom >= verticalSpace) { top = bottom+gap; side = 'below'; }
    else if (y >= verticalSpace) { top = y-height-gap; side = 'above'; }
    else if (w-right >= sideSpace) { left = right+gap; side = 'right'; }
    else if (x >= sideSpace) { left = x-width-gap; side = 'left'; }
    else if (cy < h/2) {
      top = h-height-margin;
      bottom = Math.min(bottom,top-gap);
      side = 'below';
    } else {
      top = margin;
      y = Math.max(y,top+height+gap);
      side = 'above';
    }
    Object.assign(light.style,{left:x+'px',top:y+'px',width:Math.max(1,right-x)+'px',height:Math.max(1,bottom-y)+'px'});
    note.dataset.side = side;
    note.style.setProperty('--tip-x',clamp(cx-left,24,width-24)+'px');
    note.style.setProperty('--tip-y',clamp(cy-top,24,height-24)+'px');
    note.style.left = left+'px';
    note.style.top = top+'px';
  }

  function preview(to) {
    if (stage === to) return;
    if (tour.open) tour.close();
    if (course === 'write') window.ciCompose.preview(to);
    if (course === 'voice') {
      if (to === 'rehearsal') q('.ci-train').click();
      else if (stage === 'rehearsal') q('.ci-rehearsal').close();
    }
    stage = to;
  }
  function step(n) {
    if (n >= steps.length) return stop();
    index = n;
    const [selector,title,copy,scene] = steps[n];
    // 导引走到梦客一步时同步放出朱印，其余步骤仍让出画面。
    tour.dataset.spot = selector === '.ai-guide-seal' ? 'guide' : '';
    if (doors) window.LiyuGuideContext?.refresh?.();
    preview(scene);
    resize.disconnect();
    target = q(selector);
    if (!target?.getClientRects().length) return stop();
    q('#tour-title').textContent = title;
    q('#tour-copy').textContent = copy;
    q('.tour-count').textContent = `${n+1}  /  ${steps.length}`;
    prev.hidden = !n;
    const last = n === steps.length-1;
    next.textContent = last ? '我知道了' : '下一步 →';
    if (doors) {
      const skip = q('.tour-skip');
      skip.hidden = last;
      skip.textContent = '跳过引导';
      q('.tour-name').textContent = `推荐游览　·　${['叙事','词学','文创','梦客'][n]}`;
    }
    const rect = target.getBoundingClientRect();
    if (!doors && (rect.top < 8 || rect.bottom > innerHeight-8))
      target.scrollIntoView({block:'center',behavior:'instant'});
    if (!tour.open) tour.showModal();
    next.focus({preventScroll:true});
    resize.observe(note);
    resize.observe(target);
    layout();
  }
  function stop() {
    cancelAnimationFrame(queued);
    cancelAnimationFrame(frame);
    frame = 0;
    resize.disconnect();
    target = null;
    if (!course) return;
    if (tour.open) tour.close();
    delete tour.dataset.spot;
    if (doors) window.LiyuGuideContext?.refresh?.();
    preview(undefined);
    if (!doors) window.scrollTo({top:origin.y,behavior:'instant'});
    origin.el?.focus({preventScroll:true});
    course = null;
  }
  function start(view) {
    const name = view === 'grade' ? 'brush' : view;
    if (!lessons[view] || seen.has(name)) return;
    // 加入梦客一步算新版导引，老访客也再看一遍完整导览，之后照旧只出现一次。
    const key = 'liyu:study-tour:' + (view === 'portal' ? 'portal2' : name);
    try { if (localStorage.getItem(key)) return; }
    catch { try { if (sessionStorage.getItem(key)) return; } catch {} }
    queued = requestAnimationFrame(() => {
      if (q('dialog[open]')) return;
      if (doors) {
        if (document.hidden || q('html[data-entry],html[data-passage],#cover[inert]')) return;
      } else if (document.body.dataset.study !== view) return;
      if (view === 'brush' && q('.ink-hall:is(.is-walking,.is-grid,.approaching),.ink-enter:disabled')) return;
      if (view === 'write' && q('#ci-cabinet').hidden) return;
      course = name;
      steps = lessons[view];
      origin = {el:document.activeElement,y:scrollY};
      if (view === 'write') window.ciCompose.preview();
      if (!doors) q('.tour-name').textContent = labels[name]+'　·　初识';
      step(0);
      if (!tour.open) return;
      document.fonts.ready.then(schedule);
      seen.add(name);
      try { localStorage.setItem(key,'1'); }
      catch { try { sessionStorage.setItem(key,'1'); } catch {} }
    });
  }
  next.onclick = () => {
    if (index === steps.length-1) stop();
    else step(index+1);
  };
  prev.onclick = () => step(index-1);
  q('.tour-skip').onclick = stop;
  tour.oncancel = e => { e.preventDefault(); stop(); };
  tour.onkeydown = e => {
    e.stopPropagation();
    if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
    if (e.key === 'Escape') { e.preventDefault(); stop(); }
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (!doors || index < steps.length-1) step(index+1);
    }
    if (e.key === 'ArrowLeft' && index) { e.preventDefault(); step(index-1); }
  };
  window.addEventListener('resize',schedule);
  document.addEventListener('scroll',schedule,true);
  window.addEventListener('pagehide',stop);
  if (doors) {
    // 等访客序章彻底退场，再量取首页三个真实入口的位置。
    const welcome = () => start('portal');
    document.addEventListener('portal:ready',welcome);
    document.addEventListener('portal:pause',stop);
    document.addEventListener('visibilitychange',() => { if (!document.hidden) welcome(); });
    // 已入境访客不走序章，也要看到一次新版首页导览（含梦客一步）。
    requestAnimationFrame(() => requestAnimationFrame(welcome));
  } else window.studyTour = {start,stop};
})();
