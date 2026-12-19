// 同一扇书斋门下，书架、画廊与习作案各自保留阅读位置。
(() => {
  const q = selector => document.querySelector(selector);
  const hall = q('.ink-hall');
  const track = q('.ink-track');
  const strip = q('.ink-strip');
  const detail = q('.ink-detail');
  const zoom = q('.ink-zoom');
  const desk = q('.workshop');
  const heading = q('.studyhead');
  const home = q('.study-lobby');
  const nav = q('.hallbar [aria-current]');
  const works = [
    ['flight-05','春花秋月','虞美人','行气与疏密',
      '几行小字纵向排布，行与行之间留着整齐的白。细看「春花秋月」，四字笔画多少不同，落在一行里却有相近的分量。',
      '先用淡铅笔标出每行的中轴。连写「春花秋月」，让「月」稍窄一些，再退开看四个字的重心。'],
    ['added-03','水长东','相见欢','提按与舒展',
      '这列字在狭长的纸面上起伏。「水」的左右两笔向外舒开，和上面较紧凑的字形成对照，行末因而有了余韵。',
      '单练「水」字。先立稳中间的竖钩，再向两边铺开撇捺；捺脚稍按，向右缓缓提锋。'],
    ['added-06','四十年来','破阵子','方圆与重心',
      '开头的「四」围合，「十」却只用横竖两笔撑开空间。一密一疏，字形换了，纵向的重心依然相接。',
      '写两遍「四十」。第一遍刻意放慢，找出「四」的中心；第二遍让「十」的竖画从这条中线上落下。'],
    ['flight-11','晚来风','相见欢','两行相让',
      '两列字并置，长笔偶尔探进列间，又给邻字留下余地。把视线放在两行之间，白处也有宽窄变化。',
      '先只临右列，再补左列。写到向外伸展的笔画时，看看对面有没有长笔相迎，让其中一笔收短。'],
    ['added-08','五更寒','浪淘沙令','收放与转折',
      '从「五」到「更」，横画之间的空白逐渐收窄。到「寒」字，宝盖下的笔画聚拢，撇捺又向两边舒开。',
      '把「五更寒」写进三个等高的格子。先找准「五」的上下两横，再看「更」的撇从哪里穿出，最后给「寒」字下方的两点留出余地。'],
    ['flight-04','小楼昨夜','虞美人','中宫与外势',
      '「小」两侧的点画间隔开阔，接到笔画繁密的「楼」，一行字忽然收紧。左右两列的墨色彼此呼应。',
      '试写「小楼」。「小」的中竖定好方向，再落两旁的点；「楼」的木旁略窄，右半边收在同一重心周围。'],
    ['added-09','无限江山','浪淘沙令','疏密与呼应',
      '「限」字左右紧凑，接着的「江」「山」笔画渐少。尤其是「山」的几笔，把上面密密的字势轻轻放开。',
      '单临「江山」。写「江」时，把三点水的末笔向右上提，接住「工」的起笔。再把「山」的中竖对准上一字的重心。'],
    ['flight-07','何时了','虞美人','轻重与节拍',
      '「春花秋月何时了」连成一线，字身时宽时窄。末尾的「了」笔画很少，曲线的长短就格外显眼。',
      '连临「何时了」三次。每次只改变「了」的收笔长度，比较哪一遍与前两个字衔接最自然。'],
    ['flight-08','朱颜改','虞美人','密处留白',
      '「朱」的撇捺向两侧展开，到了「颜」，笔画多了，字的外轮廓却没有随之胀大。细看两字之间的留白，能看出这一收一放。',
      '先写「朱」定下这一行的宽度。写到「颜」时，把左右两部分靠拢，留出横画间的细白；「改」的末捺再舒展开。'],
    ['flight-14','故国不堪','虞美人','字距与连势',
      '两行行书的落笔有轻重变化。相邻的字很少完全粘连，笔锋离纸的地方，仍能看出下一笔的去向。',
      '取「故国不堪」四字。每写完一字，笔尖在空中顺势移到下一字的起点，让字断开，动作连着走。']
  ].map(([image,title,tune,focus,comment,tip]) => ({
    src:`../assets/image/calligraphy-${image}.png`,title,tune,focus,comment,tip
  }));
  const wrap = i => (i % works.length + works.length) % works.length;
  const number = n => String(n).padStart(2,'0');
  let current = 0, sample = 0, step = 1, offset = 0, goal = 0, frame = 0, lastTime = 0;
  let drag, suppressClick = false, lastView;
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  const mounts = [];

  // 只保留视窗附近的七轴。越过一轴时复用最远的画框，长时间浏览也不增加节点。
  function paint() {
    const center = Math.round(offset);
    for (let i = center - 3; i <= center + 3; i++) {
      const el = mounts[((i % 7) + 7) % 7];
      const n = wrap(i), work = works[n];
      if (el.index !== n) {
        el.index = n;
        el.querySelector('img').src = work.src;
        el.querySelector('strong').textContent = work.title;
        el.querySelector('small').textContent = work.tune;
        el.querySelector('b').textContent = number(n+1);
        el.setAttribute('aria-label',`赏析《${work.tune}》${work.title}，${work.focus}`);
        el.dataset.silk = n % 3;
      }
      const diff = i - offset, distance = Math.min(1,Math.abs(diff));
      el.style.transform = `translate3d(calc(-50% + ${diff*step}px),-50%,0) scale(${1-.12*distance})`;
      el.style.opacity = 1 - .24*distance;
      el.tabIndex = i === center ? 0 : -1;
    }
    current = wrap(center);
    const counter = q('.ink-number');
    const value = `${number(current+1)}　/　${works.length}`;
    if (counter.textContent !== value) counter.textContent = value;
  }
  function animate(time) {
    frame = 0;
    const delta = Math.max(0,time-lastTime);
    lastTime = time;
    offset += (goal-offset)*(1-Math.exp(-delta/74));
    if (Math.abs(goal-offset)<.002 || reduced.matches || drag) offset = goal;
    paint();
    if (offset!==goal) frame=requestAnimationFrame(animate);
    else lastTime=0;
  }
  function move(target) {
    goal=target;
    if (!frame) {
      lastTime=performance.now();
      frame=requestAnimationFrame(animate);
    }
  }
  function mountGallery() {
    if (!mounts.length) {
      for(let i=0;i<7;i++) {
        const mount = document.createElement('button');
        mount.type='button';
        mount.className='ink-mount';
        mount.innerHTML='<span class="ink-paper"><img alt="" draggable="false"><span class="ink-colophon"><b></b><strong></strong><small></small></span></span>';
        mount.onclick=event=>{
          if (!suppressClick || event.detail===0) inspect(mount.index);
        };
        mounts.push(mount);
        strip.append(mount);
      }
      new ResizeObserver(()=>{
        if (!hall.hidden) measure();
      }).observe(track);
    }
    measure();
  }
  function measure() {
    step=mounts[0].offsetWidth + Math.min(56,Math.max(18,track.clientWidth*.038));
    paint();
  }
  function showSample() {
    const work=works[sample];
    q('#brush').dataset.focus=work.focus;
    q('.ink-example img').src=work.src;
    q('.ink-example span').textContent=`《${work.tune}》${work.title}　·　${work.focus}`;
  }
  function setZoom(on) {
    zoom.setAttribute('aria-pressed',String(on));
    zoom.setAttribute('aria-label',on?'还原墨迹':'放大墨迹');
    q('.ink-zoom-hint').textContent=on?'－ 轻点还原':'＋ 轻点放大';
    q('.ink-view').scrollTop=0;
  }
  function inspect(n) {
    current=wrap(n);
    offset=goal=current;
    if(!hall.hidden)paint();
    const work=works[current];
    q('.ink-zoom img').src=work.src;
    q('.ink-zoom img').alt=`${work.tune}·${work.title} 书法习帖`;
    q('.ink-index').textContent=`习帖　${number(current+1)} / ${works.length}　·　${work.tune}`;
    q('#ink-work-title').textContent=work.title;
    q('.ink-focus').textContent=work.focus;
    q('.ink-tip').textContent=work.tip;
    q('.ink-comment').textContent=work.comment;
    if(!detail.open)detail.showModal();
    setZoom(false);
    detail.scrollTop=q('.ink-notes').scrollTop=0;
  }
  zoom.onclick=e=>{
    const img=q('.ink-zoom img'), box=img.getBoundingClientRect();
    const ratio=e.detail ? Math.max(0,Math.min(1,(e.clientY-box.top)/box.height)) : .5;
    setZoom(zoom.getAttribute('aria-pressed')!=='true');
    const view=q('.ink-view');
    view.scrollTop=ratio*img.offsetHeight-view.clientHeight/2;
  };
  q('.ink-close').onclick=()=>detail.close();
  q('.ink-example').onclick=()=>inspect(sample);
  q('.ink-notes a').onclick=()=>{
    if(lastView==='grade' && sample!==current)window.ciStudio.choose('brush');
    sample=current;
    showSample();
    detail.close();
  };
  q('.ink-heading a').onclick=()=>{ sample=current; showSample(); };
  for(const area of [hall,detail]){
    const advance=dir=>area===detail?inspect(current+dir):move(Math.round(goal)+dir);
    area.querySelector('.ink-prev').onclick=()=>advance(-1);
    area.querySelector('.ink-next').onclick=()=>advance(1);
    area.addEventListener('keydown',e=>{
      if(e.altKey||e.ctrlKey||e.metaKey)return;
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
        e.preventDefault();
        if (e.target.closest('.ink-mount')) track.focus({preventScroll:true});
        advance(e.key==='ArrowLeft'?-1:1);
      }else if(e.key==='Enter' && e.target===track)inspect(current);
    });
  }
  let wheelAt=-Infinity, wheelDirection=0, wheelTravel=0;
  track.addEventListener('wheel',e=>{
    if(e.ctrlKey)return;
    const delta=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
    if(!delta)return;
    e.preventDefault();
    const now=performance.now();
    const direction=Math.sign(delta);
    const fresh=now-wheelAt>180 || direction!==wheelDirection;
    wheelTravel+=Math.abs(delta)*(e.deltaMode===1?32:e.deltaMode===2?step:1);
    if(fresh || wheelTravel>=Math.min(step*.65,120)){
      move(Math.round(goal)+direction);
      wheelTravel=0;
    }
    wheelAt=now;
    wheelDirection=direction;
  },{passive:false});
  track.onpointerdown=e=>{
    if(!e.isPrimary || e.button!==0)return;
    suppressClick=false;
    drag={id:e.pointerId,x:e.clientX,origin:offset};
  };
  track.onpointermove=e=>{
    if(e.pointerId!==drag?.id)return;
    const dx=e.clientX-drag.x;
    if(!suppressClick && Math.abs(dx)<6)return;
    if(!suppressClick)track.setPointerCapture(e.pointerId);
    suppressClick=true;
    move(drag.origin-dx/step);
  };
  track.onlostpointercapture=track.onpointercancel=track.onpointerup=e=>{
    if(e.pointerId!==drag?.id)return;
    if(suppressClick){
      const dx=drag.x-e.clientX;
      move(Math.round(goal+(Math.abs(dx)>25 ? .23*Math.sign(dx):0)));
    }
    drag=null;
  };
  track.onpointerleave=()=>{if(!suppressClick)drag=null};

  const routes=new Map(Object.entries({brush:'brush','brush/grade':'grade',write:'write','作词':'write',voice:'voice',library:'voice',practice:'home',home:'home'}));
  function route() {
    let hash=location.hash.slice(1);
    try { hash=decodeURIComponent(hash); } catch { hash='home'; }
    const recite=new URLSearchParams(location.search).has('recite');
    const view=routes.get(hash) || (recite?'voice':'home');
    if(lastView===view)return;
    window.ciStudio.leave();
    for (const dialog of document.querySelectorAll('dialog[open]'))dialog.close();
    // close 事件在下一帧才触发，先把共用的练习区从吟诵弹窗移回书案。
    const practice=q('.ci-rehearsal .desk');
    if(practice)desk.append(practice);
    lastView=view;
    document.body.dataset.study=view;
    document.body.id='library';
    home.hidden=view!=='home';
    hall.hidden=view!=='brush';
    desk.hidden=heading.hidden=!['grade','write'].includes(view);
    nav.href='#home';
    nav.textContent=view==='home'?'词学书斋':'← 返回书斋';
    document.title=`${({home:'词学书斋',brush:'墨迹长廊',grade:'书法评鉴',write:'填词写作',voice:'吟诵书架'})[view]}｜一梦江愁`;
    document.querySelector('meta[name=theme-color]').content=view==='voice'?'#682b30':'#f2ecd9';
    if(view==='voice')window.dispatchEvent(new Event('ci:voice'));
    if(view==='brush')mountGallery();
    if(!desk.hidden){
      heading.querySelector('h1').textContent=view==='write'?'填词写作':'书法评鉴';
      heading.querySelector('a').hidden=view==='write';
      if(view==='grade')showSample();
      window.ciStudio.choose(view==='write'?'write':'brush');
    }
    window.scrollTo({top:0,left:0,behavior:'instant'});
  }
  window.addEventListener('hashchange',route);
  document.addEventListener('DOMContentLoaded',route,{once:true});
})();
