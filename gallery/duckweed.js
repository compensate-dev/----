import * as T from 'three';
import {pondMotionGLSL} from './pond-motion.js';

const {sin,cos,PI}=Math,tau=2*PI;

// 四种萍丛各自留出透明边界。将母叶、侧芽和接水的暗边画在一起，远看交给 mipmap 混合。
function frondMap(rand){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=768;
  const ctx=canvas.getContext('2d');
  function blade(x,y,angle,r,young){
    ctx.save();
    ctx.translate(x,y);ctx.rotate(angle);ctx.scale(r,r*(.64+.24*rand()));
    const tip=young?'#c2c96b':'#a2b659';
    const grad=ctx.createLinearGradient(-1,0,1,0);
    grad.addColorStop(0,'#3e542b');
    grad.addColorStop(.58,young?'#98ad45':'#728c39');
    grad.addColorStop(1,tip);
    ctx.beginPath();
    ctx.moveTo(-1,0);
    ctx.bezierCurveTo(-.64,-1.14,.92,-1.52,1,0);
    ctx.bezierCurveTo(.96,1.39,-.58,1.28,-1,0);
    ctx.fillStyle=grad;ctx.fill();
    ctx.strokeStyle='#263d24';ctx.lineWidth=.11;ctx.stroke();
    ctx.beginPath();ctx.moveTo(-.78,0);ctx.quadraticCurveTo(.1,.09,.84,0);
    ctx.strokeStyle='#e2d48088';ctx.lineWidth=.095;ctx.stroke();
    ctx.restore();
  }
  for(let cell=0;cell<4;cell++){
    ctx.save();
    ctx.translate(192+384*(cell%2),192+384*Math.floor(cell/2));
    const phase=rand()*tau,count=[102,72,36,13][cell];
    for(let i=0;i<count;i++){
      const a=rand()*tau,d=Math.sqrt(rand())*(124+18*sin(3*a+phase)+11*cos(5*a-phase));
      const x=cos(a)*d,y=sin(a)*d,angle=rand()*tau,r=6.5+rand()*8;
      blade(x,y,angle,r,false);
      for(const side of [-1,1]){
        if(rand()<.21)continue;
        const heading=angle+side*(1.77+.59*rand());
        blade(x+1.1*r*cos(heading),y+1.1*r*sin(heading),heading,r*(.5+.32*rand()),true);
      }
    }
    ctx.restore();
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

export function createDuckweed(radius,waterY){
  let seed=1753;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const range=(a,b)=>a+(b-a)*rand();
  const positions=[],colors=[],uv=[],indices=[],patches=[];
  const scale=T.MathUtils.clamp(radius/12,.49,1.1);
  function colony(x,z,width,cell){
    // 萍丛间留出薄水隙。高差小于一厘米，交叠时不共面闪动。
    if(Math.hypot(x,z)+width*.61>radius-.09 || Math.hypot(x,z*1.15)<2.06*scale)return;
    const angle=rand()*tau,c=cos(angle),s=sin(angle);
    const y=waterY+range(.004,.009),depth=width*range(.63,1.02);
    // 整簇共用一个支点。为任意转角留出半条对角线，外圈随岸线渐渐停住。
    const room=Math.max(0,radius-.025-Math.hypot(x,z)-.5*Math.hypot(width,depth));
    const tint=new T.Color(0xa6c892).lerp(new T.Color(0xffed99),rand()).multiplyScalar(range(.89,1.55));
    const k=positions.length/3;
    for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
      const a=(u-.5)*width,b=(.5-v)*depth;
      positions.push(x+c*a-s*b,y,z+s*a+c*b);
      patches.push(x,z,room,cell/3);
      colors.push(tint.r,tint.g,tint.b);
      // Canvas 原点在左上；翻转行号才能让密集的两格落在萍带中心。
      uv.push((cell%2+u)/2,(1-Math.floor(cell/2)+v)/2);
    }
    indices.push(k,k+1,k+2,k,k+2,k+3);
  }
  // 随回水聚作断续的弧带，密处生侧芽，萍尾脱出几簇。廊前两汀之间留一条倒影。
  function drift(angle,r,length,thickness,groups){
    const phase=tau*rand();
    for(let i=0;i<groups;i++){
      const t=(i+rand())/groups-.5;
      const a=angle+t*length/r;
      const d=r+thickness*(.48*sin(7*t+phase)+range(-.36,.36));
      const px=cos(a)*d,pz=sin(a)*d;
      const size=scale*range(.54,.92)*(1-.45*Math.abs(t));
      colony(px,pz,size,rand()<.64?0:1);
      for(let j=0;j<6;j++){
        const b=rand()*tau,dist=range(.19,.94);
        const x=px+cos(b)*size*dist,z=pz+sin(b)*thickness*dist;
        colony(x,z,size*range(.45,.99),Math.floor(dist*4));
      }
    }
  }
  // 在残荷脚下聚集，石岸一侧带状延伸，中岛根际只点几笔。
  for(const [angle,dist,len,width,count] of [
    [2.53,.63,3.7,.84,10],[3.34,.64,3.2,.76,9],[3.05,.81,2.4,.55,6],
    [4.64,.71,3.5,.71,9],[.72,.49,2.8,.77,8],[1.4,.74,3.1,.71,8],
    [2.22,.31,2.8,.59,8],[3.86,.30,2.75,.69,8],[.03,.27,1.7,.51,6]
  ])drift(angle,radius*dist,len*scale,width*scale,count);
  for(let i=0;i<13;i++){
    drift((i+rand()*.52)*tau/13,radius*range(.78,.94),scale*range(1.45,3.6),scale*range(.44,.95),6);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('weedPatch',new T.Float32BufferAttribute(patches,4));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  // 强风时另留出整簇转动和回流的余量。
  geo.boundingSphere.radius+=1;
  const mat=new T.MeshLambertMaterial({map:frondMap(rand),vertexColors:true,alphaTest:.29,alphaToCoverage:true});
  const flow=new T.Vector4();
  mat.onBeforeCompile=shader=>{
    shader.uniforms.weedFlow={value:flow};
    shader.vertexShader=`uniform vec4 weedFlow;
      attribute vec4 weedPatch;
      ${pondMotionGLSL}
      ${shader.vertexShader}`.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float t=weedFlow.x;
      vec2 wind=weedFlow.zw,side=vec2(-wind.y,wind.x);
      vec2 center=weedPatch.xy;
      float p=dot(center,wind),q=dot(center,side);
      float room=weedPatch.z,loose=weedPatch.w;
      vec4 wave=pondMotion(center,weedFlow);
      // 阵风先推散外侧的小簇，缓慢的回流再把它们带回。位移从初始位置算起。
      float current=.87*t-.32*p+.71*sin(.83*q);
      float eddy=sin(.66*t+1.28*q-.47*p);
      float push=(.218+.076*loose)*(wave.x-.92)+.118*sin(current);
      float crossflow=(.102+.055*loose)*eddy+.047*sin(1.45*t+1.91*p-.69*q);
      vec2 drift=wind*push+side*crossflow;
      drift*=room*inversesqrt(room*room+dot(drift,drift)+.000001);
      float yaw=(.195+.14*loose)*eddy+.078*wave.x*sin(current+q);
      float c=cos(yaw),s=sin(yaw);
      vec2 offset=mat2(c,s,-s,c)*(position.xz-center);
      transformed.xz=center+drift+offset;
      // 水体几何仍是平面，短波只让叶片微微俯仰，最低点始终在水线上。
      transformed.y+=clamp(.65*wave.y-.23*dot(offset,wave.zw),-.0028,.007);`);
  };
  const mesh=new T.Mesh(geo,mat);
  mesh.name='汀岸浮萍';
  mesh.layers.set(1);
  mesh.receiveShadow=true;
  mesh.userData.update=(time,gust,dx,dz)=>flow.set(time,gust,dx,dz);
  return mesh;
}
