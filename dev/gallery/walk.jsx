import React, {useLayoutEffect,useMemo} from 'react';
import {createRoot} from 'react-dom/client';
import {Canvas,useFrame,useThree} from '@react-three/fiber';
import {
  AdditiveBlending,BoxGeometry,DefaultLoadingManager,Group,ImageLoader,MathUtils,Mesh,MeshBasicMaterial,
  PCFShadowMap,Raycaster,Vector2,Vector3,ACESFilmicToneMapping
} from 'three';
import {interior} from './interior.js';
import {bakeOcclusion} from './occlusion.js';
import {sunbeams} from './sunbeams.js';
import {galleryFilm} from './film.js';
import {createAmbience} from './ambience.js';

const {clamp,lerp}=MathUtils;
const reduced=matchMedia('(prefers-reduced-motion:reduce)');
const EYE=1.58;
const TAU=Math.PI*2;
const HALF_SPAN=2.3;
const STRIDE=.78;
const WALK_SPEED=2.15;
const mod=(n,count)=>(n%count+count)%count;
const wrap=angle=>Math.atan2(Math.sin(angle),Math.cos(angle));
const polar=(radius,angle)=>({x:-radius*Math.cos(angle),z:-radius*Math.sin(angle)});
const angleOf=(x,z)=>Math.atan2(-z,-x);

// 回廊几何与相机坐姿共用同一套尺寸，自由行走和空气墙都从这里取数。
function layoutFor(count,compact){
  const step=TAU/count;
  const radius=HALF_SPAN/Math.tan(step/2);
  return {
    step,radius,
    start:compact?3.85:3.77,
    forward:compact?.32:-Math.min(.48,step*.78),
    walkRadius:radius+.1,
  };
}
function corridorPose(layout,index){
  const angle=index*layout.step-layout.start/layout.radius;
  return {...polar(layout.walkRadius,angle),yaw:-angle+layout.forward};
}
function gardenPose(layout,index){
  const angle=index*layout.step;
  return {...polar(layout.radius-.73,angle),yaw:-angle-Math.PI/2};
}
function focusPose(layout,index){
  const angle=index*layout.step;
  return {...polar(layout.radius+.29,angle),yaw:-angle+Math.PI/2};
}
const nearestAngle=(target,current)=>current+wrap(target-current);

// 装裱和枫叶合成都只读原图，真正上传显卡的是合成后的画布。每次重试独立加载。
function loadImages(works,progress){
  const loader=new ImageLoader();
  const sources=[...works,{src:'../assets/image/maple-pair.webp'}];
  let loaded=0;
  return Promise.all(sources.map(async ({preview,src})=>{
    let image;
    if(preview && preview!==src)image=await loader.loadAsync(preview).catch(()=>null);
    if(!image){
      try{image=await loader.loadAsync(src);}
      catch(cause){throw new Error(`回廊图片载入失败：${src}`,{cause});}
    }
    progress(++loaded,sources.length);
    return {image};
  }));
}

