// 同一扇书斋门下，书架、画廊与习作案各自保留阅读位置。
(() => {
  const q = selector => document.querySelector(selector);
  const hall = q('.ink-hall');
  const detail = q('.ink-detail');
  const resetZoom = window.createInkZoom(detail);
  const desk = q('.workshop');
  const heading = q('.studyhead');
  const home = q('.study-lobby');
  const river = window.createStudyRiver?.(home);
  const verse = home.querySelector('.study-verse');
  const initialVerse = Array.from(verse.children,el=>el.textContent).join('|');
  const still = matchMedia('(prefers-reduced-motion:reduce)');
  let lastVerse=initialVerse;
  function preview(lines){
    if(lines===lastVerse)return;
    lastVerse=lines;
    lines.split('|').forEach((text,i)=>{ verse.children[i].textContent=text; });
    if(still.matches)return;
    verse.animate([{opacity:0,transform:'translateY(-6px)'},{opacity:1,transform:'none'}],{duration:540,easing:'ease-out'});
    if(lines!==initialVerse)home.dispatchEvent(new Event('study:breeze'));
  }
  for(const link of home.querySelectorAll('[data-verse]')){
    link.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch')preview(link.dataset.verse);});
    link.addEventListener('focus',()=>preview(link.dataset.verse));
    link.addEventListener('blur',()=>preview(initialVerse));
  }
  home.querySelector('.study-paths').addEventListener('pointerleave',()=>{
    preview(home.querySelector('[data-verse]:focus-visible')?.dataset.verse || initialVerse);
  });
  const nav = q('.hallbar [aria-current]');
  const back = q('.hallbar .hall-back');
  const backLabel = back?.querySelector('span');
  const works=window.inkCollection;
  const versions=q('.ink-versions');
  function showVersions(work) {
    const peers=works.filter(item=>item.poemTitle===work.poemTitle);
    versions.hidden=peers.length<2;
    if(versions.hidden)return;
    const group=work.poemTitle;
    if(versions.dataset.group!==group){
      versions.dataset.group=group;
      versions.replaceChildren(...peers.map(item=>{
        const button=document.createElement('button');
        button.type='button';
        const label=`${number(works.indexOf(item)+1)} ${item.style}`;
        button.textContent=label;
        button.onclick=()=>inspect(works.indexOf(item));
        return button;
      }));
    }
    peers.forEach((item,i)=>versions.children[i].setAttribute('aria-pressed',String(item===work)));
  }
  const wrap = i => (i % works.length + works.length) % works.length;
  const number = n => String(n).padStart(2,'0');
  let current=0, sample=0, lastView, gradeOrigin=null;
  const gallery=window.createInkGallery(hall,works,inspect);
  // 三维漫游中顶栏「回到首页」改为退出三维，回到平面展览馆。
  const syncBack=()=>{
    if(!back || !backLabel)return;
    const exit=document.body.dataset.study==='brush'
      && hall.classList.contains('is-walking')
      && !hall.classList.contains('is-grid');
    back.classList.toggle('is-exit',exit);
    backLabel.textContent=exit?'返回二维展厅':'回到首页';
    back.setAttribute('aria-label',backLabel.textContent);
    back.href=exit?'#brush':'../index.html';
  };
  back?.addEventListener('click',event=>{
    if(document.body.dataset.study==='brush'
      && hall.classList.contains('is-walking')
      && !hall.classList.contains('is-grid')){
      event.preventDefault();
      window.dispatchEvent(new Event('ink:exit-walk'));
    }
  });
  new MutationObserver(syncBack).observe(hall,{attributes:true,attributeFilter:['class']});
  function showSample() {
    const work=works[sample];
    const subject=[work.poemTitle,work.style,work.focus].join(' · ');
    q('#brush').dataset.focus=subject;
    q('.ink-example img').src=work.preview || work.src;
    q('.ink-example span').textContent=subject;
  }
  function inspect(n) {
    current=wrap(n);
    const work=works[current];
    q('.ink-zoom img').src=work.src;
    q('.ink-zoom img').alt=`${work.poemTitle}，${work.style}`;
    q('.ink-index').textContent=`习帖　${number(current+1)} / ${works.length}　·　${work.focus}`;
    q('#ink-work-title').textContent=work.poemTitle;
    q('.ink-focus').textContent=work.style;
    showVersions(work);
    q('.ink-tip').textContent=work.tip;
    q('.ink-comment').textContent=work.comment;
    if(!detail.open){
      detail.showModal();
      gallery.placeMusic();
    }
    resetZoom();
    detail.scrollTop=q('.ink-notes').scrollTop=0;
  }
  detail.addEventListener('close',()=>{
    gallery.placeMusic();
    if(!hall.hidden && !detail.open)gallery.select(current);
  });
  q('.ink-close').onclick=()=>detail.close();
  q('.ink-example').onclick=()=>inspect(sample);
  q('.ink-notes a').onclick=()=>{
    if(lastView==='grade' && sample!==current)window.ciStudio.choose('brush');
    sample=current;
    showSample();
    // 只有查看原帖时链接与当前页同址；从展厅进入评鉴由路由统一关闭赏析。
    if(lastView==='grade')detail.close();
  };
  q('.ink-heading a').onclick=()=>{ sample=gallery.current; showSample(); };
  q('.ink-detail .ink-prev').onclick=()=>inspect(current-1);
  q('.ink-detail .ink-next').onclick=()=>inspect(current+1);
  detail.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.target.matches('input[type=range]'))return;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();
      inspect(current+(e.key==='ArrowLeft'?-1:1));
    }
  });

  const routes=new Map(Object.entries({brush:'brush','brush/grade':'grade',write:'write','作词':'write',voice:'voice',library:'voice',practice:'home',home:'home'}));
  function route() {
    let hash=location.hash.slice(1);
    try { hash=decodeURIComponent(hash); } catch { hash='home'; }
    const recite=new URLSearchParams(location.search).has('recite');
    const view=routes.get(hash) || (recite?'voice':'home');
    if(lastView===view)return;
    window.studyTour.stop();
    const lastRouteWasGrade=lastView==='grade';
    let accompany=false;
    if(view==='grade' && lastView==='brush'){
      gradeOrigin=gallery.snapshot();
      // 记录到这一次评鉴历史项。前进时仍须从实际的三维回廊过来。
      accompany=!!gradeOrigin.walk && (detail.open || history.state?.inkFromWork===true);
      if(accompany && detail.open)history.replaceState({...history.state,inkFromWork:true},'');
    }else if(view!=='brush' && view!=='grade')gradeOrigin=null;
    window.ciStudio.leave();
    for (const dialog of document.querySelectorAll('dialog[open]'))dialog.close();
    // close 事件在下一帧才触发，先把共用的练习区从吟诵弹窗移回书案。
    const practice=q('.ci-rehearsal .desk');
    if(practice)desk.append(practice);
    lastView=view;
    document.body.dataset.study=view;
    document.body.id='library';
    home.hidden=view!=='home';
    if(view==='home')preview(initialVerse);
    river?.(view==='home');
    hall.hidden=view!=='brush';
    desk.hidden=heading.hidden=view!=='grade';
    window.ciCompose.setActive(view==='write');
    nav.href='#home';
    nav.textContent=view==='home'?'词学书斋':'← 返回书斋';
    document.title=`${({home:'词学书斋',brush:'书法展厅',grade:'书法评鉴',write:'填词写作',voice:'吟诵书架'})[view]}｜一梦江愁`;
    document.querySelector('meta[name=theme-color]').content=view==='home'?'#f3eddd':view==='voice'?'#682b30':view==='write'?'#0c1415':'#f2ecd9';
    syncBack();
    if(view==='voice')window.dispatchEvent(new Event('ci:voice'));
    if(view==='brush'){
      if(lastRouteWasGrade && gradeOrigin){
        const origin=gradeOrigin;
        gradeOrigin=null;
        gallery.enter(origin.current,{fromGrade:true,snapshot:origin});
      }else gallery.enter(lastRouteWasGrade ? sample : gallery.current,{fromGrade:lastRouteWasGrade});
    }else gallery.leave({accompany});
    if(view==='grade'||view==='write'){
      if(view==='grade')showSample();
      window.ciStudio.choose(view==='write'?'write':'brush');
    }
    window.scrollTo({top:0,left:0,behavior:'instant'});
    if(view!=='grade' || !gradeOrigin?.walk)window.studyTour.start(view);
  }
  window.addEventListener('hashchange',route);
  document.addEventListener('DOMContentLoaded',route,{once:true});
})();
