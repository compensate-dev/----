import * as T from 'three';
import {foliageMap} from './courtyard.js';
import {breeze,windX,windZ} from './wind.js';

const {sin,cos,PI}=Math;
const {smoothstep,clamp}=T.MathUtils;

// 共用一张透明图集，叶面沿主脉微折。两种叶形各一次实例绘制。
function leafBatch(kind,material,count){
  const geometry=new T.PlaneGeometry(1,1,6,5);
  const {position:p,uv}=geometry.attributes;
  for(let i=0;i<p.count;i++){
    uv.setX(i,(kind+uv.getX(i))*.5);
    p.setZ(i,.15*Math.abs(p.getX(i))-.22*p.getY(i)**2);
  }
  geometry.computeVertexNormals();
  const leaves=new T.InstancedMesh(geometry,material,count);
  leaves.name=kind?'落枫 · 细叶':'落枫 · 宽叶';
  leaves.instanceMatrix.setUsage(T.DynamicDrawUsage);
  // 实例在庭院和回廊间移动，不能沿用首帧的局部包围球。
  leaves.frustumCulled=false;
  leaves.receiveShadow=true;
  return leaves;
}

export function fallingMaples(world,garden,photo,radius,waterY,mirror,step){
  const map=foliageMap(photo);
  const material=new T.MeshLambertMaterial({map,side:T.DoubleSide,alphaTest:.36,
    emissiveMap:map,emissive:0xb66537,emissiveIntensity:.55});
  const count=matchMedia('(pointer:coarse)').matches?16:24;
  const batches=[leafBatch(0,material,count),leafBatch(1,material,count)];
  world.add(...batches);
  const pose=new T.Object3D();
  const rings=Array.from({length:4},()=>new T.Vector4(0,0,0,0));
  let ring=0,last=0;
  // 只在建景时沿风向将枝梢投到环廊。在真实开间平面复算落点，剔除撞柱、擦灯的路径。
  const tips=garden.getObjectByName('丹枫').geometry.attributes.position;
  const pond=[],hall=[];
  const rail=radius+.15;
  const gap=rail*Math.tan(step/2)-.58;
  function tipAt(index,p){
    return p.set((tips.getX(index)+tips.getX(index+1))*.5,tips.getY(index),
      (tips.getZ(index)+tips.getZ(index+1))*.5).multiply(garden.scale);
  }
  const tip=new T.Vector3();
  for(let i=0;i<tips.count;i+=4){
    const {x,y,z}=tipAt(i,tip);
    const along=x*windX+z*windZ,side=z*windX-x*windZ;
    if(Math.hypot(x,z)>radius-.65)continue;
    // 上风面只选绕得过中岛和湖石的边梢。
    if(along>1.8 || Math.abs(side)>3.85)pond.push(i);
    if(along<.6 || y<2.4)continue;
    const edge=Math.sqrt(rail*rail-side*side)-along;
    const yaw=Math.atan2(-z-windZ*edge,-x-windX*edge);
    const a=Math.round(yaw/step)*step,nx=-cos(a),nz=-sin(a);
    const projection=nx*windX+nz*windZ;
    const run=(rail-x*nx-z*nz)/projection;
    const offset=(z+run*windZ)*nx-(x+run*windX)*nz;
    if(Math.abs(offset)<gap)hall.push({i,nx,nz,projection});
  }
  const states=Array.from({length:count*2},(_,i)=>({
    phase:i*2.39996,age:-1,cycle:0,start:new T.Vector3(),
    inHall:hall.length>0 && i%3!==2,size:.146+.046*sin(3.7*i)
  }));
  function launch(leaf,i){
    const {phase,start,inHall,cycle}=leaf;
    const seed=i*197+cycle*431,turn=phase+cycle*1.71;
    if(inHall){
      const route=hall[seed%hall.length];
      tipAt(route.i,start);
      // 风中的枝梢已偏离静止位置；每次离枝时重算到栏杆的实际航程。
      leaf.toRail=(rail-start.x*route.nx-start.z*route.nz)/route.projection;
      leaf.run=leaf.toRail+(2.64+.82*sin(turn))/route.projection;
      leaf.clearance=1.68+.29*cos(turn*1.37);
      leaf.fall=leaf.run/(4.45+.67*sin(turn*1.26));
      leaf.rest=1.86+.65*cos(turn*.83);
    }else{
      tipAt(pond[seed%pond.length]??0,start);
      const side=start.z*windX-start.x*windZ;
      const bank=Math.sqrt(Math.max(0,(radius-.42)**2-side*side))-start.x*windX-start.z*windZ;
      leaf.run=Math.min(bank-.19,4.53+1.16*cos(turn*.71));
      leaf.fall=3.1+.54*sin(turn);
      leaf.rest=4.48+.86*cos(turn);
    }
    leaf.age=leaf.age<0?(leaf.fall+leaf.rest)*((i*.618034+.12)%1):0;
    leaf.cycle++;
  }
  function update(t,gust,dx,dz){
    const dt=clamp(t-last,0,.15);
    last=t;
    for(const hit of rings){
      hit.z+=dt;
      if(hit.z>=2.4)hit.w=0;
    }
    for(let i=0;i<states.length;i++){
      const leaf=states[i];
      if(leaf.age<0 || leaf.age>=leaf.fall+leaf.rest)launch(leaf,i);
      const {phase,fall,run,start,inHall}=leaf;
      const previous=leaf.age;
      leaf.age+=dt*(previous<fall?.55+.56*gust:1);
      const age=leaf.age,u=Math.min(1,age/fall),rest=Math.max(0,age-fall);
      const roll=age*((inHall?5.25:3.8)+cos(phase)*.68)+phase;
      // 顺风位移严格递增；横向湍流只改变少许侧偏，不会掉头或换向。
      const travel=run*u*(1.12-.12*u);
      const cross=.14*sin(PI*u)*sin(roll);
      const slide=inHall?.37*(1-Math.exp(-5.7*rest)):.18*(1-Math.exp(-.62*rest));
      const x=start.x+dx*(travel+slide)-dz*cross;
      const z=start.z+dz*(travel+slide)+dx*cross;
      if(inHall){
        // 入檐前压低到梁下，穿过扶手上方，失去升力后压向石板，擦地跳动一次。
        const {toRail,clearance}=leaf;
        const dive=(start.y-clearance)*(1-smoothstep(travel,0,toRail-.65));
        const drop=clearance*(1-smoothstep(travel,toRail+.29,run));
        const skip=.065*sin(PI*Math.min(1,rest/.22));
        const flutter=.14*sin(PI*u)*sin(roll*.82)*(1-smoothstep(u,.85,1));
        pose.position.set(x,.013+dive+drop+skip+flutter,z);
      }else{
        if(previous<fall && age>=fall){
          rings[ring].set(x,z,rest,.56+.25*gust);
          ring=(ring+1)%rings.length;
        }
        const height=(start.y-waterY)*(1-u)+.085*sin(PI*u)*cos(roll*1.72);
        pose.position.set(x,waterY+.016+height+.002*sin(2*t+phase),z);
      }
      const air=1-smoothstep(u,inHall?.9:.82,1);
      pose.rotation.set(-PI*.5+air*(.89+.85*sin(roll))+(inHall?0:.025*sin(t+phase)),
        phase+Math.min(age,fall)*2.07+(inHall?slide*2.7:rest*.14),air*.78*cos(roll*1.46),'YXZ');
      pose.scale.setScalar(leaf.size*smoothstep(age,0,.16)*(1-smoothstep(rest,leaf.rest-.82,leaf.rest)));
      pose.updateMatrix();
      batches[i%2].setMatrixAt(i>>1,pose.matrix);
    }
    for(const batch of batches)batch.instanceMatrix.needsUpdate=true;
    mirror.updateWater(t,gust,dx,dz,rings);
  }
  update(0,breeze(0),windX,windZ);
  return update;
}