function Room({api,works,images,callbacks,ambience}) {
  const {camera,invalidate,gl,size,scene}=useThree();
  const room=useMemo(()=>interior(works,images,gl,images[works.length]),[images,works,gl]);
  const {bays,world,radius,step,mirror}=room;
  const body=api.body;
  const air=useMemo(()=>({time:0,shadow:0,mirror:0,timer:0}),[]);
  const ray=useMemo(()=>new Raycaster(),[]);
  const pointer=useMemo(()=>new Vector2(),[]);
  const compact=size.width/size.height<1.05;
  const layout=useMemo(()=>layoutFor(works.length,compact),[works.length,compact]);
  // 观庭横屏容纳两侧悬枝，竖屏保留近岸水面；不改变廊内行走和临帖取景。
  const gardenFov=clamp(MathUtils.radToDeg(2*Math.atan(.96*size.height/size.width)),60.5,73);
  const cosHalf=Math.cos(step/2);
  // 柱列内缘就是回廊的物理边界。留出身体半径，形成不会穿墙或穿柱的空气墙。
  const innerWall=(radius-2.32)/cosHalf+.42;
  const outerWall=(radius+2.32)/cosHalf-.42;
  const clampCorridor=useMemo(()=>point=>{
    const r=Math.hypot(point.x,point.z);
    if(r<1e-6)return;
    const next=clamp(r,innerWall,outerWall);
    if(next!==r){
      const scale=next/r;
      point.x*=scale;
      point.z*=scale;
    }
  },[innerWall,outerWall]);
  const canvas=gl.domElement;
  const artPoint=useMemo(()=>new Vector3(),[]);
  const cornerA=useMemo(()=>new Vector3(),[]);
  const cornerB=useMemo(()=>new Vector3(),[]);
  const touch=matchMedia('(pointer:coarse)').matches;
  // 仅移动端保留靠近作品时的轻量金线高亮；电脑端只显示作品旁的 F 提示。
  const highlight=useMemo(()=>{
    const material=new MeshBasicMaterial({
      color:0xffd58c,transparent:true,opacity:0,blending:AdditiveBlending,
      depthWrite:false,toneMapped:false
    });
    const group=new Group();
    group.name='作品高亮';
    group.visible=false;
    for(const [geometry,x,y,z] of [
      [new BoxGeometry(.012,.024,1.56),0,1.23,0],
      [new BoxGeometry(.012,.024,1.56),0,-1.23,0],
      [new BoxGeometry(.012,2.484,.024),0,0,.768],
      [new BoxGeometry(.012,2.484,.024),0,0,-.768]
    ]){
      const bar=new Mesh(geometry,material);
      bar.position.set(x,y,z);
      bar.renderOrder=4;
      group.add(bar);
    }
    group.userData.material=material;
    group.userData.bay=-1;
    if(bays[0]?.group){
      group.position.set(-2.33,1.71,0);
      bays[0].group.add(group);
    }
    return group;
  },[bays]);

  useLayoutEffect(()=>{api.layout=layout;},[api,layout]);
  useLayoutEffect(()=>{
    camera.layers.enable(1);
    gl.shadowMap.autoUpdate=false;
    gl.shadowMap.needsUpdate=true;
    scene.environment=room.environment;
    scene.environmentIntensity=.41;
    const cancel=bakeOcclusion(room.panel,radius,room.floorMat,room.wallMat,invalidate);
    for(const mat of room.walls)mat.aoMap=room.wallMat.aoMap;
    const sunlight=sunbeams(room,gl,scene,invalidate);
    const film=galleryFilm(gl,sunlight.uniforms);
    air.film=film;
    return ()=>{
      air.film=null;
      film?.dispose();
      sunlight.dispose();
      cancel();
      scene.environment=null;
      room.dispose();
    };
  },[room,scene,gl,camera,invalidate,radius,air]);

  // 进入回廊即尝试起声；若自动播放被拦截，首次点击、滚轮或按键会补上。
  useLayoutEffect(()=>{
    ambience.start();
    const resume=()=>{ if(api.active)ambience.resume(); };
    const events=[['pointerdown',resume],['keydown',resume],['wheel',resume],['touchstart',resume]];
    for(const [type,fn] of events)window.addEventListener(type,fn,{passive:true});
    const visibility=()=>{
      if(document.hidden)ambience.pause();
      else if(api.active)ambience.resume();
    };
    document.addEventListener('visibilitychange',visibility);
    return ()=>{
      for(const [type,fn] of events)window.removeEventListener(type,fn);
      document.removeEventListener('visibilitychange',visibility);
      ambience.pause();
    };
  },[ambience,api]);

  useLayoutEffect(()=>{
    const keys=body.keys;
    let gesture;
    const blocked=()=>!api.active || !!document.querySelector('dialog[open]');
    const wake=()=>{if(api.active && !document.hidden)invalidate()};
    const clear=()=>{
      clearTimeout(air.timer);
      gesture=null;
      keys.clear();
      body.joystick.x=body.joystick.y=0;
      body.freeMouse=false;
      body.resumeLockAfterCtrl=false;
      body.near=-1;
      body.glow=0;
      highlight.visible=false;
      highlight.userData.material.opacity=0;
      for(const bay of bays){
        const art=bay.art;
        if(!art?.material)continue;
        art.userData.highlight=0;
        art.material.emissiveIntensity=art.userData.baseEmissive??art.material.emissiveIntensity;
      }
      canvas.style.cursor=document.pointerLockElement===canvas?'none':'grab';
    };
    api.wake=wake;
    api.clear=clear;
    api.canvas=canvas;
    api.setJoystick=(x,y)=>{
      body.joystick.x=clamp(x,-1,1);
      body.joystick.y=clamp(y,-1,1);
      wake();
    };

    function pick(x,y){
      const rect=canvas.getBoundingClientRect();
      pointer.set((x-rect.left)/rect.width*2-1,1-(y-rect.top)/rect.height*2);
      ray.setFromCamera(pointer,camera);
      ray.far=radius+5;
      const hit=ray.intersectObjects(room.artworks,false)[0];
      if(!hit)return;
      ray.far=hit.distance;
      if(!ray.intersectObjects(room.pickables,false).length)return bays.find(b=>b.art===hit.object);
    }

    function down(e){
      if(!e.isPrimary || e.button!==0 || blocked() || body.focus!==null)return;
      if(body.freeMouse || e.ctrlKey)return;
      // 已锁定鼠标时，左键只维持环顾，不触发点选。
      if(document.pointerLockElement===canvas)return;
      gesture={
        x:e.clientX,y:e.clientY,id:e.pointerId,pointerType:e.pointerType,
        originX:body.goal.x,originZ:body.goal.z,
        originGarden:body.gardenPos,originGardenLook:body.gardenLookGoal,
        yaw:body.yawGoal,pitch:body.pitchGoal
      };
      // 某些浏览器在指针锁切换的同一帧会拒绝捕获指针，不能让它打断场景交互。
      try{
        if(canvas.setPointerCapture && e.pointerId!=null)canvas.setPointerCapture(e.pointerId);
      }catch{ /* 指针已被锁定或事件目标刚失焦时安全忽略 */ }
      canvas.focus({preventScroll:true});
      if(!body.garden && e.pointerType==='mouse' && canvas.requestPointerLock){
        try{
          const request=canvas.requestPointerLock();
          request?.catch?.(()=>{});
        }catch{ /* 不支持指针锁时退回拖动环顾 */ }
      }
      wake();
    }

    function move(e){
      if(blocked() || body.focus!==null)return;
      if(document.pointerLockElement===canvas || body.freeMouse)return;
      if(!gesture){
        if(e.pointerType==='mouse' && document.pointerLockElement!==canvas){
          canvas.style.cursor=!body.garden && pick(e.clientX,e.clientY)?'zoom-in':'grab';
        }
        return;
      }
      if(e.pointerId!==gesture.id)return;
      const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
      if(body.garden){
        if(!gesture.axis){
          if(Math.hypot(dx,dy)<6)return;
          gesture.axis=Math.abs(dx)>Math.abs(dy)?'look':'walk';
        }
        canvas.style.cursor='grabbing';
        if(gesture.axis==='walk'){
          body.gardenGoal=gesture.originGarden-dy/Math.max(170,size.height*.41);
          body.gardenLookGoal=0;
        }else{
          body.gardenLookGoal=clamp(gesture.originGardenLook+dx/size.width*1.35,-.88,.88);
        }
        wake();
        return;
      }
      if(!gesture.axis){
        if(Math.hypot(dx,dy)<6)return;
        gesture.axis=gesture.pointerType==='mouse'
          ?(Math.abs(dx)>Math.abs(dy)?'look':'walk')
          :'look';
      }
      canvas.style.cursor='grabbing';
      if(gesture.axis==='walk'){
        const distance=-dy/Math.max(170,size.height*.41)*4.56;
        let dirX,dirZ;
        if(body.garden){
          const angle=angleOf(body.goal.x,body.goal.z);
          dirX=Math.sin(angle);
          dirZ=-Math.cos(angle);
        }else{
          dirX=-Math.sin(gesture.yaw);
          dirZ=-Math.cos(gesture.yaw);
        }
        body.goal.x=gesture.originX+dirX*distance;
        body.goal.z=gesture.originZ+dirZ*distance;
        clampCorridor(body.goal);
      }else{
        body.lookMode='free';
        body.yawGoal=wrap(gesture.yaw-dx/size.width*(body.garden?1.8:2.4));
        if(gesture.pointerType!=='mouse'){
          body.pitchGoal=clamp(gesture.pitch-dy/size.height*(body.garden?1.15:1.75),-.5,.5);
        }
      }
      wake();
    }

    function up(e){
      if(!gesture || e.pointerId!==gesture.id)return;
      // 电脑端点击用于锁定鼠标、观看统一走 F；触屏轻触作品才直接进入赏析。
      const tap=e.pointerType!=='mouse' && !gesture.axis && e.type==='pointerup';
      gesture=null;
      canvas.style.cursor=document.pointerLockElement===canvas?'none':'grab';
      if(tap && !blocked()){
        if(body.garden){body.gardenLookGoal=0;wake();}
        else{
          const bay=pick(e.clientX,e.clientY);
          if(bay)api.open(bay.number);
          else{body.pitchGoal=0;wake();}
        }
      }
    }

    function wheel(e){
      if(blocked() || e.ctrlKey || e.metaKey)return;
      e.preventDefault();
      if(body.focus!==null)return;
      const delta=Math.abs(e.deltaY)>=Math.abs(e.deltaX)?e.deltaY:e.deltaX;
      if(!delta)return;
      const pixels=delta*(e.deltaMode===1?36:e.deltaMode===2?400:1);
      if(body.garden){
        // 观庭沿用原版：滚轮只在回廊圆弧上移步，并收回左右顾盼。
        const amount=clamp(body.gardenGoal-body.gardenPos+pixels/405,-2.2,2.2);
        body.gardenGoal=body.gardenPos+amount;
        body.gardenLookGoal=0;
        wake();
        return;
      }
      const distance=clamp(pixels/405*4.56,-8,8);
      const dirX=-Math.sin(body.yaw);
      const dirZ=-Math.cos(body.yaw);
      body.goal.x+=dirX*distance;
      body.goal.z+=dirZ*distance;
      clampCorridor(body.goal);
      wake();
    }

    function pointerMove(e){
      if(document.pointerLockElement!==canvas || body.garden || body.freeMouse || blocked() || body.focus!==null)return;
      // 某些浏览器在刚锁定鼠标时会抛出一次数百像素的异常位移，忽略首两帧并限幅。
      if(body.lockSkip>0 || performance.now()-body.lockAt<80){
        body.lockSkip=Math.max(0,body.lockSkip-1);
        return;
      }
      const dx=clamp(e.movementX||0,-42,42),dy=clamp(e.movementY||0,-42,42);
      if(!dx && !dy)return;
      body.lookMode='free';
      body.yawGoal=wrap(body.yawGoal-dx*.0022);
      body.pitchGoal=clamp(body.pitchGoal-dy*.0017,-.5,.5);
      wake();
    }

    function lockChange(){
      if(document.pointerLockElement===canvas){
        gesture=null;
        body.freeMouse=false;
        body.lockAt=performance.now();
        body.lockSkip=2;
        canvas.style.cursor='none';
      }else canvas.style.cursor=body.freeMouse?'default':'grab';
      wake();
    }

    function key(e){
      if(blocked())return;
      if(e.code==='ControlLeft' || e.code==='ControlRight'){
        keys.add(e.code);
        if(!body.freeMouse){
          body.freeMouse=true;
          body.resumeLockAfterCtrl=document.pointerLockElement===canvas;
          if(body.resumeLockAfterCtrl){
            document.exitPointerLock?.();
            canvas.style.cursor='default';
          }
          wake();
        }
        return;
      }
      const control=e.target?.closest?.('input,textarea,select');
      // 音量滑杆只需保留方向键等原生操作；WASD 仍应继续控制行走。
      const rangeWalk=control?.matches?.('input[type=range]')
        && ['KeyW','KeyS','KeyA','KeyD'].includes(e.code);
      if(e.altKey || e.metaKey || e.ctrlKey || (control && !rangeWalk))return;
      if(e.code==='Escape'){
        if(document.pointerLockElement===canvas){document.exitPointerLock?.();return;}
        if(body.garden){api.viewGarden(false);return;}
        if(body.focus!==null){api.cancelFocus();return;}
        return;
      }
      if(body.focus!==null)return;
      if(e.code==='Enter' && (e.target===canvas || e.target===document.body || e.target===api.host.parentNode)){
        e.preventDefault();
        if(body.garden)api.viewGarden(false);
        else api.open();
        return;
      }
      if(e.code==='KeyF'){
        if(body.garden)return;
        e.preventDefault();
        if(!e.repeat)api.open(body.near>=0?body.near:undefined);
        return;
      }
      if(e.code==='ArrowLeft' || e.code==='ArrowRight'){
        e.preventDefault();
        if(!e.repeat)api.advance(e.code==='ArrowRight'?1:-1);
        return;
      }
      if(!['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown'].includes(e.code))return;
      e.preventDefault();
      if(!e.repeat){
        keys.add(e.code);
        if(body.garden){
          if(e.code==='KeyW'||e.code==='ArrowUp'){body.gardenGoal+=.13;body.gardenLookGoal=0;}
          else if(e.code==='KeyS'||e.code==='ArrowDown'){body.gardenGoal-=.13;body.gardenLookGoal=0;}
          else if(e.code==='KeyA')body.gardenLookGoal=clamp(body.gardenLookGoal+.18,-.88,.88);
          else if(e.code==='KeyD')body.gardenLookGoal=clamp(body.gardenLookGoal-.18,-.88,.88);
        }
      }
      wake();
    }

    const release=e=>{
      keys.delete(e.code);
      if(e.code!=='ControlLeft' && e.code!=='ControlRight')return;
      if(keys.has('ControlLeft') || keys.has('ControlRight'))return;
      if(!body.freeMouse)return;
      body.freeMouse=false;
      const relock=body.resumeLockAfterCtrl;
      body.resumeLockAfterCtrl=false;
      if(relock && api.active && !body.garden && body.focus===null && !document.querySelector('dialog[open]')){
        canvas.style.cursor='grab';
        try{
          const request=canvas.requestPointerLock();
          request?.catch?.(()=>{canvas.style.cursor='grab';});
        }catch{ canvas.style.cursor='grab'; }
      }else canvas.style.cursor='grab';
      wake();
    };
    body.keys=keys;
    canvas.tabIndex=-1;
    canvas.setAttribute('aria-label',touch
      ?'书法回廊，使用左下摇杆行走，拖动画面环顾，轻触书法作品赏析'
      :'书法回廊，WASD 自由行走，移动鼠标环顾，按 F 查看当前书法作品，按住 Ctrl 操作鼠标');
    canvas.style.cursor='grab';
    const events=[
      [canvas,'pointerdown',down],[canvas,'pointermove',move],[canvas,'pointerup',up],
      [canvas,'pointercancel',up],[canvas,'lostpointercapture',up],
      [window,'keydown',key],[window,'keyup',release],[window,'blur',clear],[window,'focus',wake],
      [document,'visibilitychange',()=>document.hidden?clear():wake()],
      [document,'pointerlockchange',lockChange],[document,'mousemove',pointerMove],
      [reduced,'change',wake],[api.host.parentNode,'wheel',wheel]
    ];
    for(const [el,name,fn] of events)el.addEventListener(name,fn,{passive:false});
    wake();
    return ()=>{
      clearTimeout(air.timer);
      gesture=null;
      if(document.pointerLockElement===canvas)document.exitPointerLock?.();
      if(api.canvas===canvas)api.canvas=null;
      for(const [el,name,fn] of events)el.removeEventListener(name,fn);
    };
  },[room,api,size,camera,canvas,callbacks,invalidate,ray,pointer,air,clampCorridor]);
  // 改变窗口尺寸会重绑手势，但不应重复触发入廊。
  useLayoutEffect(()=>{callbacks.ready();},[callbacks]);

  useFrame((state,elapsed)=>{
    clearTimeout(air.timer);
    if(!api.active || document.hidden || body.reading)return;
    const dt=Math.min(elapsed,.075),keys=body.keys;
    const ease=rate=>reduced.matches?1:1-Math.exp(-dt*rate);
    const follow=(from,to,rate)=>Math.abs(to-from)<.0005?to:lerp(from,to,ease(rate));
    const followAngle=(from,to,rate)=>{
      const delta=wrap(to-from);
      return Math.abs(delta)<.0006?from+delta:from+delta*ease(rate);
    };
    const focus=body.focus;
    const aim=focus!==null;
    let input=0,moved=0,speed=0,foot=0,fovExtra=0,activityFlag=false;

    if(body.garden){
      // 观庭沿用原版：W/S 与滚轮沿圆弧移步，A/D 只在 ±.88 内左右顾盼。
      const arcKeys=(keys.has('KeyW')||keys.has('ArrowUp')?1:0)-(keys.has('KeyS')||keys.has('ArrowDown')?1:0);
      const lookKeys=(keys.has('KeyA')?1:0)-(keys.has('KeyD')?1:0);
      const arcInput=arcKeys+body.joystick.y;
      const lookInput=lookKeys+body.joystick.x;
      body.gardenGoal+=arcInput*dt*.54;
      if(Math.abs(lookInput)>.001)body.gardenLookGoal=clamp(body.gardenLookGoal+lookInput*dt*1.26,-.88,.88);
      const lastGarden=body.gardenPos;
      body.gardenPos=follow(lastGarden,body.gardenGoal,8);
      body.gardenLook=follow(body.gardenLook,body.gardenLookGoal,8);
      moved=Math.abs(body.gardenPos-lastGarden)*step*radius;
      speed=dt>0?moved/dt:0;
      input=Math.min(1,Math.hypot(arcInput,lookInput));
      foot=reduced.matches?0:Math.min(1,Math.abs(body.gardenPos-lastGarden)/Math.max(.001,dt)*2);
      activityFlag=Math.abs(body.gardenGoal-body.gardenPos)>.0006||Math.abs(body.gardenLookGoal-body.gardenLook)>.0008;
    }else{
      const keyForward=(keys.has('KeyW')||keys.has('ArrowUp')?1:0)-(keys.has('KeyS')||keys.has('ArrowDown')?1:0);
      const keyStrafe=(keys.has('KeyD')?1:0)-(keys.has('KeyA')?1:0);
      const forwardInput=keyForward+body.joystick.y;
      const strafeInput=keyStrafe+body.joystick.x;
      if((Math.abs(forwardInput)>.001||Math.abs(strafeInput)>.001)&&body.focus===null){
        const strength=Math.min(1,Math.hypot(forwardInput,strafeInput));
        const fx=-Math.sin(body.yaw),fz=-Math.cos(body.yaw);
        const rx=Math.cos(body.yaw),rz=-Math.sin(body.yaw);
        let mx=fx*forwardInput+rx*strafeInput,mz=fz*forwardInput+rz*strafeInput;
        const length=Math.hypot(mx,mz);
        if(length>0){
          body.goal.x+=mx/length*WALK_SPEED*strength*dt;
          body.goal.z+=mz/length*WALK_SPEED*strength*dt;
          clampCorridor(body.goal);
          input=strength;
        }
      }
      const lastX=body.pos.x,lastZ=body.pos.z,lastYaw=body.yaw;
      const moveRate=aim?6.3:9.8;
      body.pos.x=follow(body.pos.x,body.goal.x,moveRate);
      body.pos.z=follow(body.pos.z,body.goal.z,moveRate);
      clampCorridor(body.pos);
      const freeLook=body.lookMode!=='auto';
      body.yaw=followAngle(body.yaw,body.yawGoal,freeLook?30:(aim?5.6:7.6));
      body.pitch=follow(body.pitch,body.pitchGoal,freeLook?26:(aim?6:7.6));
      if(!freeLook&&Math.abs(wrap(body.yawGoal-body.yaw))<.0012&&Math.abs(body.pitchGoal-body.pitch)<.0012){
        body.yaw=nearestAngle(body.yawGoal,body.yaw);
        body.pitch=body.pitchGoal;
        body.lookMode='free';
      }
      body.close=follow(body.close,aim?1:0,6.7);
      const dx=body.pos.x-lastX,dz=body.pos.z-lastZ;
      moved=Math.hypot(dx,dz);
      speed=dt>0?moved/dt:0;
      body.gait=follow(body.gait,body.focus===null?clamp(speed/WALK_SPEED,0,1):0,11);
      body.stepPhase+=moved*Math.PI/STRIDE;
      foot=body.gait*(1-body.close);
      const yawRate=dt>0?wrap(body.yaw-lastYaw)/dt:0;
      const targetRoll=reduced.matches?0:clamp(yawRate*.0018,-.018,.018)*(1-body.close);
      body.roll=follow(body.roll,targetRoll,11);
      fovExtra=reduced.matches?0:body.gait*(1-body.close)*.85;
      activityFlag=Math.abs(body.goal.x-body.pos.x)+Math.abs(body.goal.z-body.pos.z)>.0006||
        Math.abs(wrap(body.yawGoal-body.yaw))>.0012||Math.abs(body.pitchGoal-body.pitch)>.001;
    }

    // 脚步按实际移动距离触发，空气墙挡住的原地按键不会发声。
    if(body.focus===null && speed>.25 && speed<3.8 && moved>.0002){
      body.stepDistance+=moved;
      if(body.stepDistance>=STRIDE){
        body.stepDistance-=STRIDE;
        body.stepSide*=-1;
        ambience.footstep({
          side:body.stepSide,
          strength:clamp(speed/WALK_SPEED,.6,1.15),
          wet:true
        });
      }
    }

    const angle=angleOf(body.pos.x,body.pos.z);
    let active=body.current;
    if(body.focus!==null)active=mod(body.focus,works.length);
    else if(body.garden)active=mod(Math.round(body.gardenPos),works.length);
    else if(body.close<.01)active=mod(Math.round((angle+layout.start/radius)/step),works.length);
    if(active!==body.current){
      body.current=active;
      callbacks.change(active);
    }

    const pitch=body.close;
    let targetPose;
    if(body.garden){
      const phase=body.gardenPos*step*radius*Math.PI/.78;
      const arc=body.gardenPos*step;
      const r=radius-.73+.021*Math.sin(phase)*foot;
      targetPose={
        x:-r*Math.cos(arc),
        y:EYE+.014*Math.sin(phase*2)*foot+.11,
        z:-r*Math.sin(arc),
        pitchX:.015+.108,
        yaw:-arc-Math.PI/2+body.gardenLook,
        roll:0,
        fov:gardenFov
      };
    }else{
      const bob=reduced.matches?0:.014*Math.sin(body.stepPhase*2)*foot;
      const sway=reduced.matches?0:Math.sin(body.stepPhase)*foot*.008;
      targetPose={
        x:body.pos.x+Math.cos(body.yaw)*sway,
        y:EYE+bob+.13*pitch,
        z:body.pos.z-Math.sin(body.yaw)*sway,
        pitchX:clamp(lerp(-.058,0,pitch)+body.pitch*(1-pitch),-.72,.72),
        yaw:body.yaw,
        roll:body.roll*(1-pitch),
        fov:lerp(compact?76:65,compact?73:64,pitch)+fovExtra
      };
    }

    let pose=targetPose;
    if(body.transitionFrom){
      const blend=reduced.matches?1:MathUtils.smootherstep(body.turn,0,1);
      const from=body.transitionFrom;
      pose={
        x:lerp(from.x,targetPose.x,blend),
        y:lerp(from.y,targetPose.y,blend),
        z:lerp(from.z,targetPose.z,blend),
        pitchX:lerp(from.pitchX,targetPose.pitchX,blend),
        yaw:from.yaw+wrap(targetPose.yaw-from.yaw)*blend,
        roll:lerp(from.roll,targetPose.roll,blend),
        fov:lerp(from.fov,targetPose.fov,blend)
      };
      body.turn=reduced.matches?1:clamp(body.turn+dt/.98,0,1);
      if(body.turn>=1)body.transitionFrom=null;
    }
    camera.position.set(pose.x,pose.y,pose.z);
    camera.rotation.set(pose.pitchX,pose.yaw,pose.roll,'YXZ');
    if(camera.fov!==pose.fov){camera.fov=pose.fov;camera.updateProjectionMatrix();}
    camera.updateMatrixWorld();
    body.cameraState={...pose};

    // 靠近作品时：电脑端只在画旁给 F 提示；手机端保留金线高亮与轻触提示。
    let near=-1;
    if(!body.garden&&body.focus===null&&!body.reading){
      const fwdX=-Math.sin(body.yaw),fwdZ=-Math.cos(body.yaw);
      let best=-Infinity;
      for(let i=0;i<bays.length;i++){
        const art=bays[i].art;
        if(!art)continue;
        art.getWorldPosition(artPoint);
        const vx=artPoint.x-body.pos.x,vz=artPoint.z-body.pos.z;
        const dist=Math.hypot(vx,vz);
        if(dist<.32||dist>3.35)continue;
        const facing=(vx*fwdX+vz*fwdZ)/dist;
        if(facing<.22)continue;
        const score=facing-dist*.08;
        if(score>best){best=score;near=i;}
      }
    }
    body.near=near;
    if(touch){
      body.glow=follow(body.glow,near>=0?1:0,10);
      const haloMaterial=highlight.userData.material;
      haloMaterial.opacity=body.glow*.95;
      if(near>=0&&highlight.userData.bay!==near){
        if(highlight.parent)highlight.parent.remove(highlight);
        const bay=bays[near];
        if(bay?.group){
          bay.group.add(highlight);
          highlight.position.set(-2.33,1.71,0);
          highlight.userData.bay=near;
        }
      }
      highlight.visible=body.glow>.01&&highlight.userData.bay>=0;
      for(let i=0;i<bays.length;i++){
        const art=bays[i].art;
        if(!art?.material)continue;
        if(art.userData.baseEmissive===undefined)art.userData.baseEmissive=art.material.emissiveIntensity;
        const current=art.userData.highlight??0;
        const next=follow(current,i===near?1:0,9);
        if(next!==current||next>0.001){
          art.userData.highlight=next;
          art.material.emissiveIntensity=art.userData.baseEmissive+.42*next;
        }
      }
    }else if(body.glow!==0){
      body.glow=0;
      highlight.userData.material.opacity=0;
      highlight.visible=false;
    }

    let nearPoint=null;
    if(near>=0){
      const bay=bays[near];
      bay.group.updateWorldMatrix(true,false);
      bay.group.localToWorld(cornerA.set(-2.32,2.79,.78));
      bay.group.localToWorld(cornerB.set(-2.32,2.79,-.78));
      cornerA.project(camera);
      cornerB.project(camera);
      const chosen=cornerA.x>=cornerB.x?cornerA:cornerB;
      if(chosen.z<1){
        const rect=canvas.getBoundingClientRect();
        nearPoint={
          index:near,title:works[near].poemTitle,style:works[near].style,
          x:rect.left+(chosen.x*.5+.5)*rect.width,
          y:rect.top+(-chosen.y*.5+.5)*rect.height
        };
      }
    }
    const locked=document.pointerLockElement===canvas&&!body.freeMouse;
    const uiKey=`${near}|${touch?1:0}|${locked?1:0}|${body.freeMouse?1:0}|${body.garden?1:0}`;
    if(uiKey!==air.uiKey||near>=0){
      air.uiKey=uiKey;
      callbacks.prompt?.({near:nearPoint,touch,locked,ctrl:body.freeMouse,garden:body.garden});
    }

    const goalDelta=body.garden
      ? Math.abs(body.gardenGoal-body.gardenPos)+Math.abs(body.gardenLookGoal-body.gardenLook)
      : Math.hypot(body.goal.x-body.pos.x,body.goal.z-body.pos.z);
    const moving=input>.001||moved>1e-4||activityFlag||body.transitionFrom!==null||
      body.close!==(aim?1:0)||body.gait>.01||Math.abs(body.roll)>.001||
      (touch&&body.glow>.001&&body.glow<.999)||(body.garden&&foot>.001);
    const windy=!reduced.matches;
    if(windy){
      air.time+=Math.min(elapsed,.12);
      room.wind(air.time,pitch);
      if(air.time>=air.shadow){
        gl.shadowMap.needsUpdate=true;
        air.shadow=air.time+(compact?.22:.14);
      }
    }
    room.illuminate(body.garden?body.gardenPos:angle/step,bays);
    if(!windy||moving||moved>1e-5||air.time>=air.mirror){
      mirror.render(gl,scene,camera,size);
      air.mirror=air.time+(compact?.15:.09);
    }
    if(aim&&goalDelta<.025&&Math.abs(wrap(body.yawGoal-body.yaw))<.025&&body.close>.967&&!body.reading){
      body.reading=true;
      api.clear();
      callbacks.inspect(mod(focus,works.length));
    }
    if(body.reading)return;
    if(moving)state.invalidate();
    else if(windy)air.timer=setTimeout(api.wake,compact?36:25);
  });
  // 主视图在镜像完成后只绘制一次。展签和导航仍由网页独立显示。
  useFrame(()=>{
    if(!api.active||document.hidden||body.reading)return;
    if(air.film)air.film.render(scene,camera,body.close);
    else gl.render(scene,camera);
  },1);
  return <>
    <color attach="background" args={['#ed986b']}/>
    <fogExp2 attach="fog" args={['#a17d80',.0115]}/>
    <hemisphereLight args={['#bbcfe9','#b49785',1.48]}/>
    <primitive object={world}/>
  </>;
}

