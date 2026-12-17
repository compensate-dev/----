// 首访题辞只在当前标签页播放一次。返回首页时直接恢复三个入口。
(() => {
  const intro=document.querySelector('#dedication'), gate=document.querySelector('#inkgate');
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const title=document.querySelector('h1 img');
  let seen=false;
  try{seen=sessionStorage.getItem('liyu-overture')==='1';sessionStorage.setItem('liyu-overture','1')}catch{}
  if(!motion.matches && !seen && !location.hash && title.animate){
    const layers=[], main=document.querySelector('main'), header=document.querySelector('header');
    intro.hidden=false;main.inert=header.inert=true;
    // 依原题字行笔轮廓分区，保留「梦」字回锋扫至「一」下方的长撇。
    const clips=['0 0,24% 0,27% 52%,0 59%','24% 0,50% 0,50% 50%,46% 78%,46% 100%,0 100%,0 59%,27% 52%','50% 0,69% 0,72% 49%,73% 100%,46% 100%,46% 78%,50% 50%','69% 0,100% 0,100% 100%,73% 100%,72% 49%'];
    title.style.opacity=0;
    clips.forEach((clip,i)=>{
      const layer=title.cloneNode();layer.alt='';layer.className='inkletter';layer.style.clipPath='polygon('+clip+')';title.after(layer);layers.push(layer);
      layer.animate([{opacity:0,transform:'translateY(-6px) scale(1.045)',filter:'invert(1) blur(9px)'},{opacity:1,transform:'none',filter:getComputedStyle(title).filter}],{delay:2120+270*i,duration:610,easing:'ease-out',fill:'both'});
    });
    const seal=document.querySelector('h1 .seal').animate([{opacity:0,scale:1.8},{opacity:1,scale:1}],{delay:3350,duration:310,fill:'both'});
    function reveal(){intro.hidden=true;main.inert=header.inert=false}
    function finish(){reveal();seal.cancel();title.style.opacity='';layers.forEach(l=>l.remove());document.removeEventListener('keydown',escape)}
    function escape(e){if(e.key==='Escape')finish()}
    intro.querySelector('button').onclick=finish;document.addEventListener('keydown',escape);
    setTimeout(reveal,2550);setTimeout(finish,3700);
  }
  // 由落笔处晕向四边，保留新标签打开、键盘访问与浏览器后退语义。
  for(const link of document.querySelectorAll('.door'))link.addEventListener('click',e=>{
    if(motion.matches||e.defaultPrevented||e.button||e.ctrlKey||e.shiftKey||e.altKey||e.metaKey)return;
    e.preventDefault();if(gate.classList.contains('flow'))return;
    const box=link.getBoundingClientRect();
    gate.style.left=(e.detail?e.clientX:box.left+box.width/2)+'px';gate.style.top=(e.detail?e.clientY:box.top+box.height/2)+'px';
    gate.classList.add('flow');setTimeout(()=>location.assign(link.href),550);
  });
  window.addEventListener('pageshow',()=>gate.classList.remove('flow'));
})();
