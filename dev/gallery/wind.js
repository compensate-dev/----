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
  const exposure=lamp.position.x>0?1:.74;
  const frequency=3.58+.17*sin(phase*1.7);
  return (t,x,z)=>{
    // 吊环为支点。风压先推偏灯身，摆幅的峰值稍晚，风弱时仍有回摆。
    const pressure=exposure*breeze(t-.32);
    const swing=t*frequency+phase+.29*sin(t*1.18+phase);
    const amplitude=exposure*(.059+.104*breeze(t-.81));
    const tilt=.112*pressure+amplitude*sin(swing)+.021*exposure*sin(t*4.39+phase);
    const cross=.053*sin(swing*.83+phase)*pressure;
    lamp.rotation.set(-tilt*z-cross*x,.091*pressure*sin(t*1.78+phase),tilt*x-cross*z,'YXZ');
    // 穗尖的变形在灯身局部空间计算，扣除灯身已转过的角度，避免同向叠加。
    const tail=exposure*breeze(t-.16)*(.24+.19*sin(swing-1.19)+.079*sin(t*5.4+phase))-.54*tilt;
    const curl=.083*sin(4.37*t+phase)*pressure;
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