class Boundary extends React.Component {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  componentDidCatch(error){this.props.fail(error);}
  render(){return this.state.failed?null:this.props.children;}
}

export function mount(host,works,callbacks,initial,localImages) {
  // file: 页面从同目录脚本取图，避免本地跨源图片污染装裱画布。
  if(localImages)DefaultLoadingManager.setURLModifier(url=>localImages[url]||url);
  const ambience=createAmbience();
  const compact=window.innerWidth/window.innerHeight<1.05;
  const startLayout=layoutFor(works.length,compact);
  const startPose=corridorPose(startLayout,initial);
  const body={
    pos:{x:startPose.x,z:startPose.z},
    goal:{x:startPose.x,z:startPose.z},
    yaw:startPose.yaw,yawGoal:startPose.yaw,
    pitch:0,pitchGoal:0,
    roll:0,
    lookMode:'free',freeMouse:false,resumeLockAfterCtrl:false,lockAt:0,lockSkip:0,
    joystick:{x:0,y:0},near:-1,glow:0,
    focus:null,close:0,reading:false,current:initial,keys:new Set(),
    garden:false,gardenPos:initial,gardenGoal:initial,gardenLook:0,gardenLookGoal:0,
    transitionFrom:null,cameraState:null,returnPose:null,
    turn:1,gait:0,stepPhase:0,stepSide:1,stepDistance:0
  };
  const root=createRoot(host);
  let disposed=false;
  const fail=error=>{if(!disposed)callbacks.fail(error);};
  const currentLayout=()=>api.layout || layoutFor(works.length,window.innerWidth/window.innerHeight<1.05);
  const releasePointer=()=>{
    if(api.canvas && document.pointerLockElement===api.canvas)document.exitPointerLock?.();
  };
  const aimAt=(pose,instant=false)=>{
    body.goal.x=pose.x;
    body.goal.z=pose.z;
    body.yawGoal=nearestAngle(pose.yaw,body.yaw);
    body.pitchGoal=0;
    body.lookMode=instant?'free':'auto';
    if(instant){
      body.pos.x=pose.x;
      body.pos.z=pose.z;
      body.yaw=pose.yaw;
      body.yawGoal=pose.yaw;
      body.pitch=0;
    }
  };
  const restoreReturn=()=>{
    const saved=body.returnPose;
    if(!saved)return false;
    body.returnPose=null;
    body.transitionFrom=body.cameraState?{...body.cameraState}:null;
    body.turn=0;
    api.clear();
    body.focus=null;
    body.reading=false;
    body.close=0;
    body.gait=0;
    body.stepDistance=0;
    body.pos.x=body.goal.x=saved.posX;
    body.pos.z=body.goal.z=saved.posZ;
    body.yaw=saved.yaw;
    body.yawGoal=saved.yawGoal;
    body.pitch=saved.pitch;
    body.pitchGoal=saved.pitchGoal;
    body.roll=0;
    body.lookMode='free';
    body.garden=false;
    if(body.current!==saved.current){
      body.current=saved.current;
      callbacks.change(saved.current);
    }
    api.wake();
    return true;
  };
  const api={
    host,body,active:true,ambience,layout:startLayout,wake(){},clear(){},setJoystick(){},
    focusControls({lock=false}={}){
      const canvas=api.canvas;
      if(!canvas)return;
      canvas.focus({preventScroll:true});
      if(!lock || matchMedia('(pointer:coarse)').matches || body.garden || body.focus!==null
        || body.reading || document.querySelector('dialog[open]'))return;
      if(document.pointerLockElement===canvas)return;
      if(body.freeMouse){
        body.resumeLockAfterCtrl=true;
        return;
      }
      canvas.style.cursor='grab';
      try{
        const request=canvas.requestPointerLock?.();
        request?.catch?.(()=>{canvas.style.cursor='grab';});
      }catch{ canvas.style.cursor='grab'; }
    },
    viewGarden(next){
      if(body.focus!==null || body.reading)return;
      api.clear();
      releasePointer();
      body.freeMouse=false;
      body.resumeLockAfterCtrl=false;
      body.transitionFrom=body.cameraState?{...body.cameraState}:null;
      body.turn=0;
      if(next){
        const bay=mod(body.current,works.length);
        body.garden=true;
        body.gardenPos=body.gardenGoal=bay;
        // 竖屏首景向落日侧稍偏，保留塔尖、日轮与枫枝，移步后照常面向池心。
        const aspect=host.clientWidth/Math.max(1,host.clientHeight);
        body.gardenLook=body.gardenLookGoal=bay===0?clamp(.695-.82*aspect,0,.355):0;
        body.current=bay;
      }else{
        const bay=mod(Math.round(body.gardenPos),works.length);
        body.garden=false;
        const pose=corridorPose(currentLayout(),bay);
        body.pos.x=body.goal.x=pose.x;
        body.pos.z=body.goal.z=pose.z;
        body.yaw=body.yawGoal=pose.yaw;
        body.pitch=body.pitchGoal=0;
        body.lookMode='free';
        body.close=0;
        body.gait=0;
        body.stepDistance=0;
        body.near=-1;
        body.glow=0;
        body.current=bay;
      }
      callbacks.garden(next);
      ambience.setGarden(next);
      api.wake();
    },
    advance(direction){
      if(body.focus!==null || body.reading)return;
      if(body.garden){
        body.gardenGoal=Math.round(body.gardenGoal)+direction;
        body.gardenLookGoal=0;
        api.wake();
        return;
      }
      const L=currentLayout();
      const goalAngle=angleOf(body.goal.x,body.goal.z);
      const goalBay=mod(Math.round((goalAngle+L.start/L.radius)/L.step),works.length);
      const target=mod(goalBay+direction,works.length);
      aimAt(corridorPose(L,target));
      api.wake();
    },
    open(index){
      if(body.garden || body.reading)return;
      if(new URLSearchParams(location.search).has('architecture'))return;
      if(body.focus!==null)return;
      body.freeMouse=false;
      body.resumeLockAfterCtrl=false;
      body.transitionFrom=null;
      body.turn=1;
      if(!body.returnPose){
        body.returnPose={
          posX:body.pos.x,posZ:body.pos.z,goalX:body.goal.x,goalZ:body.goal.z,
          yaw:body.yaw,yawGoal:body.yawGoal,pitch:body.pitch,pitchGoal:body.pitchGoal,
          current:body.current
        };
      }
      api.clear();
      releasePointer();
      const target=mod(index===undefined?body.current:index,works.length);
      const pose=focusPose(currentLayout(),target);
      body.focus=target;
      body.goal.x=pose.x;
      body.goal.z=pose.z;
      body.yawGoal=nearestAngle(pose.yaw,body.yaw);
      body.pitchGoal=0;
      body.lookMode='auto';
      if(body.current!==target){
        body.current=target;
        callbacks.change(target);
      }
      api.wake();
    },
    snapshot(){
      const r=body.returnPose;
      return {
        posX:r?r.posX:body.pos.x,
        posZ:r?r.posZ:body.pos.z,
        yaw:r?r.yaw:body.yaw,
        yawGoal:r?r.yawGoal:body.yawGoal,
        pitch:r?r.pitch:body.pitch,
        pitchGoal:r?r.pitchGoal:body.pitchGoal,
        current:r?r.current:body.current,
        garden:r?false:body.garden,
        gardenPos:body.gardenPos,
        gardenGoal:body.gardenGoal,
        gardenLook:body.gardenLook,
        gardenLookGoal:body.gardenLookGoal
      };
    },
    restore(snapshot){
      if(!snapshot)return;
      api.active=true;
      body.returnPose=null;
      body.focus=null;
      body.reading=false;
      body.close=0;
      body.gait=0;
      body.stepPhase=0;
      body.stepDistance=0;
      body.roll=0;
      body.pos.x=body.goal.x=snapshot.posX;
      body.pos.z=body.goal.z=snapshot.posZ;
      body.yaw=snapshot.yaw;
      body.yawGoal=snapshot.yawGoal;
      body.pitch=snapshot.pitch;
      body.pitchGoal=snapshot.pitchGoal;
      body.garden=!!snapshot.garden;
      body.gardenPos=snapshot.gardenPos;
      body.gardenGoal=snapshot.gardenGoal;
      body.gardenLook=snapshot.gardenLook;
      body.gardenLookGoal=snapshot.gardenLookGoal;
      body.current=mod(snapshot.current,works.length);
      body.lookMode='free';
      body.transitionFrom=null;
      body.turn=1;
      api.clear();
      ambience.setGarden(body.garden);
      ambience.start();
      api.wake();
    },
    cancelFocus(){
      if(body.focus===null)return;
      if(restoreReturn())return;
      const bay=mod(body.focus,works.length);
      body.focus=null;
      body.transitionFrom=null;
      body.turn=1;
      aimAt(corridorPose(currentLayout(),bay));
      body.current=bay;
      api.wake();
    },
    select(index){
      body.returnPose=null;
      api.clear();
      releasePointer();
      const bay=mod(index,works.length);
      aimAt(corridorPose(currentLayout(),bay),true);
      body.focus=null;
      body.reading=false;
      body.close=0;
      body.gait=0;
      body.stepDistance=0;
      body.roll=0;
      body.transitionFrom=null;
      body.turn=1;
      body.current=bay;
      // 定点出生或重新选位时同步外部题签，避免画面已换而底部仍显示旧作品。
      callbacks.change(bay);
      api.wake();
    },
    pause(){
      body.returnPose=null;
      api.clear();
      api.active=false;
      releasePointer();
      body.garden=false;
      body.transitionFrom=null;
      body.turn=1;
      ambience.pause();
      callbacks.garden(false);
    },
    resume(index){
      api.active=true;
      if(!restoreReturn())api.select(index);
      ambience.start();
    },
    dispose(){
      disposed=true;
      api.pause();
      ambience.dispose();
      root.unmount();
    }
  };
  loadImages(works,(loaded,total)=>{
    if(!disposed)callbacks.progress?.(loaded,total);
  }).then(images=>{
    if(disposed)return;
    root.render(<Boundary fail={fail}>
      <Canvas shadows={{type:PCFShadowMap}} frameloop="demand" dpr={[1,1.5]} camera={{near:.055,far:95,fov:65}}
        gl={{antialias:true,alpha:false,powerPreference:'high-performance'}}
        onCreated={({gl})=>{
          gl.toneMapping=ACESFilmicToneMapping;
          gl.toneMappingExposure=1.04;
          gl.domElement.addEventListener('webglcontextlost',()=>fail(new Error('WebGL 上下文丢失')),{once:true});
        }}>
        <Room api={api} works={works} images={images} callbacks={callbacks} ambience={ambience}/>
      </Canvas>
    </Boundary>);
  }).catch(fail);
  if(new URLSearchParams(location.search).has('debug'))window.__inkWalk=api;
  return api;
}
