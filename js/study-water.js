// 用原画坐标描岸，画面与两层画布共用居中裁切和左右镜像。
(() => {
  const size=768, right=854, tau=2*Math.PI;
  const pond=new Path2D(`M369 586 L405 581 415 576 450 574 458 569 495 562 497 552
    534 547 621 539 705 535 732 526 732 510 787 504 818 499 854 498
    V734 L729 719 720 689 679 680 676 650 631 640 465 619 396 608 Z`);
  const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
  const between=(lo,hi)=>lo+(hi-lo)*Math.random();

  // 只计算池面：一个格子宽四像素、高两像素，圆波在俯视的水面上呈椭圆。
  function waterField(canvas,image){
    const ctx=canvas.getContext('2d');
    const x0=350,y0=480,cols=126,rows=128;
    let height=new Float32Array(cols*rows),last=height.slice();
    const wet=[],mask=new Uint8Array(cols*rows);
    canvas.width=canvas.height=size;
    for(let j=1;j<rows-1;j++){
      for(let i=1;i<cols-1;i++){
        if(ctx.isPointInPath(pond,x0+4*i+2,y0+2*j+1)){
          mask[j*cols+i]=1;
          wet.push(j*cols+i);
        }
      }
    }
    ctx.setTransform(-1,0,0,1,right,0);
    ctx.clip(pond);
    function drop(x,y,power){
      const u=(x-x0)/4,v=(y-y0)/2;
      for(let j=Math.max(1,Math.floor(v)-4);j<=Math.min(rows-2,v+4);j++){
        for(let i=Math.max(1,Math.floor(u)-4);i<=Math.min(cols-2,u+4);i++){
          if(!mask[j*cols+i])continue;
          const d=(i-u)**2+(j-v)**2;
          height[j*cols+i]+=power*Math.exp(-d*.34);
        }
      }
    }
    function step(){
      for(let k=0;k<wet.length;k++){
        const i=wet[k];
        const near=height[i-1]+height[i+1]+height[i-cols]+height[i+cols];
        last[i]=.971*(.44*near+.24*height[i]-last[i]);
      }
      [height,last]=[last,height];
    }
    // 从底画取样，不读回图片像素，本地双击打开时也可以拨水。
    function draw(){
      step();
      step();
      ctx.clearRect(x0,y0,cols*4,rows*2);
      for(let k=0;k<wet.length;k++){
        const i=wet[k];
        const dx=height[i+1]-height[i-1],dy=height[i+cols]-height[i-cols];
        // 小于半个原画像素的偏移交给底画，避开拨水尾声的大量零碎重绘。
        if(Math.abs(dx)+Math.abs(dy)<.23)continue;
        const x=x0+(i%cols)*4,y=y0+Math.floor(i/cols)*2;
        ctx.drawImage(image,x+clamp(dx*2.5,-7,7),y+clamp(dy*1.7,-4,4),4,2,x,y,4,2);
      }
    }
    return {drop,draw};
  }

  window.createStudyRiver=home=>{
    const windowBox=home.querySelector('.study-river');
    const image=windowBox.querySelector('.study-landscape');
    const surface=windowBox.querySelector('.study-current');
    const weather=windowBox.querySelector('.study-weather');
    const hint=home.querySelector('.study-ripple-hint');
    const reduced=matchMedia('(prefers-reduced-motion:reduce)');
    const ctx=weather.getContext('2d');
    const rings=[],petals=[];
    let active=false,frame=0,water,elapsed=0,lastTime=0,nextDrop=0,nextBloom=0,nextTrail=0,previous;
    const rain=Array.from({length:82},()=>({
      x:between(-40,850),y:between(-60,768),speed:between(390,700),length:between(9,29)
    }));
    // 远处石岸与近处台阶之间的落点，均在圆窗可见范围内。
    function landing(){
      const x=between(449,751);
      const top=x<507?579:x<629?556:539;
      return {x,y:between(top,Math.min(624+(x-510)*.12,369+Math.sqrt(378**2-(x-470)**2)))};
    }
    function ripple(x,y,power){
      water.drop(x,y,power);
      if(rings.length>=18)rings.shift();
      rings.push({x,y,start:elapsed,power});
    }
    function drawRings(){
      ctx.save();
      ctx.clip(pond);
      for(let i=rings.length-1;i>=0;i--){
        const {x,y,start,power}=rings[i];
        const strong=power>3;
        const age=(elapsed-start)/(strong?1.52:.94);
        if(age>=1){rings.splice(i,1);continue;}
        const radius=2+(strong?122:37)*(1-(1-age)**1.4);
        ctx.globalAlpha=(1-age)**1.6*(strong?.91:.63);
        ctx.lineWidth=strong?1.7:1.15;
        for(const r of [radius,radius-(strong?15:8)]){
          if(r<=0)continue;
          ctx.beginPath();
          ctx.ellipse(x,y+1.25,r,r*.32,0,.1,Math.PI+.5);
          ctx.strokeStyle='#38595895';
          ctx.stroke();
          ctx.beginPath();
          ctx.ellipse(x,y,r,r*.32,0,-.8,Math.PI+.84);
          ctx.strokeStyle='#fffae8';
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    function bloom(age=0){
      if(petals.length>=13)return;
      const branch=between(231,528);
      petals.push({
        x:branch,y:branch*.48+between(44,126),target:landing(),
        phase:between(0,tau),width:between(4.1,7.2),start:elapsed-age,
        duration:between(4.4,6.9),floating:false
      });
    }
    function drawPetals(){
      for(let i=petals.length-1;i>=0;i--){
        const petal=petals[i],{x,y,start,phase,duration,width,target}=petal;
        const age=elapsed-start,rest=age-duration;
        if(rest>2){petals.splice(i,1);continue;}
        const t=Math.min(age/duration,1),sway=Math.sin(age*3.4+phase)*Math.sin(Math.PI*t);
        if(rest>=0 && !petal.floating){
          petal.floating=true;
          ripple(target.x,target.y,1.8);
        }
        ctx.save();
        ctx.translate(x+(target.x-x)*t+38*sway+Math.max(0,rest)*5,y+(target.y-y)*t+9*sway);
        ctx.rotate(rest<0?phase+age*1.6:-.12+.13*Math.sin(age*2));
        ctx.scale(width,width*(rest<0?.17+.53*Math.abs(Math.cos(age*3+phase)):.32));
        ctx.globalAlpha=.91*Math.min(1,age*2,2-rest);
        ctx.beginPath();
        ctx.moveTo(-1,.29);
        ctx.bezierCurveTo(-.67,-1.23,.09,-1.07,.42,-.64);
        ctx.bezierCurveTo(1.3,-.72,1.28,.42,.56,.66);
        ctx.quadraticCurveTo(-.26,1,-1,.29);
        ctx.fillStyle=width>5.3?'#cb6b58':'#e59d83';
        ctx.fill();
        ctx.fillStyle='#fad0ac';
        ctx.beginPath();
        ctx.moveTo(-1,.29);
        ctx.quadraticCurveTo(.65,-.12,.89,-.36);
        ctx.quadraticCurveTo(.99,.82,-1,.29);
        ctx.fill();
        ctx.restore();
      }
    }
    function drawRain(dt){
      ctx.beginPath();
      for(const streak of rain){
        streak.y+=streak.speed*dt;
        if(streak.y>size){streak.y=-36;streak.x=between(-40,850);}
        const {x,y,length}=streak;
        const u=x+y*.155;
        ctx.moveTo(u,y);
        ctx.lineTo(u+length*.155,y+length);
      }
      ctx.lineWidth=1.05;
      ctx.strokeStyle='#fffef48c';
      ctx.stroke();
    }
    function tick(now){
      frame=requestAnimationFrame(tick);
      if(now-lastTime<1000/32)return;
      const dt=Math.min(.08,(now-lastTime)/1000);
      elapsed+=dt;
      lastTime=now;
      if(elapsed>=nextDrop){
        const {x,y}=landing();
        ripple(x,y,between(.64,1.34));
        nextDrop=elapsed+between(.16,.41);
      }
      if(elapsed>=nextBloom){bloom();nextBloom=elapsed+between(1.16,2.1);}
      ctx.clearRect(right-size,0,size,size);
      drawRain(dt);
      drawPetals();
      water.draw();
      drawRings();
    }
    function sync(){
      cancelAnimationFrame(frame);
      frame=0;
      previous=null;
      const run=active&&!reduced.matches&&!document.hidden&&image.naturalWidth>0;
      surface.hidden=weather.hidden=hint.hidden=!run;
      if(!run)return;
      if(!water){
        water=waterField(surface,image);
        weather.width=weather.height=size;
        ctx.setTransform(-1,0,0,1,right,0);
        for(const age of [1.8,3.2,4])bloom(age);
      }
      lastTime=performance.now();
      frame=requestAnimationFrame(tick);
    }
    function disturb(event){
      if(!frame||event.target.closest('a,button'))return;
      const box=windowBox.getBoundingClientRect();
      const x=right-(event.clientX-box.left)*size/box.width;
      const y=(event.clientY-box.top)*size/box.height;
      if((x-470)**2+(y-384)**2>384**2||!ctx.isPointInPath(pond,right-x,y)){
        previous=null;
        return;
      }
      if(event.type==='pointerdown')ripple(x,y,6.2);
      else{
        const from=previous||{x,y};
        const distance=Math.hypot(x-from.x,y-from.y);
        if(previous&&distance<5)return;
        const count=clamp(Math.ceil(distance/9),1,8);
        for(let i=1;i<=count;i++)water.drop(from.x+(x-from.x)*i/count,from.y+(y-from.y)*i/count,2.4);
        if(!previous||elapsed>=nextTrail){ripple(x,y,1.2);nextTrail=elapsed+.17;}
      }
      previous={x,y};
      hint.classList.add('is-known');
    }
    home.addEventListener('study:breeze',()=>{
      if(!frame)return;
      const {x,y}=landing();
      ripple(x,y,5.6);
      bloom();
      bloom(.4);
    });
    for(const type of ['pointerdown','pointermove'])home.addEventListener(type,disturb,{passive:true});
    for(const type of ['pointerleave','pointercancel','pointerup'])home.addEventListener(type,()=>{previous=null;});
    reduced.addEventListener('change',sync);
    document.addEventListener('visibilitychange',sync);
    image.addEventListener('load',sync,{once:true});
    return visible=>{active=visible;sync();};
  };
})();
