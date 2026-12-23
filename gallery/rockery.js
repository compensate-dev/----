import * as T from 'three';
import {MarchingCubes} from 'three/addons/objects/MarchingCubes.js';

const {sin,cos,abs,min,max}=Math;
const {smoothstep}=T.MathUtils;

// 石身由几段错落的峰脊连成：宽脚收腰、偏斜高冠，再以主孔与细孔切出漏透。
// 两级域扭曲打散规则椭球面，高频溶蚀褶皱与细颗粒叠出太湖石的瘦皱。
function limestone(x,y,z,phase){
  // 两层风蚀扭曲：低频控制石骨，高频只留在迎光面的皱褶，避免远景变成颗粒噪声。
  const u=x+.072*sin(7.6*y+phase)+.036*cos(10.8*z-5*y)+.014*sin(17*y+6*z+phase)
    +.008*sin(31*z+11*x);
  const v=y+.036*sin(8.6*x+4.2*z+phase)+.014*cos(13*z-5*x)+.009*sin(24*u+phase);
  const w=z+.068*sin(7.8*x+4.4*y)+.032*sin(12.6*y+phase)+.014*cos(16*x-5*y)
    +.007*cos(29*x+8*z);
  const body=max(
    1-((u+.04)/.65)**2-((v+.61)/.25)**2-(w/.53)**2,
    1-((u-.16*v)/.40)**2-((v+.04)/.73)**2-((w-.03*v)/.42)**2,
    1-((u+.32-.04*v)/.27)**2-((v-.19)/.46)**2-((w-.08)/.35)**2,
    1-((u-.21+.05*v)/.29)**2-((v-.59)/.29)**2-((w+.12)/.33)**2,
    1-((u-.44)/.22)**2-((v-.28)/.22)**2-(w/.27)**2,
    1-((u-.04)/.16)**2-((v-.54)/.31)**2-((w-.06)/.17)**2
  );
  const holes=min(
    ((u+.08-.12*w-.25*v)/.194)**2+((v+.075)/.202)**2-1,
    ((u+.28-.18*w)/.139)**2+((v-.33+.15*u)/.115)**2-1,
    ((u-.17-.13*w)/.128)**2+((v-.435)/.14)**2-1,
    ((w+.08-.3*u)/.158)**2+((v+.38-.19*u)/.122)**2-1,
    ((u-.27+.10*w)/.105)**2+((v+.68-.06*u)/.115)**2-1,
    ((u-.18+.05*v)/.085)**2+((w+.12)/.095)**2-1,
    // 两道偏斜的漏窗，让主峰在侧光下有真正的透空，而不是贴图画出的黑洞。
    ((u-.02+.16*w-.07*v)/.108)**2+((v-.16+.09*w)/.18)**2-1,
    ((u+.34-.11*v)/.09)**2+((w-.17+.08*v)/.13)**2-1
  );
  const folds=abs(sin(21*u+4.5*v+1.2*sin(10*w+phase))*cos(15*w+4.6*v+.8*cos(9*u)));
  const grain=abs(sin(33*v+11*w+1.4*sin(14*u))*cos(27*u-8*v+1.2*sin(12*w+phase)));
  const weather=sin(7*u+3*w+phase)*sin(10*v-2*u)+.4*sin(26*w+5*v);
  return min(body,holes)+.21*(folds-.48)+.07*(grain-.48)
    +.068*sin(28*v+10*w+phase)*sin(23*u-3*w)+.018*weather;
}

