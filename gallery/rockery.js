import * as T from 'three';
import {MarchingCubes} from 'three/addons/objects/MarchingCubes.js';

const {sin,cos,abs,min,max}=Math;
const {smoothstep}=T.MathUtils;

// 石身由几段错开的峰脊连成。用斜贯石腹的孔道切出真空隙，背面也能透光。
function limestone(x,y,z,phase){
  const u=x+.066*sin(8*y+phase)+.037*cos(11*z-5*y);
  const v=y+.034*sin(9*x+4*z+phase);
  const w=z+.062*sin(8*x+4*y)+.03*sin(13*y+phase);
  const body=max(
    1-((u+.04)/.65)**2-((v+.61)/.26)**2-(w/.53)**2,
    1-((u-.17*v)/.42)**2-((v+.08)/.72)**2-(w/.43)**2,
    1-((u+.32)/.28)**2-((v-.21)/.45)**2-((w-.08)/.36)**2,
    1-((u-.21)/.29)**2-((v-.56)/.26)**2-((w+.12)/.34)**2,
    1-((u-.45)/.23)**2-((v-.29)/.21)**2-(w/.28)**2
  );
  const holes=min(
    ((u+.08-.12*w-.25*v)/.194)**2+((v+.075)/.202)**2-1,
    ((u+.28-.18*w)/.139)**2+((v-.33+.15*u)/.115)**2-1,
    ((u-.17-.13*w)/.128)**2+((v-.435)/.14)**2-1,
    ((w+.08-.3*u)/.158)**2+((v+.38-.19*u)/.122)**2-1
  );
  const fluting=abs(sin(22*u+4*v+sin(11*w))*cos(16*w+5*v));
  return min(body,holes)+.24*(fluting-.48)+.076*sin(29*v+11*w)*sin(24*u);
}

// 与中岛共用石材照片、粗糙度和凹凸贴图；全组只提交一个网格。
export function addRockery(garden,waterRadius,waterY=-.16){
  const material=garden.getObjectByName('苔石').material;
  const positions=[],normals=[],colors=[],uv=[];
  const stone=new T.Color(0x88867b),moss=new T.Color(0x666c3f),tint=new T.Color();
  const p=new T.Vector3(),n=new T.Vector3(),up=new T.Vector3(0,1,0);
  function place(geo,count,x,y,z,width,height,depth,angle,peak){
    const {position,normal}=geo.attributes;
    for(let i=0;i<count;i++){
      p.fromBufferAttribute(position,i);
      n.fromBufferAttribute(normal,i);
      const crease=sin(9*p.x+6*p.y+z)*cos(7*p.z-3*p.y);
      if(!peak){
        p.multiplyScalar(1+.12*crease);
        p.x+=.22*p.y;
      }
      p.set(p.x*width,p.y*height,p.z*depth).applyAxisAngle(up,angle);
      n.set(n.x/width,n.y/height,n.z/depth).normalize().applyAxisAngle(up,angle);
      p.x+=x;p.y+=y;p.z+=z;
      const wet=smoothstep(p.y+.035*crease,-.025,.22);
      const green=smoothstep(n.y+.37*crease,.36,.96);
      const shade=.83+.16*crease+.13*n.y;
      tint.copy(stone).lerp(moss,green).multiplyScalar(shade*(.38+.62*wet));
      positions.push(p.x,p.y,p.z);
      normals.push(n.x,n.y,n.z);
      colors.push(tint.r,tint.g,tint.b);
      uv.push(.92*p.z+.64*p.x,p.y-.32*p.x+.19*p.z);
    }
    geo.dispose();
  }
  function peak(res,phase,x,z,size,angle){
    // 仅在建景时采样等值面，截取有效三角形后释放体素网格。
    const field=new MarchingCubes(res,material,false,false,16000);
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
  peak(36,0,-.36,-3.24,1,1.34);
  peak(25,2.7,2.03,2.3,.58,-.68);
  // 埋脚石沿两脉向水下递减，留出树干前的一段开水。
  for(const [x,z,w,h,d] of [
    [.13,-1.82,.69,.4,.75],[-.32,-2.28,.78,.54,.73],[.42,-2.76,.48,.79,.51],
    [-.9,-2.91,.51,.46,.66],[-.29,-3.51,.89,.52,.94],[.29,-3.87,.42,.88,.48],
    [-.65,-4.15,.61,.57,.62],[-.94,-4.61,.47,.32,.49],[-1.48,-4.77,.24,.23,.3],
    [1.41,1.48,.63,.4,.52],[1.77,1.91,.58,.6,.49],[2.19,2.46,.59,.42,.58],
    [2.73,2.45,.36,.29,.44],[2.86,2.99,.29,.18,.24]
  ]){
    const base=new T.IcosahedronGeometry(1,2);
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
