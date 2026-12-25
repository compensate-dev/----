import * as T from 'three';
import {samplePond} from './pond-motion.js';

const {sin,cos,PI}=Math,turn=2*PI;
const vec=(x,y,z)=>new T.Vector3(x,y,z);

// 与菖蒲共用网格、阴影和风场。按米建模，入批时抵消中岛的水平缩放。
export function appendLotus(plants,radius,spread,waterY){
  let seed=7787;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const range=(lo,hi)=>lo+(hi-lo)*random();
  const {positions,indices,colors,uv}=plants;
  // 合批前的菖蒲、茎和莲蓬都取图角的白色，只有叶片展开到脉络图。
  uv.length=positions.length/3*2;
  uv.fill(0);
  function point(p,tint,value=1,s=0,t=0){
    positions.push(p.x/spread,p.y,p.z/spread);
    colors.push(tint.r*value,tint.g*value,tint.b*value);
    uv.push(s,t);
    return positions.length/3-1;
  }
  function link(a,b){
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length;
      indices.push(a[i],a[j],b[i],b[i],a[j],b[j]);
    }
  }

  // 横截面跟随弯曲的茎轴旋转，折颈处不把圆管压成一张纸。
  function stalk(base,tip,lean,neck,broken){
    const side=vec(-lean.z,0,lean.x);
    const knee=base.clone().lerp(tip,range(.43,.7)).addScaledVector(lean,range(-.12,.14));
    const bow=range(-.07,.07);
    knee.addScaledVector(side,bow);
    const path=new T.CatmullRomCurve3([base,knee,tip.clone().addScaledVector(neck,-.078),tip]);
    const straw=new T.Color(0xa67b43).multiplyScalar(range(.64,1.1));
    const sides=7,steps=broken?7:11;
    let prev;
    for(let n=0;n<=steps;n++){
      const t=n/steps,p=path.getPoint(t),axis=path.getTangent(t);
      const across=vec().crossVectors(axis,side).normalize();
      const cross=vec().crossVectors(across,axis).normalize();
      const ring=[],r=.0105-.004*t+.0022*(broken?0:t**10);
      const wet=.31+.69*T.MathUtils.smoothstep(p.y-waterY,-.02,.17);
      const inner=[];
      for(let j=0;j<sides;j++){
        const a=turn*j/sides+.26*t;
        const radial=cross.clone().multiplyScalar(cos(a)).addScaledVector(across,sin(a));
        const q=p.clone().addScaledVector(radial,r);
        if(broken && n===steps){
          q.addScaledVector(axis,j===2?.033:range(-.012,.008));
          inner.push(point(q.clone().addScaledVector(radial,-r*.32),straw,1.48));
        }
        ring.push(point(q,straw,wet*(.88+.15*sin(a+1.7)+.08*cos(3*a))));
      }
      if(prev)link(prev,ring);
      if(inner.length){
        link(ring,inner);
        const pit=point(p.clone().addScaledVector(axis,-.032),straw,.14);
        for(let j=0;j<sides;j++)indices.push(pit,inner[j],inner[(j+1)%sides]);
      }
      prev=ring;
    }
  }

  // 莲房的盘面直接挖孔，再从孔沿向内收出暗穴，部分保留尚未脱落的莲子。
  function pod(tip,lean,axis){
    const r=range(.068,.096),u=vec(-lean.z,0,lean.x),v=vec().crossVectors(axis,u);
    const local=(x,y,z)=>tip.clone().addScaledVector(u,x*r).addScaledVector(v,y*r).addScaledVector(axis,z*r);
    const husk=new T.Color(0x966035),rim=new T.Color(0xbd904c),pit=new T.Color(0x36221a);
    const outline=[],holes=[],vertices=[];
    let prev;
    const phase=range(0,turn);
    for(const [depth,width,light] of [[0,.08,.45],[.29,.27,.61],[.63,.72,.84],[.94,.99,1.08],[1.09,1,1.24],[1.12,.91,1.45]]){
      const ring=[];
      for(let j=0;j<24;j++){
        const a=j*turn/24,w=width*(1+.06*sin(5*a+phase)+.023*cos(9*a));
        const x=w*cos(a),y=w*sin(a)*.93;
        ring.push(point(local(x,y,depth+.052*width*sin(4*a+phase)),husk,light*(j%2?.83:1.12)));
        if(depth===1.12)outline.push(new T.Vector2(x,y));
      }
      if(prev)link(prev,ring);
      prev=ring;
    }
    vertices.push(...prev);
    // 外圈与内圈错位，孔缘高过凹下的盘心。未脱落的莲子从深色孔壁中微微露出。
    for(let i=0;i<12;i++){
      const a=phase+(i<3?i*turn/3:(i-3)*turn/9+.31),d=i<3?.203:range(.574,.627);
      const x=d*cos(a),y=d*sin(a)*.94,hole=[],edge=[],inside=[];
      const width=range(.111,.145),full=random()<.28;
      const lip=.98+.2*d+range(-.035,.033);
      for(let j=0;j<7;j++){
        const b=-j*turn/7,dx=width*cos(b),dy=width*sin(b)*.92;
        hole.push(new T.Vector2(x+dx,y+dy));
        edge.push(point(local(x+dx,y+dy,lip),rim,.98+.18*cos(b)));
        inside.push(point(local(x+.81*dx,y+.81*dy,lip-(full?.04:.14)),pit));
      }
      holes.push(hole);
      vertices.push(...edge);
      link(inside,edge);
      const center=point(local(x,y,lip+(full?.07:-.22)),full?husk:pit,full?1.29:.29);
      for(let j=0;j<7;j++)indices.push(center,inside[(j+1)%7],inside[j]);
    }
    for(const [a,b,c] of T.ShapeUtils.triangulateShape(outline,holes))indices.push(vertices[a],vertices[b],vertices[c]);
  }

  // 按叶脉逐段改变切线，弯下去的叶缘不再向外拉长。叶脐始终连在茎顶。
  function blade(tip,angle,floating,size){
    const age=floating?range(.12,.78):range(.38,1);
    const tint=new T.Color(floating?0x818852:0xb49052).lerp(new T.Color(0xa06538),age);
    const edge=new T.Color(0x593523),gold=new T.Color(0xe3b76d);
    const mid=point(tip,tint,.48,.5,.5),phase=range(0,turn);
    const count=floating?48:60,tilt=floating?0:range(.2,1.08);
    const rings=floating?[.09,.29,.54,.75,.9,1]:[.07,.23,.42,.59,.74,.86,.95,1];
    const cuts=new Map();
    for(let i=0;i<2+Math.floor(4*age);i++){
      const j=Math.floor(range(0,count));
      const depth=Math.floor(range(2,rings.length-1));
      cuts.set(j,depth);
      if(random()<.42)cuts.set((j+1)%count,depth+1);
    }
    const holes=new Set();
    for(let i=0;i<age*4;i++)holes.add(Math.floor(range(0,count))*10+Math.floor(range(2,rings.length-1)));
    const rows=[];
    for(let j=0;j<count;j++){
      const a=turn*j/count,dir=angle+a;
      const wave=sin(3*a+phase)+.55*sin(5*a-phase)+.29*cos(9*a);
      const rib=cos(12*a),dry=.5+.5*sin(2*a+phase+.64*cos(3*a));
      const rag=.047*sin(17*a+phase)+.036*cos(23*a-phase);
      const split=cuts.get(j)??rings.length;
      const torn=split<rings.length||cuts.has((j+count-1)%count);
      const reach=1+.075*wave+rag-(torn?range(.03,.19):0);
      const row=[];
      let r=0,h=0,prevF=0;
      for(const f of rings){
        const t=(f+prevF)*.5;
        const crease=.115*wave+.078*rib;
        const droop=age*(.62+dry*.92)*T.MathUtils.smoothstep(t,.07,.94);
        const roll=(.43+dry*.87)*T.MathUtils.smoothstep(t,.7,1);
        const pitch=floating
          ?.03+.04*wave+.36*crease+(.55*dry-.15)*roll
          :.27+tilt*cos(a)+crease-.78*age*t-droop-roll;
        const length=size*(f-prevF)*reach;
        prevF=f;
        r+=length*cos(pitch);
        h+=length*sin(pitch);
        const twist=.095*sin(a+phase)*f*f+.26*rag*f**4;
        const y=h+size*((floating?.008:.021)*rib*f+rag*f**6*(floating?.38:1));
        const q=vec(tip.x+cos(dir+twist)*r,Math.max(waterY+.003,tip.y+y),tip.z+sin(dir+twist)*r);
        const fade=age*(.27*dry+.67*f**4)+(torn?.23*f:0);
        const color=tint.clone().lerp(edge,Math.min(1,fade)).lerp(gold,.095*(1+rib)+.09*(1-dry));
        const shade=(.91+.12*wave+.14*dry)*range(.94,1.08);
        row.push(point(q,color,shade,.5+.47*f*cos(a),.5+.47*f*sin(a)));
      }
      rows.push(row);
    }
    // 裂口仅沿外缘裂开，保留完整的内圈和少量不规则虫孔。
    for(let j=0;j<count;j++){
      const row=rows[j],next=rows[(j+1)%count];
      indices.push(mid,next[0],row[0]);
      for(let i=1;i<(cuts.get(j)??rings.length);i++){
        if(!holes.has(j*10+i))indices.push(row[i-1],next[i-1],next[i]);
        if(!holes.has(j*10+i-1))indices.push(row[i-1],next[i],row[i]);
      }
    }
  }

  // 各汀疏密错开。近岸只放少量折梗和莲蓬，正对枫树的中轴留作倒影。
  const occupied=[],stems=[];
  for(const [angle,dist,count] of [[2.55,.65,14],[3.38,.6,10],[-1.64,.72,11],[.72,.48,9],[1.44,.76,7],[2.99,.83,5]]){
    for(let i=0;i<count;i++){
      const kind=i%7,floating=kind===0||kind===3||kind===5;
      const isPod=kind===1,broken=kind===4;
      const size=range(.23,.41),space=isPod||broken?.08:size;
      let x,z,fit=false;
      for(let attempt=0;attempt<16 && !fit;attempt++){
        const a=angle+range(-.21,.21),r=radius*(dist+range(-.105,.105));
        x=cos(a)*r;z=sin(a)*r;
        fit=occupied.every(p=>Math.hypot(p.x-x,p.z-z)>.92*(p.space+space));
      }
      if(!fit)continue;
      occupied.push({x,z,space});
      const heading=range(0,turn),lean=vec(cos(heading),0,sin(heading));
      const height=floating?.011:broken?range(.16,.5):range(.48,.95);
      const tip=vec(x,waterY+height,z);
      const start=positions.length/3;
      let head=start;
      if(!floating){
        const base=vec(x,waterY-.082,z).addScaledVector(lean,-range(.07,.28));
        const tilt=isPod?range(.57,1.88):range(.12,.55);
        const axis=lean.clone().multiplyScalar(sin(tilt)).setY(cos(tilt));
        stalk(base,tip,lean,axis,broken);
        head=positions.length/3;
        if(isPod)pod(tip,lean,axis);
      }
      if(!isPod && !broken)blade(tip,heading,floating,size);
      stems.push({start,head,end:positions.length/3,tip,heading,floating});
    }
  }
  return {stems,waterY};
}