// 与中岛共用石材照片、粗糙度和凹凸贴图；全组只提交一个网格。
export function addRockery(garden,waterRadius,waterY=-.16){
  const material=garden.getObjectByName('苔石').material;
  const positions=[],normals=[],colors=[],uv=[];
  const stone=new T.Color(0x8b887d),moss=new T.Color(0x636b3d),tint=new T.Color();
  const p=new T.Vector3(),n=new T.Vector3(),up=new T.Vector3(0,1,0);
  function place(geo,count,x,y,z,width,height,depth,angle,peak){
    const {position,normal}=geo.attributes;
    for(let i=0;i<count;i++){
      p.fromBufferAttribute(position,i);
      n.fromBufferAttribute(normal,i);
      const crease=sin(9*p.x+6*p.y+z)*cos(7*p.z-3*p.y);
      const mottle=sin(18*p.x+7*p.y+11*p.z+z)*cos(13*p.z-8*p.x+3*p.y);
      const ledge=abs(sin(8*p.x+4*p.y+z)*cos(7*p.z-5*p.y));
      if(!peak){
        p.multiplyScalar(1+.14*crease+.055*mottle+.045*(ledge-.5));
        p.x+=.22*p.y+.045*sin(6*p.y+z);
        p.y+=.035*sin(5*p.x+z);
      }
      p.set(p.x*width,p.y*height,p.z*depth).applyAxisAngle(up,angle);
      n.set(n.x/width,n.y/height,n.z/depth).normalize().applyAxisAngle(up,angle);
      p.x+=x;p.y+=y;p.z+=z;
      const wet=smoothstep(p.y+.035*crease,-.025,.22);
      const waterline=1-smoothstep(p.y+.02*mottle,-.34,.14);
      const green=smoothstep(n.y+.32*crease+.12*mottle,.38,.95);
      const shade=.84+.14*crease+.13*n.y+.08*mottle+.07*(ledge-.48);
      const wash=.92+.08*sin(23*p.y+7*mottle+z);
      // 水线下的石身偏青黑、粗糙反光；高处保留灰白石骨和被雨洗亮的脊线。
      tint.copy(stone).lerp(moss,green).multiplyScalar(shade*wash*(.48+.52*wet));
      tint.lerp(new T.Color(.24,.31,.25),waterline*.32);
      if(waterline>.18)tint.r*=.92,tint.g*=1.04,tint.b*=1.01;
      positions.push(p.x,p.y,p.z);
      normals.push(n.x,n.y,n.z);
      colors.push(tint.r,tint.g,tint.b);
      uv.push(.92*p.z+.64*p.x,p.y-.32*p.x+.19*p.z);
    }
    geo.dispose();
  }
  function peak(res,phase,x,z,size,angle){
    // 仅在建景时采样等值面，截取有效三角形后释放体素网格。
    const field=new MarchingCubes(res,material,false,false,32000);
    field.isolation=0;
    const step=2/res;
    let k=0;
    for(let z=0;z<res;z++)for(let y=0;y<res;y++)for(let x=0;x<res;x++){
      // 等值面提取器在外侧各留一格算梯度，末圈必须处于石身以外。
      const edge=min(x,y,z)<2 || max(x,y,z)>=res-2;
      field.field[k++]=edge?-1:limestone(x*step-1,y*step-1,z*step-1,phase);
    }
    field.update();
    place(field.geometry,field.count,x,1.12*size,z,1.32*size,1.64*size,.92*size,angle,true);
  }
  peak(56,0,-.36,-3.24,1,1.34);
  peak(40,2.7,2.03,2.3,.58,-.68);
  // 埋脚石沿两脉向水下递减，留出树干前的一段开水。
  for(const [x,z,w,h,d] of [
    [.13,-1.82,.69,.4,.75],[-.32,-2.28,.78,.54,.73],[.42,-2.76,.48,.79,.51],
    [-.9,-2.91,.51,.46,.66],[-.29,-3.51,.89,.52,.94],[.29,-3.87,.42,.88,.48],
    [-.65,-4.15,.61,.57,.62],[-.94,-4.61,.47,.32,.49],[-1.48,-4.77,.24,.23,.3],
    [1.41,1.48,.63,.4,.52],[1.77,1.91,.58,.6,.49],[2.19,2.46,.59,.42,.58],
    [2.73,2.45,.36,.29,.44],[2.86,2.99,.29,.18,.24]
  ]){
    const base=new T.IcosahedronGeometry(1,Math.max(w,h,d)>.34?3:2);
    place(base,base.attributes.position.count,x,-.09,z,w,h,d,x+z,false);
  }
  const geometry=new T.BufferGeometry();
  for(const [name,data] of Object.entries({position:positions,normal:normals,color:colors,uv})){
    geometry.setAttribute(name,new T.Float32BufferAttribute(data,name==='uv'?2:3));
  }
  const ridge=new T.Mesh(geometry,material);
  ridge.name='太湖石与驳岸';
  ridge.castShadow=ridge.receiveShadow=true;
  const scale=min(1,waterRadius/5.7);
  ridge.scale.set(scale/garden.scale.x,scale/garden.scale.y,scale/garden.scale.z);
  ridge.position.y=(waterY-garden.position.y)/garden.scale.y;
  garden.add(ridge);
  return ridge;
}
