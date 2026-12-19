import {createGardenMotion} from './courtyard.js';
import {createDustMotion} from './weathering.js';

const {sin,cos}=Math;
// 缓慢的主风叠加短阵风。沿风向错开到达时刻，每处的响应共用同一时间轴。
function breeze(t){
  return .48+.18*sin(.81*t)+.11*sin(1.63*t+.7)+.32*(.5+.5*sin(.46*t+1.3))**4;
}

function hangingLamp(lamp,phase){
  const fringes=lamp.children.filter(o=>o.name==='灯饰').map(o=>o.morphTargetInfluences);
  const exposure=lamp.position.x>0?1:.71;
  return (t,x,z)=>{
    // 灯身有惯性，风过后还会微微回摆；穗尾更轻，跟着较快的涡流偏折。
    const pressure=exposure*breeze(t-.36);
    const swing=t*2.72+phase+.48*sin(t*1.28);
    const tilt=pressure*(.046+.069*sin(swing))+.012*sin(t*3.94+phase);
    const cross=.026*sin(swing*.79+phase)*pressure;
    lamp.rotation.set(-tilt*z-cross*x,.057*pressure*sin(t*1.55+phase),tilt*x-cross*z,'YXZ');
    const tail=exposure*breeze(t-.12)*(.18+.17*sin(swing-.87)+.083*sin(t*5.4+phase));
    const curl=.055*sin(4.37*t+phase)*pressure;
    for(const weights of fringes){
      weights[0]=tail*x-curl*z;
      weights[1]=tail*z+curl*x;
      weights[2]=pressure*.075*sin(6.1*t+phase);
    }
  };
}

export function createWind(bays,garden,step,autumn){
  const canopy=createGardenMotion(garden);
  const rooms=bays.map(({group,number,art,dust,lamps})=>{
    const angle=number*step,c=cos(angle),s=sin(angle);
    const phase=number*2.39996;
    const fixtures=lamps.map((lamp,i)=>hangingLamp(lamp,phase+i*1.47));
    const motes=createDustMotion(dust);
    const rollers=group.children.filter(o=>o.name==='卷轴五金与木杆');
    const shade=group.getObjectByName('卷影');
    return (time,dx,dz,focus)=>{
      const x=c*dx+s*dz,z=c*dz-s*dx;
      const t=time-(group.position.x*dx+group.position.z*dz)*.21;
      const gust=breeze(t);
      motes(time,gust,x,z);
      fixtures[0](t-.45,x,z);
      fixtures[1](t,x,z);
      if(!art)return;
      const force=gust*(1-.93*focus)*(.74-.24*x);
      const lift=force*(.048+.032*sin(t*2.05+phase));
      const slide=force*(.037*z+.027*sin(t*2.62+phase));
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
    const heading=2.69+.29*sin(t*.34)+.11*sin(t*.77);
    const dx=cos(heading),dz=sin(heading);
    const gust=breeze(t);
    canopy(t,gust,dx,dz);
    autumn(t,gust,dx,dz);
    for(const update of rooms)update(t,dx,dz,focus);
  };
}
