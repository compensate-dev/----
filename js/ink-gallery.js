// 平面展厅与三维回廊共用同一组作品、题签和赏析。
window.createInkGallery = function (hall, works, inspect) {
  hall.classList.toggle('architecture-only',new URLSearchParams(location.search).has('architecture'));
  const find = selector => hall.querySelector(selector);
  const track = find('.ink-track'), strip = find('.ink-strip'), grid = find('.ink-grid');
  const counter = find('.ink-number'), controls = [...hall.querySelectorAll('[data-mode]')];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const wrap = i => (i % works.length + works.length) % works.length;
  const number = i => String(i + 1).padStart(2, '0');
  // 三维回廊固定从第一幅书法出生，不沿用二维展墙当前浏览到哪一幅。
  const WALK_SPAWN = 0;
  const frames = [];
  let position=0, target=0, current=0, frame=0, last=0, drag, moved=false;
  let width, height, focal, angleStep, edgeAngle, spacing, transition, wheelTimer, gridMode=false;
  let walk, loading=false, attempt=0, loadTimer, noticeTimer, dismissIntro;
  let gardenMode=false, joystickPointer=null;
  let walkStatus={near:null,locked:false,ctrl:false,touch:false,garden:false};
  let musicEnabled=false, musicError=false, musicVolume=.55, gradeMusic=false, playRequest=0;
  let musicGuideDone=false, musicGuideShown=false;
  let musicGuideTimer=0, musicGuideHideTimer=0;
  function endIntro(){
    dismissIntro?.();
    dismissIntro=null;
  }
  function inspectWork(index){
    endIntro();
    updatePrompt(null);
    resetJoystick();
    clearMusicGuide(false);
    inspect(index);
  }
  const host=document.createElement('div');
  host.id='ink-world';
  host.className='ink-world';
  host.inert=true;
  track.append(host);
  const notice=document.createElement('span');
  notice.className='ink-loading';
  notice.setAttribute('role','status');
  notice.hidden=true;
  // 借用展厅顶栏中间的空位，加载失败也能继续使用展墙、总览与评鉴。
  document.querySelector('.hallbar .hall-back').before(notice);
  const hint=find('.ink-navigation p');
  const originalHint=hint.textContent;
  const prompt=find('[data-ink-prompt]');
  const joystick=find('[data-ink-joystick]');
  const joystickThumb=joystick?.querySelector('.ink-joystick-thumb');
  const joystickLabel=joystick?.querySelector('small');
  const coarse=matchMedia('(pointer:coarse)');
  const portrait=matchMedia('(orientation:portrait) and (pointer:coarse)');
  const rotateGate=find('[data-ink-rotate]');
  const music=find('[data-ink-music]');
  const musicGuide=find('[data-ink-music-guide]');
  const musicGuideClose=find('[data-ink-music-guide-close]');
  const musicGuideStart=find('[data-ink-music-guide-start]');
  const musicGuideCopy=find('[data-ink-music-guide-copy]');
  const detail=document.querySelector('.ink-detail');
  const musicSound=find('[data-ink-music-sound]');
  const volumePanel=find('.ink-music-volume');
  const musicToggle=find('[data-ink-music-toggle]');
  const musicState=find('[data-ink-music-state]');
  const musicVolumeInput=find('[data-ink-music-volume]');
  const musicOutput=find('[data-ink-music-output]');
  const musicAudio=find('[data-ink-music-audio]');
  const syncTouch=()=>hall.classList.toggle('is-touch',coarse.matches);
  syncTouch();
  const gardenButton=find('[data-mode=garden]');
  const modeLabel=find('[data-mode=walk] span');
  const enterButton=find('.ink-enter');
  const enterLabel=find('.ink-enter-label');
  const defaultLabel=enterLabel.textContent;
  const isWalking=()=>hall.classList.contains('is-walking') && walk && !loading;
  const modes=mode=>controls.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.mode===mode)));
  function applyHint(){
    if(!isWalking() || gridMode){hint.textContent=originalHint;return;}
    const st=walkStatus;
    if(st.ctrl){hint.textContent='鼠标已恢复 · 可操作界面 · 松开 Ctrl 继续环顾';return;}
    if(st.touch){
      hint.textContent=gardenMode?'摇杆 / 上下拖动移步 · 左右拖动环顾':'摇杆行走 · 滑动环顾 · 轻触赏析';
      return;
    }
    if(gardenMode){
      hint.textContent='滚轮移步 · 拖动环顾 · Esc 回廊';
      return;
    }
    hint.textContent='WASD 行走 · 鼠标环顾 · F 看作品 · Ctrl 操作鼠标';
  }
  function updatePrompt(info){
    if(!prompt)return;
    const near=info?.near;
    if(!isWalking() || gridMode || gardenMode || !near || portrait.matches){
      prompt.hidden=true;
      prompt.replaceChildren();
      prompt.dataset.key='';
      return;
    }
    const key=`${near.index}|${info.touch?1:0}`;
    if(prompt.dataset.key!==key){
      prompt.dataset.key=key;
      prompt.replaceChildren();
      if(!info.touch){
        const kbd=document.createElement('kbd');
        kbd.textContent='F';
        prompt.append(kbd);
      }
      const title=document.createElement('strong');
      title.textContent=info.touch?'轻触查看':'查看作品';
      prompt.append(title);
      prompt.setAttribute('aria-label',`${info.touch?'轻触查看':'按 F 查看'}${near.title}`);
    }
    prompt.hidden=false;
    const width=prompt.offsetWidth,height=prompt.offsetHeight;
    let left=near.x+14,side='right';
    if(left+width>innerWidth-14){
      left=near.x-width-14;
      side='left';
    }
    left=Math.max(12,Math.min(left,innerWidth-width-12));
    const minTop=info.touch?132:84;
    const top=Math.max(minTop,Math.min(near.y-height/2,innerHeight-height-110));
    prompt.dataset.side=side;
    prompt.style.left=`${Math.round(left)}px`;
    prompt.style.top=`${Math.round(top)}px`;
  }
  function resetJoystick(){
    if(!joystick)return;
    joystickPointer=null;
    joystick.classList.remove('is-active');
    if(joystickThumb)joystickThumb.style.transform='translate(-50%,-50%)';
    joystick.style.setProperty('--joy-x','0');
    joystick.style.setProperty('--joy-y','0');
    walk?.setJoystick?.(0,0);
  }
  function syncJoystick(){
    if(!joystick)return;
    const show=!!isWalking() && coarse.matches && !gridMode && !portrait.matches;
    joystick.hidden=!show;
    if(!show)resetJoystick();
  }
  function syncOrientation(){
    const blocked=!!isWalking() && coarse.matches && portrait.matches;
    if(rotateGate)rotateGate.hidden=!blocked;
    if(blocked){
      resetJoystick();
      updatePrompt(null);
    }
    syncJoystick();
  }
  function moveJoystick(e){
    if(!joystick || e.pointerId!==joystickPointer)return;
    if(e.cancelable)e.preventDefault();
    const rect=joystick.getBoundingClientRect();
    const cx=rect.left+rect.width/2,cy=rect.top+rect.height/2;
    const radius=rect.width*.31;
    let dx=e.clientX-cx,dy=e.clientY-cy;
    const raw=Math.hypot(dx,dy),magnitude=Math.min(1,raw/radius);
    if(raw>0){
      dx=dx/raw*radius*magnitude;
      dy=dy/raw*radius*magnitude;
    }
    if(joystickThumb){
      joystickThumb.style.transform=`translate(-50%,-50%) translate3d(${dx}px,${dy}px,0)`;
    }
    joystick.style.setProperty('--joy-x',(dx/radius).toFixed(3));
    joystick.style.setProperty('--joy-y',(dy/radius).toFixed(3));
    const dead=.1;
    if(magnitude<=dead)walk?.setJoystick?.(0,0);
    else{
      const scale=(magnitude-dead)/(1-dead);
      const nx=raw>0?dx/radius/magnitude*scale:0;
      const ny=raw>0?dy/radius/magnitude*scale:0;
      walk?.setJoystick?.(nx,-ny);
    }
  }
  function endJoystick(e){
    if(!joystick || e.pointerId!==joystickPointer)return;
    const id=joystickPointer;
    resetJoystick();
    try{joystick.releasePointerCapture(id);}catch{ /* 已释放 */ }
  }
  if(joystick){
    joystick.addEventListener('pointerdown',e=>{
      if(!isWalking() || gridMode || e.button!==0)return;
      e.preventDefault();
      e.stopPropagation();
      joystickPointer=e.pointerId;
      try{joystick.setPointerCapture(e.pointerId);}catch{ /* 不支持捕获 */ }
      joystick.classList.add('is-active');
      moveJoystick(e);
    },{passive:false});
    joystick.addEventListener('pointermove',moveJoystick,{passive:false});
    joystick.addEventListener('pointerup',endJoystick,{passive:false});
    joystick.addEventListener('pointercancel',endJoystick,{passive:false});
    joystick.addEventListener('lostpointercapture',endJoystick,{passive:false});
  }
  const canPlayMusic=()=>gradeMusic || !!isWalking();
  function clearMusicGuide(dismiss=false){
    clearTimeout(musicGuideTimer);
    clearTimeout(musicGuideHideTimer);
    musicGuideTimer=musicGuideHideTimer=0;
    if(musicGuide)musicGuide.hidden=true;
    music?.classList.remove('is-guide');
    musicGuideShown=false;
    if(dismiss)musicGuideDone=true;
  }
  function syncMusicGuideCopy(){
    if(!musicGuideCopy)return;
    musicGuideCopy.innerHTML=coarse.matches
      ?'雨声、檐铃与脚步暂歇<br>轻触开启，伴你漫步回廊'
      :'雨声、檐铃与脚步暂歇<br>按住 Ctrl 后点击开启';
  }
  function scheduleMusicGuide(){
    if(!music||!musicGuide)return;
    clearTimeout(musicGuideTimer);
    musicGuideTimer=0;
    if(musicGuideDone||musicGuideShown||musicEnabled||!isWalking()||gardenMode||portrait.matches||detail.open||gradeMusic)return;
    musicGuideTimer=setTimeout(()=>{
      musicGuideTimer=0;
      if(musicGuideDone||musicGuideShown||musicEnabled||!isWalking()||gardenMode||portrait.matches||detail.open||gradeMusic)return;
      showVolume(false);
      musicGuideShown=true;
      syncMusicGuideCopy();
      musicGuide.hidden=false;
      music.classList.add('is-guide');
      musicGuideHideTimer=setTimeout(()=>clearMusicGuide(true),10000);
    },5200);
  }
  function syncMusicGuide(){
    clearMusicGuide(false);
    if(!music||music.hidden||detail.open||gradeMusic||musicEnabled)return;
    scheduleMusicGuide();
  }
  function showVolume(open){
    if(open)clearMusicGuide(true);
    volumePanel.hidden=!open;
    musicSound.setAttribute('aria-expanded',String(open));
    if(open)musicVolumeInput.focus({preventScroll:true});
  }
  // 只移动控件，音频节点始终留在原位，进出模态框和评鉴时不重载音轨。
  function placeMusic(){
    music.hidden=!canPlayMusic();
    showVolume(false);
    if(!music.hidden){
      if(detail.open)detail.querySelector('.ink-close').before(music);
      else if(gradeMusic)document.querySelector('.studyhead').append(music);
      else document.querySelector('.hallbar .hall-back').before(music);
    }
    syncMusicGuide();
  }
  function updateMusicUi(){
    const amount=Math.round(musicVolume*100);
    music.classList.toggle('is-on',musicEnabled);
    music.classList.toggle('is-playing',musicEnabled && !musicAudio.paused);
    music.classList.toggle('is-muted',!amount);
    musicToggle.setAttribute('aria-pressed',String(musicEnabled));
    musicToggle.title=musicEnabled?'暂停回廊伴乐':musicError?'重试播放伴乐':'开启回廊伴乐';
    musicToggle.setAttribute('aria-label',musicToggle.title);
    musicState.hidden=!musicError;
    musicState.textContent=musicError?'伴乐未能播放，轻点重试':'';
    musicVolumeInput.value=String(amount);
    musicVolumeInput.style.setProperty('--music-volume',`${amount}%`);
    musicOutput.textContent=`${amount}%`;
    musicAudio.volume=musicVolume;
    if(musicEnabled&&musicGuide&&!musicGuide.hidden)clearMusicGuide(true);
  }
  function syncPlayback(){
    const active=canPlayMusic() && musicEnabled;
    if(isWalking())walk.ambience?.setEnvironment?.(!active);
    if(!active || document.hidden){
      playRequest++;
      musicAudio.pause();
    }else if(musicAudio.paused){
      const request=++playRequest;
      musicAudio.play().catch(()=>{
        if(request!==playRequest || document.hidden || !canPlayMusic())return;
        musicEnabled=false;
        musicError=true;
        if(isWalking())walk.ambience?.setEnvironment?.(true);
        updateMusicUi();
      });
    }
    updateMusicUi();
  }
  function syncMusic(){
    placeMusic();
    syncPlayback();
  }
  musicToggle.onclick=()=>{
    clearMusicGuide(true);
    musicEnabled=!musicEnabled;
    musicError=false;
    showVolume(false);
    syncPlayback();
  };
  musicSound.onclick=()=>showVolume(volumePanel.hidden);
  if(musicGuideStart)musicGuideStart.onclick=()=>{
    clearMusicGuide(true);
    if(!musicEnabled){
      musicEnabled=true;
      musicError=false;
      showVolume(false);
      syncPlayback();
    }
    walk?.focusControls?.();
  };
  if(musicGuideClose)musicGuideClose.onclick=()=>{
    clearMusicGuide(true);
    walk?.focusControls?.();
  };
  musicVolumeInput.oninput=()=>{
    musicVolume=Number(musicVolumeInput.value)/100;
    updateMusicUi();
  };
  music.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||volumePanel.hidden)return;
    e.preventDefault();
    e.stopPropagation();
    showVolume(false);
    musicSound.focus({preventScroll:true});
  });
  const closeVolume=e=>{
    if(!volumePanel.hidden && !music.contains(e.target))showVolume(false);
  };
  document.addEventListener('pointerdown',closeVolume,true);
  document.addEventListener('focusin',closeVolume);
  musicAudio.addEventListener('playing',updateMusicUi);
  musicAudio.addEventListener('pause',updateMusicUi);
  document.addEventListener('visibilitychange',syncPlayback);
  coarse.addEventListener('change',()=>{
    syncTouch();
    walkStatus={...walkStatus,touch:coarse.matches};
    applyHint();
    syncJoystick();
    syncOrientation();
    syncMusicGuideCopy();
  });
  portrait.addEventListener('change',()=>{
    syncOrientation();
    syncMusicGuide();
  });
  function garden(enabled){
    if(enabled)endIntro();
    gardenMode=enabled;
    hall.classList.toggle('is-garden',enabled);
    modes(gridMode?'grid':enabled?'garden':'walk');
    find('.ink-prev').setAttribute('aria-label',enabled?'向左移步':'上一幅');
    find('.ink-next').setAttribute('aria-label',enabled?'向右移步':'下一幅');
    if(joystickLabel)joystickLabel.textContent=enabled?'移步':'行走';
    if(enabled)updatePrompt(null);
    applyHint();
    syncJoystick();
    syncOrientation();
    syncMusicGuide();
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
  function loadScript(file){
    return new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src=`../js/ink-build/${file}.js?v=gallery30`;
      script.onload=resolve;
      script.onerror=()=>{script.remove();reject(new Error(`无法载入 ${file}`));};
      document.head.append(script);
    });
  }
  function resetEntry(){
    clearTimeout(loadTimer);
    clearTimeout(noticeTimer);
    notice.hidden=true;
    loading=enterButton.disabled=false;
    enterLabel.textContent=defaultLabel;
  }
  function showWalk(){
    stop();
    resetEntry();
    walk.resume(WALK_SPAWN);
    hall.classList.add('is-walking');
    host.inert=false;
    enterButton.hidden=true;
    gardenButton.hidden=false;
    modeLabel.textContent='漫步';
    walkStatus={near:null,locked:false,ctrl:false,touch:coarse.matches,garden:false};
    garden(false);
    updatePrompt(null);
    syncJoystick();
    syncOrientation();
    syncMusic();
    track.focus({preventScroll:true});
    if(!hall.classList.contains('architecture-only'))dismissIntro=window.showInkIntro(hall,reduce);
  }
  function showRestoredWalk(snapshot){
    if(!snapshot?.walk || !walk)return false;
    stop();
    resetEntry();
    walk.restore(snapshot.walk);
    const gardenView=snapshot.mode==='garden';
    hall.classList.add('is-walking');
    hall.classList.toggle('is-garden',gardenView);
    host.inert=false;
    enterButton.hidden=true;
    gardenButton.hidden=false;
    modeLabel.textContent='漫步';
    gardenMode=gardenView;
    modes(gardenView?'garden':'walk');
    find('.ink-prev').setAttribute('aria-label',gardenView?'向左移步':'上一幅');
    find('.ink-next').setAttribute('aria-label',gardenView?'向右移步':'下一幅');
    if(joystickLabel)joystickLabel.textContent=gardenView?'移步':'行走';
    walkStatus={near:null,locked:false,ctrl:false,touch:coarse.matches,garden:gardenView};
    applyHint();
    updatePrompt(null);
    syncJoystick();
    syncOrientation();
    syncMusic();
    track.focus({preventScroll:true});
    return true;
  }
  // 离开时保留已就绪的场景；废弃未完成的挂载，迟到的回调不能抢回画面。
  function resetWalk(discard=loading){
    endIntro();
    resetEntry();
    host.inert=true;
    hall.classList.remove('is-walking','is-garden');
    gardenButton.hidden=true;
    enterButton.hidden=false;
    modeLabel.textContent='展墙';
    resetJoystick();
    updatePrompt(null);
    walkStatus={near:null,locked:false,ctrl:false,touch:coarse.matches,garden:false};
    if(discard){
      attempt++;
      const old=walk;
      walk=null;
      if(old)queueMicrotask(()=>old.dispose());
    }else walk?.pause();
    garden(false);
    syncJoystick();
    syncOrientation();
    syncMusic();
  }
  async function enterWalk(){
    if(loading || gridMode || hall.hidden || isWalking())return;
    if(walk){showWalk();return;}
    const id=++attempt;
    resetEntry();
    loading=enterButton.disabled=true;
    enterLabel.textContent='正在载入…';
    function fail(error,message){
      if(id!==attempt)return;
      const visible=loading || isWalking();
      resetWalk(true);
      console.warn('三维回廊未能载入',error);
      if(!visible)return;
      select(current);
      enterLabel.textContent='重试进入回廊';
      notice.textContent=message || (/webgl|context/i.test(error?.message)
        ?'请开启浏览器硬件加速后重试'
        :'回廊载入失败，请重试');
      notice.hidden=false;
      noticeTimer=setTimeout(()=>{notice.hidden=true;},8000);
    }
    if(!window.WebGL2RenderingContext)return fail(new Error('WebGL 2 不可用'));
    loadTimer=setTimeout(()=>fail(new Error('加载超时'),'回廊加载超时，请重试'),60000);
    try{
      const local=location.protocol==='file:';
      const scripts=[];
      if(!window.InkWalk?.mount)scripts.push(loadScript('hall'));
      if(local && !window.InkLocalImages)scripts.push(loadScript('hall-local'));
      await Promise.all(scripts);
      if(id!==attempt)return;
      walk=window.InkWalk.mount(host,works,{
        progress(done,total){
          if(id!==attempt || !loading)return;
          enterLabel.textContent=done===total?'正在布展…':`载入 ${done} / ${total}`;
        },
        ready(){
          if(id!==attempt || !loading)return;
          showWalk();
        },
        garden,change:updateCurrent,inspect:inspectWork,fail,
        prompt(info){
          if(id!==attempt)return;
          walkStatus={...info};
          applyHint();
          updatePrompt(info);
        }
      },WALK_SPAWN,local?window.InkLocalImages:undefined);
    }catch(error){fail(error);}
  }
  function exitWalk(){
    if(!isWalking())return;
    resetWalk();
    select(current);
    enterButton.focus({preventScroll:true});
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
    if(loading)resetWalk();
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
    resetWalk();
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
    enter(n,{fromGrade=false,snapshot=null}={}) {
      gradeMusic=false;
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
      if(snapshot?.mode==='walking'||snapshot?.mode==='garden'){
        updateCurrent(snapshot.current);
        position=target=current;
        if(showRestoredWalk(snapshot))return;
        if(gridMode)switchMode(false);
        select(snapshot.current);
        enterButton.hidden=false;
        return;
      }
      if(snapshot?.mode==='grid'){
        if(!gridMode)switchMode(true);
      }else if(snapshot?.mode==='wall'){
        if(gridMode)switchMode(false);
      }else if(!fromGrade && gridMode)switchMode(false);
      select(snapshot?.current ?? n);
      enterButton.hidden=false;
    },
    leave({accompany=false}={}){
      gradeMusic=accompany;
      stop();
      resetWalk();
    },
    placeMusic,
    snapshot(){
      if(isWalking()){
        const walkState=walk.snapshot?.();
        return {mode:walk.body.garden?'garden':'walking',current:walkState?.current ?? current,walk:walkState};
      }
      return {mode:gridMode?'grid':'wall',current};
    },
    select,
    get current(){return current;}
  };
};
