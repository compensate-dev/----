import React, {Suspense,useLayoutEffect,useMemo} from 'react';
import {createRoot} from 'react-dom/client';
import {Canvas,useFrame,useThree} from '@react-three/fiber';
import {useTexture} from '@react-three/drei';
import {MathUtils,Raycaster,Vector2,PCFShadowMap,ACESFilmicToneMapping} from 'three';
import {interior} from './interior.js';
import {bakeOcclusion} from './occlusion.js';
import {sunbeams} from './sunbeams.js';

const {clamp,lerp}=MathUtils;
const reduced=matchMedia('(prefers-reduced-motion:reduce)');
const eye=1.58;
const mod=(n,count)=>(n%count+count)%count;

function Room({api,works,callbacks}) {
  const textures=useTexture(works.map(w=>w.src));
  const {camera,invalidate,gl,size,scene}=useThree();
  const room=useMemo(()=>interior(works,textures,gl),[textures,works,gl]);
  const {bays,world,radius,step,mirror}=room;
  const body=api.body;
  const air=useMemo(()=>({time:0,shadow:0,mirror:0,timer:0}),[]);
  const ray=useMemo(()=>new Raycaster(),[]);
  const pointer=useMemo(()=>new Vector2(),[]);
  const compact=size.width/size.height<1.05;
  const start=compact?3.85:3.77;
  const canvas=gl.domElement;
  useLayoutEffect(()=>{
    camera.layers.enable(1);
    gl.shadowMap.autoUpdate=false;
    gl.shadowMap.needsUpdate=true;
    scene.environment=room.environment;
    scene.environmentIntensity=.29;
    const cancel=bakeOcclusion(room.panel,radius,room.floorMat,room.wallMat,invalidate);
    for(const mat of room.walls)mat.aoMap=room.wallMat.aoMap;
    const release=sunbeams(room,gl,scene,invalidate);
    return ()=>{
      release();
      cancel();
      scene.environment=null;
      room.dispose();
    };
  },[room,scene,gl,camera,invalidate,radius]);
  useLayoutEffect(()=>{
    const keys=new Set();
    let gesture;
    const blocked=()=>!api.active || !!document.querySelector('dialog[open]');
    const wake=()=>{if(api.active && !document.hidden)invalidate()};
    const clear=()=>{
      clearTimeout(air.timer);
      gesture=null;
      keys.clear();
    };
    api.wake=wake;
    api.clear=clear;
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
      gesture={x:e.clientX,y:e.clientY,id:e.pointerId,origin:body.position,look:body.look};
      canvas.setPointerCapture(e.pointerId);
      canvas.focus({preventScroll:true});
    }
    function move(e){
      if(blocked() || body.focus!==null)return;
      if(!gesture){
        if(e.pointerType==='mouse')canvas.style.cursor=pick(e.clientX,e.clientY)?'zoom-in':'grab';
        return;
      }
      if(e.pointerId!==gesture.id)return;
      const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
      if(!gesture.axis){
        if(Math.hypot(dx,dy)<6)return;
        gesture.axis=Math.abs(dx)>Math.abs(dy)?'look':'walk';
      }
      canvas.style.cursor='grabbing';
      if(gesture.axis==='walk')body.goal=gesture.origin-dy/Math.max(170,size.height*.41);
      else body.lookGoal=clamp(gesture.look+dx/size.width*2.9,-1.46,1.46);
      wake();
    }
    function up(e){
      if(e.pointerId!==gesture?.id)return;
      const tap=!gesture.axis && e.type==='pointerup';
      gesture=null;
      canvas.style.cursor='grab';
      if(tap && !blocked()){
        const bay=pick(e.clientX,e.clientY);
        if(bay)api.open(bay.number);
        else{body.lookGoal=0;wake();}
      }
    }
    function wheel(e){
      if(blocked() || e.ctrlKey || e.metaKey)return;
      e.preventDefault();
      if(body.focus!==null)return;
      const delta=Math.abs(e.deltaY)>=Math.abs(e.deltaX)?e.deltaY:e.deltaX;
      const pixels=delta*(e.deltaMode===1?36:e.deltaMode===2?400:1);
      body.goal=body.position+clamp(body.goal-body.position+pixels/405,-2.2,2.2);
      body.lookGoal=0;
      wake();
    }
    function key(e){
      if(blocked() || e.altKey || e.metaKey || e.ctrlKey || e.target.closest('input,textarea,select'))return;
      if(e.code==='Escape'){
        body.focus=null;body.lookGoal=0;body.goal=body.position;wake();return;
      }
      if(body.focus!==null)return;
      if(e.code==='Enter' && (e.target===canvas || e.target===document.body || e.target===api.host.parentNode)){
        e.preventDefault();api.open();return;
      }
      if(!['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))return;
      e.preventDefault();
      if(e.repeat)return;
      if(e.code==='ArrowLeft'||e.code==='ArrowRight'){api.advance(e.code==='ArrowRight'?1:-1);return;}
      keys.add(e.code);
      if(['KeyW','KeyS','ArrowUp','ArrowDown'].includes(e.code)){
        body.goal+=['KeyW','ArrowUp'].includes(e.code) ? .13 : -.13;
        body.lookGoal=0;
      }else body.lookGoal=clamp(body.lookGoal+(e.code==='KeyA' ? .18 : -.18),-1.46,1.46);
      wake();
    }
    const release=e=>keys.delete(e.code);
    body.keys=keys;
    canvas.tabIndex=-1;
    canvas.setAttribute('aria-label','书法回廊，W 和 S 前后走，A 和 D 看两侧，回车赏析');
    const events=[[canvas,'pointerdown',down],[canvas,'pointermove',move],[canvas,'pointerup',up],
      [canvas,'pointercancel',up],[canvas,'lostpointercapture',up],[window,'keydown',key],
      [window,'keyup',release],[window,'blur',clear],[window,'focus',wake],
      [document,'visibilitychange',()=>document.hidden?clear():wake()],
      [reduced,'change',wake],[api.host.parentNode,'wheel',wheel]];
    for(const [el,name,fn] of events)el.addEventListener(name,fn,{passive:false});
    callbacks.ready();
    wake();
    return ()=>{clear();for(const [el,name,fn] of events)el.removeEventListener(name,fn)};
  },[room,api,size,camera,canvas,callbacks,invalidate,ray,pointer,air]);

  useFrame((state,elapsed)=>{
    clearTimeout(air.timer);
    if(!api.active || document.hidden || body.reading)return;
    const dt=Math.min(elapsed,.075),keys=body.keys;
    const held=(a,b)=>Number(keys.has(a)||keys.has(b));
    const velocity=held('KeyW','ArrowUp')-held('KeyS','ArrowDown');
    const yaw=Number(keys.has('KeyA'))-Number(keys.has('KeyD'));
    body.goal+=velocity*dt*.54;
    body.lookGoal=clamp(body.lookGoal+yaw*dt*1.26,-1.46,1.46);
    const ease=rate=>reduced.matches?1:1-Math.exp(-dt*rate);
    const follow=(from,to,rate)=>Math.abs(to-from)<.0004?to:lerp(from,to,ease(rate));
    const focus=body.focus;
    const aim=focus!==null;
    const last=body.position;
    body.position=follow(last,body.goal,aim?6.3:8);
    body.look=follow(body.look,body.lookGoal,8);
    body.close=follow(body.close,aim?1:0,6.7);
    const i=Math.round(body.position);
    const active=mod(i,works.length);
    if(active!==body.current){
      body.current=active;
      callbacks.change(active);
    }
    const pitch=body.close;
    const gait=reduced.matches?0:Math.min(1,Math.abs(body.position-last)/Math.max(.001,dt)*2);
    const phase=body.position*step*radius*Math.PI/.78;
    const foot=gait*(1-pitch);
    // 位置沿连续圆弧变化；朝向始终相对当前位置的切线，过零点不用重置相机。
    const arc=body.position*step-start*(1-pitch)/radius;
    const r=radius+lerp(.1,compact?-.42:.29,pitch)+.021*Math.sin(phase)*foot;
    camera.position.set(-r*Math.cos(arc),eye+.014*Math.sin(phase*2)*foot+.13*pitch,-r*Math.sin(arc));
    const forward=compact?.32:-Math.min(.48,step*.78);
    camera.rotation.set(lerp(.015,0,pitch),-arc+lerp(forward+body.look,Math.PI/2,pitch),0,'YXZ');
    const fov=lerp(compact?76:65,compact?73:64,pitch);
    if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix();}
    const moving=velocity || yaw || body.position!==body.goal || body.look!==body.lookGoal ||
      body.close!==(aim?1:0) || foot>0;
    const windy=!reduced.matches;
    if(windy){
      air.time+=Math.min(elapsed,.12);
      room.wind(air.time,pitch);
      // 枝叶的投影和远处倒影低频刷新；行走时镜面仍逐帧追随相机。
      if(air.time>=air.shadow){
        gl.shadowMap.needsUpdate=true;
        air.shadow=air.time+(compact?.22:.14);
      }
    }
    room.illuminate(arc/step,bays);
    if(!windy || moving || last!==body.position || air.time>=air.mirror){
      mirror.render(gl,scene,camera,size);
      air.mirror=air.time+(compact?.15:.09);
    }
    if(aim && Math.abs(body.position-focus)<.018 && body.close>.967 && !body.reading){
      body.reading=true;
      api.clear();
      callbacks.inspect(mod(focus,works.length));
    }
    if(body.reading)return;
    if(moving)state.invalidate();
    else if(windy)air.timer=setTimeout(api.wake,compact?36:25);
  });
  return <>
    <color attach="background" args={['#f8b570']}/>
    <fogExp2 attach="fog" args={['#e2a574',.026]}/>
    <hemisphereLight args={['#cadbff','#e4ad89',.86]}/>
    <primitive object={world}/>
  </>;
}