// 每株以叶脐或莲房底为支点。先按静止模型算好梗的弯曲权重与叶缘的错相颤动。
export function createLotusMotion({stems,waterY},geometry,rest,spread,dx,dz){
  const {position,normal,uv}=geometry.attributes;
  const normals=normal.array.slice();
  normal.setUsage(T.DynamicDrawUsage);
  const bend=new Float32Array(position.count),curl=new Float32Array(position.count);
  for(const {start,head,end,tip} of stems){
    for(let i=start;i<head;i++)bend[i]=T.MathUtils.smoothstep(rest[i*3+1],waterY-.008,tip.y-.016);
    for(let i=head;i<end;i++){
      if(!uv.getX(i) && !uv.getY(i))continue;
      const u=(uv.getX(i)-.5)/.47,v=(uv.getY(i)-.5)/.47;
      const r2=u*u+v*v,phase=3*Math.atan2(v,u)+r2*2;
      bend[i]=r2*r2*cos(phase);
      curl[i]=r2*r2*sin(phase);
    }
  }
  const water={},rotation=new T.Euler(),matrix=new T.Matrix4();
  return (t,gust)=>{
    const out=position.array,n=normal.array;
    for(const {start,head,end,tip,heading,floating} of stems){
      const p=tip.x*dx+tip.z*dz,q=tip.z*dx-tip.x*dz;
      samplePond(p,q,t,gust,water);
      const local=t-.19*p,force=water.pressure,h=tip.y-waterY;
      const sway=sin(2.31*local+.43*heading+.36*sin(1.34*t+q));
      const cross=sin(1.64*local+heading);
      let push,side,lift,pitch,roll,twist;
      if(floating){
        push=.061*force+.068*sin(1.22*local-.67*p+.58*q)+.46*water.pitch;
        side=.057*sin(.97*local+.77*q+heading);
        lift=.72*water.height;
        pitch=-.78*water.pitch;
        roll=-.78*water.roll;
        twist=.238*sin(1.13*local+.52*q+heading)+.084*sway;
      }else{
        // 折梗从水线逐渐弯下，顶端带着整个叶面俯仰，风歇时仍有一小段回摆。
        push=h*(force*(.159+.09*sway)+.069*sin(3.83*local+heading));
        side=h*(.092+.033*force)*cross;
        lift=-.52*(push*push+side*side)/h;
        pitch=1.39*push/h+.067*force*sin(4.31*local+heading);
        roll=1.24*side/h;
        twist=.142*force*sin(2.78*local+heading);
      }
      const x=(dx*push-dz*side)/spread,z=(dz*push+dx*side)/spread;
      for(let i=start;i<head;i++){
        const j=i*3,w=bend[i];
        out[j]=rest[j]+w*x;
        out[j+1]=rest[j+1]+w*lift;
        out[j+2]=rest[j+2]+w*z;
      }
      if(head===end)continue;
      rotation.set(dz*pitch+dx*roll,twist,-dx*pitch+dz*roll);
      const m=matrix.makeRotationFromEuler(rotation).elements;
      const beat=7.42*local+heading,amp=force*(floating?.006:.027);
      const a=amp*sin(beat),b=amp*cos(beat);
      for(let i=head;i<end;i++){
        const j=i*3;
        const u=rest[j]*spread-tip.x,v=rest[j+1]-tip.y,w=rest[j+2]*spread-tip.z;
        out[j]=x+(tip.x+m[0]*u+m[4]*v+m[8]*w)/spread;
        out[j+1]=Math.max(waterY+.002,tip.y+lift+m[1]*u+m[5]*v+m[9]*w+a*bend[i]+b*curl[i]);
        out[j+2]=z+(tip.z+m[2]*u+m[6]*v+m[10]*w)/spread;
        // 水平缩放只作用于模型，叶片的受光法线在世界坐标下转动。
        const nx=normals[j],ny=normals[j+1]*spread,nz=normals[j+2];
        n[j]=m[0]*nx+m[4]*ny+m[8]*nz;
        n[j+1]=(m[1]*nx+m[5]*ny+m[9]*nz)/spread;
        n[j+2]=m[2]*nx+m[6]*ny+m[10]*nz;
      }
    }
    normal.needsUpdate=true;
  };
}
