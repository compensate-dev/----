// 平面展厅与三维回廊共用同一组作品、题签和赏析。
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
  let width, height, focal, angleStep, edgeAngle, spacing, transition, wheelTimer, gridMode=false;
  let walk, loading=false, unavailable=false;
  let wantWalk=false;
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
  const enterButton=find('.ink-enter');
  const isWalking=()=>hall.classList.contains('is-walking') && walk && !loading;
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
  const activeTitle=find('.ink-current-work');
  const caption=find('.ink-caption');
  const steps=find('.ink-steps');
  const currentFrame=()=>frames.find(item=>item.el.tabIndex===0 && !item.el.hidden);
  activeTitle.onclick=()=>{
    if(transition)return;
    if(isWalking()){endIntro();walk.open();}
    else open(currentFrame());
  };
  function startWalk() {
    if(unavailable || loading || walk || gridMode || hall.hidden)return;
    wantWalk=true;
    if(location.protocol==='file:' || !window.WebGL2RenderingContext){
      unavailable=true;
      wantWalk=false;
      endIntro();
      enterButton.hidden=true;
      return;
    }
    loading=true;
    notice.textContent='正在入廊…';
    notice.hidden=false;
    function fail(error){
      if(unavailable)return;
      unavailable=true;
      wantWalk=false;
      endIntro();
      enterButton.hidden=true;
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
            // 首次加载期间仍可在弧墙选帖。交接时停下平面惯性，沿用选中的作品。
            if(loading){
              stop();
              walk.select(current);
            }
            loading=false;
            notice.hidden=true;
            if(wantWalk){
              hall.classList.add('is-walking');
              enterButton.hidden=true;
              gardenButton.hidden=false;
              garden(hall.classList.contains('is-garden'));
              updateCurrent(current);
              if(gridMode || hall.hidden)walk.pause();
              else beginIntro();
            }
          },
          garden,change:updateCurrent,inspect:inspectWork,fail
        },current);
      }catch(error){fail(error)}
    };
    document.head.append(script);
  }
  // 三维回廊只由「进入三维回廊」按钮开启；退出时回到平面展厅，不销毁场景。
  function enterWalk(){
    if(unavailable || loading || gridMode || hall.hidden)return;
    if(walk){
      endIntro();
      wantWalk=true;
      introPending=!unavailable && !hall.classList.contains('architecture-only');
      walk.resume(current);
      hall.classList.add('is-walking');
      enterButton.hidden=true;
      gardenButton.hidden=false;
      garden(hall.classList.contains('is-garden'));
      updateCurrent(current);
      beginIntro();
      return;
    }
    startWalk();
  }
  function exitWalk(){
    if(!walk)return;
    wantWalk=false;
    endIntro();
    walk.pause();
    hall.classList.remove('is-walking','is-garden');
    gardenButton.hidden=true;
    garden(false);
    enterButton.hidden=unavailable;
    updateCurrent(current);
    select(current);
  }
  enterButton.onclick=enterWalk;
  window.addEventListener('ink:exit-walk',exitWalk);
  // 相机位于圆周上，正对直径另一端。投影横坐标为 f·tan(θ/2)，
  // 放大率恰为 1+(x/f)²，故同一圆墙的上下边缘投影都是二次曲线。
  const eye=.398, radiusInView=.368;
  const poolSize=10;

  function makeFrame(inGrid) {
    const el=document.createElement('button');
    el.type='button';
    el.className=inGrid?'ink-tile':'ink-mount';
    if(!inGrid)el.tabIndex=-1;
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
    if(counter.textContent!==text){
      counter.textContent=text;
      counter.style.setProperty('--progress',`${(current+1)/works.length*100}%`);
    }
    const work=works[current];
    const title=work.poemTitle;
    if(activeTitle.textContent!==title)activeTitle.textContent=title;
    if(activeTitle.dataset.script!==work.style)activeTitle.dataset.script=work.style;
    const description=`${work.style}　·　${work.focus}`;
    if(caption.textContent!==description)caption.textContent=description;
    if(steps.children.length && !steps.children[current].hasAttribute('aria-current')){
      steps.querySelector('[aria-current]')?.removeAttribute('aria-current');
      steps.children[current].setAttribute('aria-current','true');
    }
    const label=`赏析${title}，${work.style}，第${current+1}幅`;
    if(activeTitle.getAttribute('aria-label')!==label)activeTitle.setAttribute('aria-label',label);
    if(gridMode){
      grid.querySelector('[aria-current]')?.removeAttribute('aria-current');
      grid.children[current]?.setAttribute('aria-current','true');
    }
  }
  function paint() {
    const first=Math.floor(position)-poolSize/2+1;
    const radius=focal/2;
    const selected=Math.round(position);
    for(let i=first;i<first+frames.length;i++){
      const item=frames[(i%frames.length+frames.length)%frames.length];
      const el=item.el;
      const angle=(i-position)*angleStep;
      // 在视口外才复用展位；窄屏不加载背面的画作。
      const hidden=Math.abs(angle)>edgeAngle;
      if(el.hidden!==hidden)el.hidden=hidden;
      const tabIndex=i===selected?0:-1;
      if(el.tabIndex!==tabIndex)el.tabIndex=tabIndex;
      if(hidden)continue;
      fill(item,wrap(i));
      const x=radius*Math.sin(angle), z=radius*(1-Math.cos(angle));
      el.style.transform=`translate3d(${width/2}px,${eye*height}px,0) perspective(${focal}px) translate3d(${x}px,0,${z}px) rotateY(${-angle}rad) translate(-50%,-50%)`;
    }
    if(current!==wrap(selected))updateCurrent(selected);
  }
  function measure() {
    if(hall.hidden || gridMode || (walk && !loading && hall.classList.contains('is-walking')))return;
    width=track.clientWidth;
    height=track.clientHeight;
    if(!width || !height)return;
    // 竖屏裁取同一个展厅的中央部分，不把整座弧墙挤在手机宽度里。
    const roomWidth=Math.max(width,Math.min(width*1.7,height*1.08));
    focal=roomWidth*radiusInView*2;
    const frameWidth=Math.min(width*.42,Math.max(height*.24,width*.098));
    const frameHeight=Math.min(height*.395,frameWidth*1.78);
    spacing=frameWidth*1.34;
    angleStep=spacing/(focal/2);
    edgeAngle=2*Math.atan(width/(2*focal))+angleStep*.55;
    track.style.setProperty('--room-width',`${roomWidth}px`);
    track.style.setProperty('--lamp-offset',`${height*(eye-.147)-frameHeight/2}px`);
    track.style.setProperty('--frame-height',`${frameHeight}px`);
    track.style.setProperty('--frame-width',`${frameWidth}px`);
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
    if(walk && !gridMode && !hall.hidden && hall.classList.contains('is-walking'))walk.resume(current);
    if(!gridMode && !hall.hidden)measure();
  }
  function open(item) {
    if(!item)return;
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
      {transform:`translate3d(${width/2}px,${height*.438}px,0) perspective(${focal}px) translate3d(0,0,${focal*.27}px) rotateY(0rad) translate(-50%,-50%)`}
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
    else {
      if(walk){
        walk.pause();
        wantWalk=false;
        hall.classList.remove('is-walking','is-garden');
        gardenButton.hidden=true;
      }
      garden(false);
      enterButton.hidden=unavailable;
    }
    select(current);
    window.scrollTo({top:0,behavior:'instant'});
    if(!reduce.matches)(gridMode?grid:track).animate([{opacity:.1},{opacity:1}],{duration:370});
  }
  controls.forEach(btn=>btn.onclick=()=>{
    const mode=btn.dataset.mode;
    switchMode(mode==='grid');
    if(!gridMode && isWalking())walk.viewGarden(mode==='garden');
  });
  const advance=dir=>{
    if(isWalking())return walk.advance(dir);
    clearTimeout(wheelTimer);
    move(Math.round(target)+dir);
  };
  find('.ink-prev').onclick=()=>advance(-1);
  find('.ink-next').onclick=()=>advance(1);
  document.addEventListener('keydown',e=>{
    if(isWalking())return;
    if(hall.hidden || gridMode || e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]'))return;
    if(e.key==='Escape' && transition){ select(current);return; }
    if(transition || (e.target!==document.body && !hall.contains(e.target)))return;
    if(['ArrowRight','ArrowDown','ArrowLeft','ArrowUp'].includes(e.key)){
      e.preventDefault();
      if(e.target.closest('.ink-mount'))track.focus({preventScroll:true});
      advance(e.key==='ArrowLeft'||e.key==='ArrowUp'?-1:1);
    }else if(e.key==='Enter' && (e.target===track || e.target===document.body)){
      e.preventDefault();
      open(currentFrame());
    }
  });
  hall.addEventListener('wheel',e=>{
    if(isWalking())return;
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
    if(isWalking())return;
    if(!e.isPrimary || e.button!==0 || transition)return;
    clearTimeout(wheelTimer);
    moved=false;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,origin:position};
  };
  track.onpointermove=e=>{
    if(isWalking())return;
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
    // 手指从画心起划时，子元素先失去隐式捕获，展厅接手后仍须继续跟手。
    if(e.type==='lostpointercapture' && e.target!==track)return;
    const distance=target-drag.origin;
    drag=null;
    if(moved)move(Math.round(target+(Math.abs(distance)>.21 ? .26*Math.sign(distance) : 0)));
  };
  track.onpointerleave=()=>{if(!moved)drag=null};
  return {
    enter(n,{fromGrade=false}={}) {
      endIntro();
      wantWalk=false;
      // 只有从书斋入廊（含直达链接）才安排一次开场；切换视图、评鉴折返不重播。
      if(!fromGrade && gridMode)switchMode(false);
      introPending=!fromGrade && !unavailable && !hall.classList.contains('architecture-only');
      if(!frames.length){
        for(let i=0;i<poolSize;i++){
          const item=makeFrame(false);
          strip.append(item.el);
          frames.push(item);
        }
        works.forEach((work,i)=>{
          const mark=document.createElement('button');
          mark.type='button';
          mark.title=`${number(i)} ${work.poemTitle} · ${work.style}`;
          mark.setAttribute('aria-label',`移至第${i+1}幅，${work.poemTitle}，${work.style}`);
          mark.style.setProperty('--rise',`${(2*i/(works.length-1)-1)**2*9}px`);
          mark.onclick=()=>{
            clearTimeout(wheelTimer);
            const delta=wrap(i-Math.round(position));
            move(Math.round(position)+(delta>works.length/2?delta-works.length:delta));
          };
          steps.append(mark);
        });
        new ResizeObserver(measure).observe(track);
      }
      select(n);
      enterButton.hidden=unavailable;
      beginIntro();
    },
    leave(){endIntro();wantWalk=false;stop();walk?.pause();}, select,
    get current(){return current;}
  };
};
