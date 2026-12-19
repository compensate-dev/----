import {createGardenMotion} from './courtyard.js';
import {createDustMotion} from './weathering.js';

const {sin,cos}=Math;
// 庭院、雨线和飞叶共用固定的世界风向。只让风力涨落，镜头转身时风不跟着转。
export const windX=cos(3.02),windZ=sin(3.02);
export function breeze(t){
  const front=.5+.5*sin(.73*t+1.28+.27*sin(.39*t));
  return .81+.13*sin(1.15*t)+.09*sin(2.14*t+.7)+.39*front**4;
}

function hangingLamp(lamp,phase){
  const fringes=lamp.children.filter(o=>o.name==='灯饰').map(o=>o.morphTargetInfluences);
  const exposure=lamp.position.x>0?1:.71;
  return (t,x,z)=>{
    // 灯身有惯性，风过后还会微微回摆；穗尾更轻，跟着较快的涡流偏折。
    const pressure=exposure*breeze(t-.36);
    const swing=t*2.72+phase+.48*sin(t*1.28);
    const tilt=pressure*(.079+.057*sin(swing))+.012*sin(t*3.94+phase);
    const cross=.022*sin(swing*.79+phase)*pressure;
    lamp.rotation.set(-tilt*z-cross*x,.057*pressure*sin(t*1.55+phase),tilt*x-cross*z,'YXZ');
    const tail=exposure*breeze(t-.12)*(.25+.13*sin(swing-.87)+.078*sin(t*5.4+phase));
    const curl=.055*sin(4.37*t+phase)*pressure;
    for(const weights of fringes){
      weights[0]=tail*x-curl*z;
      weights[1]=tail*z+curl*x;
      weights[2]=pressure*.075*sin(6.1*t+phase);
    }
  };
}

export function createWind(bays,garden,step,autumn,drift){
  const canopy=createGardenMotion(garden,windX,windZ);
  const rooms=bays.map(({group,number,art,dust,lamps})=>{
    const angle=number*step,c=cos(angle),s=sin(angle);
    const phase=number*2.39996;
    const fixtures=lamps.map((lamp,i)=>hangingLamp(lamp,phase+i*1.47));
    const motes=createDustMotion(dust);
    const rollers=group.children.filter(o=>o.name==='卷轴五金与木杆');
    const shade=group.getObjectByName('卷影');
    return (time,dx,dz,focus)=>{
      const x=c*dx+s*dz,z=c*dz-s*dx;
      // 阵风越过池面后才到檐下，传播速度与被卷起的叶片接近。
      const t=time-(group.position.x*dx+group.position.z*dz)*.19;
      const gust=breeze(t);
      motes(time,gust,x,z);
      fixtures[0](t-.45,x,z);
      fixtures[1](t,x,z);
      if(!art)return;
      const force=gust*(1-.93*focus)*(.74-.24*x);
      const lift=force*(.048+.032*sin(t*2.05+phase));
      const slide=force*(.044*z+.023*sin(t*2.62+phase));
      for(const part of rollers){
        part.morphTargetInfluences[0]=lift;
        part.morphTargetInfluences[1]=slide;
      }
      const wave=3.68*t+phase+.53*sin(1.41*t);
      const paper=art.morphTargetInfluences;
      paper[0]=lift;
      paper[1]=slide;
      paper[2]=.024*force*cos(wave);
      paper[3]=.024*force*sin(wave);
      shade.position.z=-.015+.5*slide;
    };
  });
  return (t,focus)=>{
    const gust=breeze(t);
    canopy(t,gust);
    drift(t,gust,windX,windZ);
    autumn(t,gust,windX,windZ);
    for(const update of rooms)update(t,windX,windZ,focus);
  };
}