class Boundary extends React.Component {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  componentDidCatch(error){this.props.fail(error);}
  render(){return this.state.failed?null:this.props.children;}
}

export function mount(host,works,callbacks,initial) {
  const body={goal:initial,position:initial,focus:null,close:0,look:0,lookGoal:0,current:initial,keys:new Set()};
  const root=createRoot(host);
  const api={
    host,body,active:true,wake(){},clear(){},
    advance(direction){
      if(body.focus!==null)return;
      body.goal=Math.round(body.goal)+direction;
      body.lookGoal=0;
      api.wake();
    },
    open(index=Math.round(body.position)){
      if(new URLSearchParams(location.search).has('architecture'))return;
      if(body.focus!==null)return;
      const nearest=index+Math.round((body.position-index)/works.length)*works.length;
      api.clear();body.focus=body.goal=nearest;body.lookGoal=0;api.wake();
    },
    select(index) {
      api.clear();
      const nearest=index+Math.round((body.position-index)/works.length)*works.length;
      body.position=body.goal=nearest;
      body.focus=null;
      body.reading=false;
      body.look=body.lookGoal=0;
      body.current=index;
      api.wake();
    },
    pause(){api.clear();api.active=false;},
    resume(index){api.active=true;api.select(index);},
    dispose(){api.pause();root.unmount();}
  };
  root.render(<Boundary fail={callbacks.fail}>
    <Canvas shadows={{type:PCFShadowMap}} frameloop="demand" dpr={[1,1.5]} camera={{near:.055,far:95,fov:65}}
      gl={{antialias:true,alpha:false,powerPreference:'high-performance'}}
      onCreated={({gl})=>{
        gl.toneMapping=ACESFilmicToneMapping;
        gl.toneMappingExposure=1.04;
        gl.domElement.addEventListener('webglcontextlost',callbacks.fail,{once:true});
      }}>
      <Suspense fallback={null}><Room api={api} works={works} callbacks={callbacks}/></Suspense>
    </Canvas>
  </Boundary>);
  return api;
}
