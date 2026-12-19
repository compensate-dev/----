// 入廊题签只在漫游首帧后出现；所有特效均在独立的短时图层上绘制。
window.showInkIntro = function (hall, flat, reduce) {
  const layer=document.createElement('div');
  layer.className='ink-intro';
  const touch=matchMedia('(pointer:coarse)').matches;
  const guidance=flat
    ? (touch ? ['滑动换帖','轻点赏析'] : ['方向键换帖','拖动浏览','点帖赏析'])
    : (touch ? ['上下滑动行走','左右滑动转身','轻点赏析']
      : ['<kbd>W</kbd><kbd>S</kbd> 行走','拖动鼠标转身','点帖赏析']);
  layer.innerHTML=`
    <div class="ink-prologue">
      <div class="ink-kicker" aria-hidden="true">李煜词句习帖</div>
      <div class="ink-brushmark" aria-hidden="true"><span></span><b>重光</b></div>
      <div class="ink-directions" role="status">${guidance.map(s=>`<span>${s}</span>`).join('')}</div>
    </div>`;
  const title=layer.querySelector('.ink-brushmark span');
  title.textContent=hall.querySelector('#ink-title').textContent;
  let frame, timer;
  function close(){
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    layer.remove();
    // 回廊还会保留关闭回调；退出后立即释放高分辨率画布。
    layer.replaceChildren();
  }
  function dissolve(){
    if(!layer.clientWidth || !layer.clientHeight){close();return;}
    layer.classList.add('is-dispersing');
    if(reduce.matches){
      timer=setTimeout(close,450);
      return;
    }
    const canvas=document.createElement('canvas');
    canvas.setAttribute('aria-hidden','true');
    const ctx=canvas.getContext('2d');
    if(!ctx){
      layer.classList.add('ink-fade');
      timer=setTimeout(close,450);
      return;
    }
    const area=layer.getBoundingClientRect(), rect=title.getBoundingClientRect();
    const ratio=Math.min(devicePixelRatio,1.5);
    canvas.width=Math.round(area.width*ratio);
    canvas.height=Math.round(area.height*ratio);
    ctx.scale(ratio,ratio);
    layer.append(canvas);

    // 只读取题字这一小块，沿真实笔锋挑选金屑、游丝和枫叶的起点。
    const stamp=document.createElement('canvas');
    stamp.width=Math.ceil(rect.width);
    stamp.height=Math.ceil(rect.height);
    const ink=stamp.getContext('2d',{willReadFrequently:true});
    const style=getComputedStyle(title);
    ink.font=`${style.fontSize} ${style.fontFamily}`;
    ink.textBaseline='middle';
    ink.textAlign='center';
    const letters=Array.from(title.textContent);
    letters.forEach((letter,i)=>ink.fillText(letter,(i+.5)*rect.width/letters.length,rect.height*.5));
    const pixels=ink.getImageData(0,0,stamp.width,stamp.height).data;
    const points=[];
    for(let i=3;i<pixels.length;i+=8)if(pixels[i]>126)points.push(i>>2);
    const rand=Math.random, scale=Math.min(1.4,rect.height/120);
    const specks=Array.from({length:area.width<680?102:178},(_,i)=>{
      const pos=points[Math.floor(rand()*points.length)] ?? rand()*stamp.width*stamp.height;
      const x=pos%stamp.width, y=Math.floor(pos/stamp.width);
      const leaf=i%8===0, thread=!leaf && i%4===1;
      return {
        x:rect.left-area.left+x, y:rect.top-area.top+y, leaf, thread,
        delay:70+670*x/rect.width+rand()*75, life:820+rand()*510,
        dx:(90+rand()*245)*scale, dy:(rand()-.67)*260*scale,
        wave:(12+rand()*38)*scale, spin:rand()*6.28,
        size:leaf?(9+rand()*12)*Math.sqrt(scale):.6+rand()*1.5,
        color:['#b4331b','#e35c21','#c94b14','#ee862c'][Math.floor(rand()*4)]
      };
    });
    const maple=new Path2D('M0 -1.1 L.12 -.67 .24 -.74 .19 -.24 .55 -.62 .51 -.41 .94 -.49 .72 -.12 1 -.09 .45 .22 .66 .4 .12 .4 0 .56 -.12 .4 -.66 .4 -.45 .22 -1 -.09 -.72 -.12 -.94 -.49 -.51 -.41 -.55 -.62 -.19 -.24 -.24 -.74 -.12 -.67 Z');
    const veins=new Path2D('M.1 .94 Q0 .69 0 .22 L0 -.89 M-.68 -.31 L0 .22 .66 -.32');
    ctx.lineCap='round';
    const start=performance.now();
    function draw(now){
      const ms=now-start;
      if(ms>2150){close();return;}
      // 软边遮罩与粒子沿同一个风向逐笔推进。
      const edge=(ms-110)/6.7;
      title.style.maskImage=`linear-gradient(106deg,transparent ${edge-13}%,black ${edge+13}%)`;
      ctx.clearRect(0,0,area.width,area.height);
      for(const p of specks){
        const t=(ms-p.delay)/p.life;
        if(t<=0 || t>=1)continue;
        const angle=t*5+p.spin;
        const x=p.x+p.dx*t, y=p.y+p.dy*t+p.wave*(Math.sin(angle)-Math.sin(p.spin));
        const alpha=Math.min(1,t*8,(1-t)*2.1);
        ctx.globalAlpha=alpha;
        if(p.leaf){
          ctx.save();
          ctx.translate(x,y);
          ctx.rotate(p.spin+t*3.8);
          const size=p.size*Math.min(1,t*5);
          ctx.scale(size*(.25+.75*Math.abs(Math.cos(angle))),size);
          ctx.fillStyle=p.color;
          ctx.fill(maple);
          ctx.strokeStyle='#ffbd60';
          ctx.lineWidth=.036;
          ctx.stroke(maple);
          ctx.stroke(veins);
          ctx.restore();
        }else{
          if(p.thread){
            const tail=Math.max(0,t-.38);
            const tx=p.x+p.dx*tail, ty=p.y+p.dy*tail+p.wave*(Math.sin(tail*5+p.spin)-Math.sin(p.spin));
            const step=(t-tail)/3;
            const gold=ctx.createLinearGradient(tx,ty,x,y);
            gold.addColorStop(0,'#fba63800');
            gold.addColorStop(1,'#ffdd85');
            ctx.strokeStyle=gold;
            ctx.lineWidth=p.size*.65;
            ctx.beginPath();
            ctx.moveTo(tx,ty);
            ctx.bezierCurveTo(tx+p.dx*step,ty+step*(p.dy+5*p.wave*Math.cos(tail*5+p.spin)),
              x-p.dx*step,y-step*(p.dy+5*p.wave*Math.cos(angle)),x,y);
            ctx.stroke();
          }
          ctx.fillStyle=p.thread?'#fff9d5':'#ffcc68';
          ctx.beginPath();
          ctx.arc(x,y,p.size*(.7+.3*Math.sin(angle*3)),0,Math.PI*2);
          ctx.fill();
        }
      }
      frame=requestAnimationFrame(draw);
    }
    frame=requestAnimationFrame(draw);
  }
  // 等首帧提交，避免把着色器编译和初次布景耗时算进阅读时间。
  frame=requestAnimationFrame(()=>{
    frame=requestAnimationFrame(()=>{
      hall.append(layer);
      timer=setTimeout(dissolve,2500);
    });
  });
  return close;
};
