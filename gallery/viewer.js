import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {interior} from './interior.js';
import {sunbeams} from './sunbeams.js';
import {bakeOcclusion} from './occlusion.js';

// 单文件观察版直接调用站内的建模函数。坐标为米，镜头位置相对首开间中心。
async function visit(){
  const data=JSON.parse(document.querySelector('#ink-data').textContent);
  const {images,works}=data;
  T.DefaultLoadingManager.setURLModifier(url=>images[url]||url);
  const loader=new T.TextureLoader();
  const maps=await Promise.all([...works.map(w=>w.src),'../assets/image/maple-pair.webp'].map(url=>loader.loadAsync(url)));
  const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
  document.body.prepend(renderer.domElement);
  renderer.domElement.setAttribute('aria-label','可拖动旋转、滚轮缩放的三维书法回廊');
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.04;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  renderer.shadowMap.autoUpdate=false;
  renderer.shadowMap.needsUpdate=true;
  const scene=new T.Scene();
  const camera=new T.PerspectiveCamera(55,1,.025,106);
  camera.layers.enable(1);
  camera.rotation.order='YXZ';
  const room=interior(works,maps,renderer,maps.at(-1));
  scene.add(room.world,new T.HemisphereLight(0xcadbff,0xe4a382,.86));
  scene.environment=room.environment;
  scene.environmentIntensity=.29;
  scene.fog=new T.FogExp2(0xd58f70,.019);
  const controls=new OrbitControls(camera,renderer.domElement);
  controls.enableDamping=true;
  controls.dampingFactor=.12;
  controls.minDistance=.19;
  controls.maxDistance=58;
  controls.maxPolarAngle=Math.PI*.83;
  const touch=matchMedia('(pointer:coarse)').matches;
  if(touch)document.querySelector('footer p').textContent='单指旋转 · 双指缩放或平移 · 双击构件定焦';
  const reduced=matchMedia('(prefers-reduced-motion:reduce)');
  const resize=()=>{
    camera.aspect=innerWidth/innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio,touch?1.2:1.5,1800/innerWidth));
    renderer.setSize(innerWidth,innerHeight);
    invalidate();
  };
  const R=room.radius;
  const views=[
    [[.1,1.6,1.78],[-.78,1.67,-2.9]],
    [[.76,2.27,-.73],[2.32,3.11,-1.932]],
    [[5.15,5.23,1.69],[2.815,3.979,0]],
    [[-5.72,1.095,1.93],[-2.5,1.04,.25]],
    [[R+15,20,28],[R,1.15,0]]
  ];
  const buttons=[...document.querySelectorAll('button')];
  function show(index){
    const [eye,look]=views[index];
    const target=new T.Vector3(...look);
    const point=new T.Vector3(...eye);
    if(index===4 && camera.aspect<1)point.lerp(target,1-Math.min(1.6,1/camera.aspect));
    controls.target.copy(target);
    camera.position.copy(point);
    controls.target.x-=R;camera.position.x-=R;
    controls.enableDamping=false;
    controls.update();
    controls.enableDamping=true;
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
    invalidate();
  }
  buttons.forEach((b,i)=>b.onclick=()=>show(i));
  const picker=new T.Raycaster();
  renderer.domElement.addEventListener('dblclick',e=>{
    picker.setFromCamera(new T.Vector2(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2),camera);
    const hit=picker.intersectObjects([...room.pickables,...room.artworks,...room.world.children.filter(o=>o.isLOD)],false)[0];
    if(!hit)return;
    controls.target.copy(hit.point);
    controls.update();invalidate();
  });
  let requested=false,time=0,last=0,nextMirror=0,nextShadow=0,wake=0;
  function invalidate(){
    if(requested||document.hidden)return;
    requested=true;requestAnimationFrame(render);
  }
  function render(now){
    requested=false;
    clearTimeout(wake);
    const moving=controls.update();
    if(camera.position.y<.08)camera.position.y=.08;
    time+=Math.min(.09,(now-last)*.001);last=now;
    if(!reduced.matches)room.wind(time,0);
    room.illuminate(Math.atan2(-camera.position.z,-camera.position.x)/room.step,room.bays);
    if(now>=nextShadow){renderer.shadowMap.needsUpdate=true;nextShadow=now+185;}
    if(moving||now>=nextMirror){
      room.mirror.render(renderer,scene,camera,{width:innerWidth,height:innerHeight});
      nextMirror=now+115;
    }
    renderer.render(scene,camera);
    document.querySelector('output').hidden=true;
    if(moving)invalidate();
    else if(!reduced.matches)wake=setTimeout(invalidate,34);
  }
  resize();show(0);
  controls.addEventListener('change',()=>{nextMirror=0;invalidate();});
  addEventListener('resize',resize);
  document.addEventListener('visibilitychange',invalidate);
  reduced.addEventListener('change',invalidate);
  // 墙地的半球遮蔽在空闲帧分批计算；日照深度图与水面倒影使用各自的相机。
  bakeOcclusion(room.panel,R,room.floorMat,room.wallMat,invalidate);
  for(const wall of room.walls)wall.aoMap=room.wallMat.aoMap;
  sunbeams(room,renderer,scene,invalidate);
}
visit().catch(error=>{
  console.error(error);
  document.querySelector('output').textContent='无法显示回廊，请使用支持 WebGL 2 的浏览器并开启硬件加速。';
});
