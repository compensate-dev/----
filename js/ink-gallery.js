// 弯道上的坐标以展厅宽高为单位。近景拉开间距，折返处收窄，旋转方向随墙面改变。
window.createInkGallery = function (hall, works, inspect) {
  hall.classList.toggle('architecture-only',new URLSearchParams(location.search).has('architecture'));
  const find = selector => hall.querySelector(selector);
  const track = find('.ink-track'), strip = find('.ink-strip'), grid = find('.ink-grid');
  const counter = find('.ink-number'), controls = [...hall.querySelectorAll('[data-mode]')];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const wrap = i => (i % works.length + works.length) % works.length;
  const number = i => String(i + 1).padStart(2, '0');
  const frames = [];
  let position=0, target=0, current=0, frame=0, last=0, drag, moved=false;
  let width, height, compact, spacing, transition, wheelTimer, gridMode=false;
  let walk, loading=false, unavailable=false;
  let introPending=false, dismissIntro;
  function endIntro(){
    introPending=false;
    dismissIntro?.();
    dismissIntro=null;
  }
  function beginIntro(){
    // 只在三维场景就绪且确实切入漫游时落款，平面回退、观庭、总览均不播放。
    if(!introPending || !walk || unavailable || loading || gridMode || hall.hidden ||
      !hall.classList.contains('is-walking') || hall.matches('.is-garden,.architecture-only'))return;
    introPending=false;
    dismissIntro=window.showInkIntro(hall,reduce);
  }
  function inspectWork(index){
    endIntro();
    inspect(index);
  }
  const host=document.createElement('div');
  host.className='ink-world';
  track.append(host);
  const notice=document.createElement('span');
  notice.className='ink-loading';
  notice.setAttribute('role','status');
  notice.hidden=true;
  track.append(notice);
  const hint=find('.ink-navigation p');
  const originalHint=hint.textContent;
  const gardenButton=find('[data-mode=garden]');
  const modes=mode=>controls.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.mode===mode)));
  function garden(enabled){
    if(enabled)endIntro();
    hall.classList.toggle('is-garden',enabled);
    modes(gridMode?'grid':enabled?'garden':'walk');
    find('.ink-prev').setAttribute('aria-label',enabled?'向左移步':'上一幅');
    find('.ink-next').setAttribute('aria-label',enabled?'向右移步':'下一幅');
    const touch=matchMedia('(pointer:coarse), (max-width:760px)').matches;
    hint.textContent=unavailable?originalHint:enabled?(touch?'上下移步 · 左右环顾':'滚轮移步 · 拖动环顾 · Esc 回廊'):
      (touch?'上下滑动行走 · 左右滑动转身':'滚轮行走 · 拖动转身 · 点帖赏析');
  }
  const activeTitle=document.createElement('button');
  activeTitle.type='button';
  activeTitle.className='ink-current-work';
  activeTitle.onclick=()=>{endIntro();walk?.open();};
  find('.ink-navigation div').prepend(activeTitle);
  function startWalk() {
    if(unavailable || loading || walk || gridMode || hall.hidden)return;
    if(location.protocol==='file:' || !window.WebGL2RenderingContext){
      unavailable=true;
      endIntro();
      hint.textContent=location.protocol==='file:'?'平面展览 · 前往在线回廊':'平面展览 · 点开赏析';
      if(location.protocol==='file:'){
        const link=document.createElement('a');
        link.href='http://localhost:53422/pages/learn.html#brush';
        link.textContent='进入三维回廊 ↗';
        hint.replaceChildren(link);
      }
      return;
    }
    loading=true;
    notice.textContent='正在入廊…';
    notice.hidden=false;
    function fail(error){
      if(unavailable)return;
      unavailable=true;
      endIntro();
      console.warn('三维回廊未能载入',error);
      loading=false;
      notice.hidden=true;
      hall.classList.remove('is-walking','is-garden');
      gardenButton.hidden=true;
      hint.textContent=originalHint;
      const old=walk;
      walk=null;
      setTimeout(()=>old?.dispose(),0);
      select(current);
    }
    const script=document.createElement('script');
    script.src='../js/ink-build/hall.js';
    script.onerror=fail;
    script.onload=()=>{
      try{
        walk=window.InkWalk.mount(host,works,{
          ready(){
            if(unavailable)return;
            loading=false;
            notice.hidden=true;
            hall.classList.add('is-walking');
            gardenButton.hidden=false;
            garden(hall.classList.contains('is-garden'));
            updateCurrent(current);
            if(gridMode || hall.hidden)walk.pause();
            else beginIntro();
          },
          garden,change:updateCurrent,inspect:inspectWork,fail
        },current);
      }catch(error){fail(error)}
    };
    document.head.append(script);
  }
  // 每个站点：横向中心、纵向中心、相对高度、画框沿墙转角。
  const path = [
    [-.22,.419,.72,47], [.096,.407,.475,49], [.219,.395,.254,60],
    [.301,.39,.159,-22], [.38,.39,.161,-8], [.47,.39,.18,-13],
    [.58,.392,.216,-19], [.714,.395,.273,-25], [.902,.40,.38,-35],
    [1.205,.412,.575,-41], [1.65,.428,.84,-48]
  ];
  const narrowPath = [
    [-1,.41,.65,50],[-.26,.41,.54,50],[.002,.409,.296,54],
    [.193,.409,.176,-16],[.406,.41,.235,-14],[.744,.416,.39,-28],
    [1.33,.423,.583,-42],[2,.43,.8,-46]
  ];

  function makeFrame(inGrid) {
    const el=document.createElement('button');
    el.type='button';
    el.className=inGrid?'ink-tile':'ink-mount';
    el.innerHTML='<span class="ink-paper"><img alt="" draggable="false"></span>'+
      '<span class="ink-label"><b></b><span><strong><span></span><span></span></strong><small></small></span></span>';
    const [tune,firstLine]=el.querySelectorAll('strong span');
    const item={el, image:el.querySelector('img'), tune, firstLine,
      script:el.querySelector('small'), number:el.querySelector('b')};
    el.onclick=e=>{
      if (transition || (!inGrid && moved && e.detail)) return;
      open(item);
    };
    return item;
  }
  function fill(item, n) {
    if(item.index===n)return;
    const work=works[n];
    item.index=n;
    item.el.dataset.index=n;
    item.el.dataset.paper=n%5;
    // 题签只在词牌与首句之间折行，避免拆开「春花秋月」「林花」等词组。
    const split=work.poemTitle.indexOf('·')+1;
    item.tune.textContent=work.poemTitle.slice(0,split);
    item.firstLine.textContent=work.poemTitle.slice(split);
    item.script.textContent=work.style;
    item.number.textContent=number(n);
    item.el.setAttribute('aria-label',`赏析${work.poemTitle}，${work.style}，第${n+1}幅`);
    item.image.src=work.preview || work.src;
  }
  function updateCurrent(n) {
    current=wrap(n);
    const text=`${number(current)}  /  ${works.length}`;
    if(counter.textContent!==text)counter.textContent=text;
    const work=works[current];
    const title=work.poemTitle;
    if(activeTitle.textContent!==title)activeTitle.textContent=title;
    if(activeTitle.dataset.script!==work.style)activeTitle.dataset.script=work.style;
    const label=`赏析${title}，${work.style}，第${current+1}幅`;
    if(activeTitle.getAttribute('aria-label')!==label)activeTitle.setAttribute('aria-label',label);
    if(gridMode){
      grid.querySelector('[aria-current]')?.removeAttribute('aria-current');
      grid.children[current]?.setAttribute('aria-current','true');
    }
  }
  function paint() {
    const points=compact?narrowPath:path;
    // 手机的主画框在右侧，桌面主画框在左侧。两端只在离开屏幕后复用。
    const origin=compact?5:1;
    const first=Math.floor(position)-origin;
    for(let i=first;i<first+frames.length;i++){
      const item=frames[(i%frames.length+frames.length)%frames.length];
      const d=i-position+origin, k=Math.floor(d), u=d-k;
      const a=points[k], b=points[k+1];
      const el=item.el;
      if(!a || !b) { el.hidden=true; continue; }
      if(el.hidden)el.hidden=false;
      fill(item,wrap(i));
      const x=a[0]+(b[0]-a[0])*u, y=a[1]+(b[1]-a[1])*u;
      const scale=(a[2]+(b[2]-a[2])*u)*2, angle=a[3]+(b[3]-a[3])*u;
      el.style.transform=`translate3d(${x*width}px,${y*height}px,0) translate(-50%,-50%) scale(${scale}) perspective(${height*.88}px) rotateY(${angle}deg)`;
      el.style.zIndex=Math.round(scale*100);
      el.tabIndex=i===Math.round(position)?0:-1;
    }
    updateCurrent(Math.round(position));
  }
  function measure() {
    if(hall.hidden || gridMode || (walk && !loading))return;
    width=track.clientWidth;
    height=track.clientHeight;
    compact=width/height<1.03;
    spacing=Math.max(90,Math.min(width*.19,260));
    track.classList.toggle('is-compact',compact);
    track.style.setProperty('--frame-height',`${height*.5}px`);
    track.style.setProperty('--frame-width',`${Math.min(height*.322,width*(compact ? .43 : .193))}px`);
    paint();
  }
  function tick(time) {
    frame=0;
    const dt=Math.max(0,time-last);
    last=time;
    position+=(target-position)*(1-Math.exp(-dt/124));
    if(Math.abs(target-position)<.001 || drag || reduce.matches)position=target;
    paint();
    if(position!==target)frame=requestAnimationFrame(tick);
  }
  function move(to) {
    if(transition || gridMode)return;
    target=to;
    if(!frame){
      last=performance.now();
      frame=requestAnimationFrame(tick);
    }
  }
  function stop() {
    clearTimeout(wheelTimer);
    cancelAnimationFrame(frame);
    drag=null;
    frame=0;
    transition?.cancel();
    transition=null;
    hall.classList.remove('approaching');
    find('.approached')?.classList.remove('approached');
  }
  function select(n) {
    stop();
    updateCurrent(n);
    position=target=current;
    if(walk && !gridMode && !hall.hidden)walk.resume(current);
    if(!gridMode && !hall.hidden)measure();
  }
  function open(item) {
    const index=item.index;
    endIntro();
    stop();
    if(reduce.matches || gridMode){
      select(index);
      inspect(index);
      return;
    }
    // 在原画框上向前走，避免详情出现前换图或先跳回主展位。
    const el=item.el;
    el.classList.add('approached');
    hall.classList.add('approaching');
    const motion=transition=el.animate([
      {transform:el.style.transform},
      {transform:`translate3d(${width/2}px,${height*.438}px,0) translate(-50%,-50%) scale(1.21) perspective(${height*.88}px) rotateY(0deg)`}
    ],{duration:530,easing:'cubic-bezier(.25,.7,.22,1)',fill:'forwards'});
    motion.onfinish=()=>{
      if(transition!==motion || hall.hidden)return;
      inspect(index);
      select(index);
    };
  }
  function switchMode(toGrid) {
    if(gridMode===toGrid)return;
    endIntro();
    stop();
    if(toGrid && !grid.childElementCount){
      works.forEach((work,i)=>{
        const item=makeFrame(true);
        item.image.loading='lazy';
        fill(item,i);
        grid.append(item.el);
      });
    }
    gridMode=toGrid;
    find('#ink-title').textContent=gridMode?'书法总览':'书法展厅';
    hall.classList.toggle('is-grid',gridMode);
    modes(gridMode?'grid':'walk');
    track.hidden=find('.ink-navigation').hidden=gridMode;
    grid.hidden=!gridMode;
    if(gridMode)walk?.pause();
    else startWalk();
    select(current);
    window.scrollTo({top:0,behavior:'instant'});
    if(!reduce.matches)(gridMode?grid:track).animate([{opacity:.1},{opacity:1}],{duration:370});
  }
  controls.forEach(btn=>btn.onclick=()=>{
    const mode=btn.dataset.mode;
    const entering=mode==='walk' && (gridMode || hall.classList.contains('is-garden'));
    switchMode(mode==='grid');
    if(!gridMode && walk && !loading)walk.viewGarden(mode==='garden');
    if(entering && !unavailable){
      introPending=true;
      beginIntro();
    }
  });
  const advance=dir=>{
    if(walk && !loading)return walk.advance(dir);
    clearTimeout(wheelTimer);
    move(Math.round(target)+dir);
  };
  find('.ink-prev').onclick=()=>advance(-1);
  find('.ink-next').onclick=()=>advance(1);
  document.addEventListener('keydown',e=>{
    if(walk)return;
    if(hall.hidden || gridMode || e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]'))return;
    if(e.key==='Escape' && transition){ select(current);return; }
    if(transition || (e.target!==document.body && !hall.contains(e.target)))return;
    if(['ArrowRight','ArrowDown','ArrowLeft','ArrowUp'].includes(e.key)){
      e.preventDefault();
      if(e.target.closest('.ink-mount'))track.focus({preventScroll:true});
      advance(e.key==='ArrowLeft'||e.key==='ArrowUp'?-1:1);
    }else if(e.key==='Enter' && (e.target===track || e.target===document.body)){
      e.preventDefault();
      open(frames.find(item=>item.el.tabIndex===0 && !item.el.hidden));
    }
  });
  hall.addEventListener('wheel',e=>{
    if(walk && !loading)return;
    if(gridMode || e.ctrlKey || e.metaKey || drag)return;
    const delta=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
    if(!delta)return;
    e.preventDefault();
    if(transition)return;
    const pixels=delta*(e.deltaMode===1?35:e.deltaMode===2?height:1);
    if(reduce.matches || Math.abs(pixels)>=90)advance(Math.sign(pixels));
    else{
      move(target+pixels/110);
      clearTimeout(wheelTimer);
      wheelTimer=setTimeout(()=>move(Math.round(target)),125);
    }
  },{passive:false});
  track.onpointerdown=e=>{
    if(walk && !loading)return;
    if(!e.isPrimary || e.button!==0 || transition)return;
    clearTimeout(wheelTimer);
    moved=false;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,origin:position};
  };
  track.onpointermove=e=>{
    if(e.pointerId!==drag?.id)return;
    const dx=drag.x-e.clientX, dy=drag.y-e.clientY;
    if(!moved){
      if(Math.max(Math.abs(dx),Math.abs(dy))<6)return;
      drag.horizontal=Math.abs(dx)>Math.abs(dy);
      track.setPointerCapture(e.pointerId);
      moved=true;
    }
    move(drag.origin+(drag.horizontal?dx:dy)/spacing);
  };
  track.onlostpointercapture=track.onpointercancel=track.onpointerup=e=>{
    if(e.pointerId!==drag?.id)return;
    const distance=target-drag.origin;
    drag=null;
    if(moved)move(Math.round(target+(Math.abs(distance)>.21 ? .26*Math.sign(distance) : 0)));
  };
  track.onpointerleave=()=>{if(!moved)drag=null};
  return {
    enter(n) {
      endIntro();
      introPending=!gridMode && !hall.classList.contains('architecture-only');
      if(!frames.length){
        for(let i=0;i<path.length-1;i++){
          const item=makeFrame(false);
          strip.append(item.el);
          frames.push(item);
        }
        new ResizeObserver(measure).observe(track);
      }
      select(n);
      startWalk();
      beginIntro();
    },
    leave(){endIntro();stop();walk?.pause();}, select,
    get current(){return current;}
  };
};
