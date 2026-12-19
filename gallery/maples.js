import * as T from 'three';
import {foliageMap} from './courtyard.js';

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
  const count=matchMedia('(pointer:coarse)').matches?7:10;
  const batches=[leafBatch(0,material,count),leafBatch(1,material,count)];
  world.add(...batches);
  const pose=new T.Object3D();
  const rings=Array.from({length:4},()=>new T.Vector4(0,0,0,0));
  let ring=0,last=0;
  // 从水面上方的真实枝梢取起点。每次轮回选不同枝条，避免周期性穿过同一条轨迹。
  const tips=garden.getObjectByName('丹枫').geometry.attributes.position;
  const candidates=[],high=[];
  for(let i=0;i<tips.count;i+=4){
    const r=Math.hypot(tips.getX(i)*garden.scale.x,tips.getZ(i)*garden.scale.z);
    if(r>1.95 && r<radius-.28)candidates.push(i);
    if(r>1.35 && tips.getY(i)>2.45)high.push(i);
  }
  const states=Array.from({length:count*2},(_,i)=>({
    phase:i*2.39996,age:-1,cycle:0,start:new T.Vector3(),drift:new T.Vector2(),
    inHall:i%5<2,size:.155+.048*sin(3.7*i),
    fall:(i%5<2?6.3:4.65)+1.15*sin(i*1.72),float:(i%5<2?3.9:5.4)+1.6*cos(i*1.29)
  }));
  // 从下风侧树梢掠入一间廊子的中段。一次飞行锁定开间，转风只推偏叶片，不切换目标。
  function launch(leaf,i,dx,dz){
    const yaw=Math.atan2(-dz,-dx)+.87*sin(i*1.93+leaf.cycle*2.4);
    const a=Math.round(yaw/step)*step;
    leaf.nx=-cos(a);leaf.nz=-sin(a);
    leaf.range=radius+1.65+1.53*(.5+.5*sin(leaf.phase+leaf.cycle*1.71));
    leaf.offset=.63*cos(leaf.phase*1.33+leaf.cycle);
    let best=-Infinity;
    for(const k of high){
      const x=(tips.getX(k)+tips.getX(k+1))*.5*garden.scale.x;
      const z=(tips.getZ(k)+tips.getZ(k+1))*.5*garden.scale.z;
      const score=x*leaf.nx+z*leaf.nz+.36*sin(k*2.37+leaf.phase+leaf.cycle);
      if(score>best){best=score;leaf.start.set(x,tips.getY(k),z);}
    }
  }
  function update(t,gust,dx,dz){
    const dt=clamp(t-last,0,.15);
    last=t;
    for(const hit of rings){
      hit.z+=dt;
      if(hit.z>=2.4)hit.w=0;
    }
    for(let i=0;i<states.length;i++){
      const leaf=states[i],{phase,fall,float,start,drift,inHall}=leaf;
      const duration=fall+float;
      const first=leaf.age<0;
      if(first || leaf.age>=duration){
        if(inHall)launch(leaf,i,dx,dz);
        else{
          const k=candidates[(i*197+leaf.cycle*431)%candidates.length]??0;
          start.fromBufferAttribute(tips,k).multiply(garden.scale);
        }
        leaf.age=first?duration*((i*.618034+.12)%1):0;
        leaf.cycle++;
        drift.set(dx,dz).multiplyScalar(.19*Math.min(fall,leaf.age));
      }
      const previous=leaf.age;
      leaf.age+=dt;
      const age=leaf.age,u=Math.min(1,age/fall),rest=Math.max(0,age-fall);
      const roll=age*(2.6+cos(phase)*.42)+phase;
      if(inHall){
        const {nx,nz,range,offset}=leaf;
        const travel=u*(1.32-.32*u);
        const cross=offset*travel+sin(PI*u)*(.28*sin(roll)+.52*gust*(nx*dz-nz*dx));
        const slide=.16*(1-Math.exp(-3.8*rest));
        const x=start.x*(1-travel)+nx*(range*travel+slide)-nz*cross;
        const z=start.z*(1-travel)+nz*(range*travel+slide)+nx*cross;
        // 栏杆高约一米，过栏前托住叶片，进入檐下后再旋落。
        const distance=x*nx+z*nz;
        const clearance=1.43*(1-smoothstep(distance,radius+.46,range));
        const height=start.y*(1-u)+.16*sin(PI*u)*sin(roll);
        pose.position.set(x,.012+Math.max(height,clearance),z);
      }else{
        const speed=dt*(.09+.27*gust)*(rest>0?.16:1);
        drift.x+=dx*speed;drift.y+=dz*speed;
        const arc=.22*sin(PI*u)*sin(roll);
        let x=start.x+drift.x-dz*arc,z=start.z+drift.y+dx*arc;
        const r=Math.max(.001,Math.hypot(x,z));
        const limit=clamp(r,Math.min(2.08,radius*.65),radius-.2)/r;
        x*=limit;z*=limit;
        if(previous<fall && age>=fall){
          rings[ring].set(x,z,rest,.64+.3*gust);
          ring=(ring+1)%rings.length;
        }
        const height=(start.y-waterY)*(1-u)+.085*sin(PI*u)*cos(roll*1.72);
        pose.position.set(x,waterY+.012+height+.003*sin(2*t+phase),z);
      }
      const air=1-smoothstep(u,.82,1);
      pose.rotation.set(-PI*.5+air*(.83+.74*sin(roll))+(inHall?0:.025*sin(t+phase)),
        phase+Math.min(age,fall)*1.39+(inHall?.27*(1-Math.exp(-4*rest)):rest*.14),air*.63*cos(roll*1.46),'YXZ');
      pose.scale.setScalar(leaf.size*smoothstep(age,0,.26)*(1-smoothstep(rest,float-1.45,float)));
      pose.updateMatrix();
      batches[i%2].setMatrixAt(i>>1,pose.matrix);
    }
    for(const batch of batches)batch.instanceMatrix.needsUpdate=true;
    mirror.updateWater(t,gust,dx,dz,rings);
  }
  update(0,.42,-.9,.43);
  return update;
}
