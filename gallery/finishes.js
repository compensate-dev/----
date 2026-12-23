import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {pavingRain} from './rain.js';
// 跨开间连续的地势、风化和雨痕。采样坐标取自环廊世界空间，首尾闭合。
function stoneNoise(x,z){
  const i=Math.floor(x),j=Math.floor(z);
  const hash=(a,b)=>{
    let n=Math.imul(a,374761393)+Math.imul(b,668265263);
    n=Math.imul(n^(n>>>13),1274126177);
    return ((n^(n>>>16))>>>0)/4294967296;
  };
  const u=T.MathUtils.smoothstep(x-i,0,1),v=T.MathUtils.smoothstep(z-j,0,1);
  return (1-v)*((1-u)*hash(i,j)+u*hash(i+1,j))+v*((1-u)*hash(i,j+1)+u*hash(i+1,j+1));
}

export function paving(span){
  const g=new T.PlaneGeometry(5,span,52,48).rotateX(-Math.PI/2);
  const floor=new T.Mesh(g,new T.MeshStandardMaterial({
    color:0x716e6a,roughness:.76,vertexColors:true,bumpScale:.10
  }));
  floor.name='青石铺墁';
  floor.layers.set(1);
  return floor;
}

// 只在低于水位的三角形上方铺水平水面，岸线由起伏的石面自然裁出。
// 水面和石底共用投影、烘焙遮蔽和材质；水深以毫米传给着色器。
function fillHollows(g,level){
  const p=g.attributes.position,indices=g.index.array,wet=[],vertices=new Map();
  for(let i=0;i<p.count;i++)g.attributes.patina.setZ(i,(level-p.getY(i))*1000);
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i],b=indices[i+1],c=indices[i+2];
    if(Math.min(p.getY(a),p.getY(b),p.getY(c))>=level)continue;
    // 跨岸的顶点保留负水深，插值到零的位置即为水线，不按整块三角形裁切。
    for(const index of [a,b,c]){
      if(!vertices.has(index))vertices.set(index,vertices.size);
      wet.push(vertices.get(index));
    }
  }
  if(!wet.length)return g;
  const pool=new T.BufferGeometry();
  for(const [name,attr] of Object.entries(g.attributes)){
    const copy=new T.BufferAttribute(new Float32Array(vertices.size*attr.itemSize),attr.itemSize);
    for(const [src,dst] of vertices)copy.copyAt(dst,attr,src);
    pool.setAttribute(name,copy);
  }
  for(const dst of vertices.values()){
    pool.attributes.position.setY(dst,level);
    pool.attributes.normal.setXYZ(dst,0,1,0);
  }
  pool.setIndex(wet);
  return mergeGeometries([g,pool]);
}

export function projectPaving(mesh,bay,radius,step){
  bay.updateMatrix();
  const g=mesh.geometry.clone(),p=g.attributes.position,uv=[],colors=[],patina=[];
  const point=new T.Vector3();
  for(let i=0;i<p.count;i++){
    const {x,z}=point.fromBufferAttribute(p,i).applyMatrix4(bay.matrix);
    const u=.96*x+.28*z,v=.28*x-.96*z;
    const drift=stoneNoise(.41*x,.41*z),tint=stoneNoise(.65*z,1.15*x);
    const speck=stoneNoise(x*6.3,z*6.3),patch=stoneNoise(x*2.9,z*2.9);
    uv.push((u+.66*drift+.095*Math.sin(1.7*v))/3.48+.31,
      (v+.58*stoneNoise(.38*z,.38*x)+.08*Math.sin(1.5*u))/4.41+.13);
    const side=p.getX(i),edge=T.MathUtils.smoothstep(Math.abs(side),1.55,2.5);
    const rain=pavingRain(x,z,radius,step);
    const wear=1-T.MathUtils.smoothstep(Math.abs(side+.35*(drift-.5)),.14,1.85);
    const hollow=.63*stoneNoise(x*1.04+.41*patch,z*1.12+.27*drift)+.25*patch+.12*speck;
    const height=(.91-.49*rain-hollow)*.032-.0015*wear;
    // 临水面收至台基的零标高，避免岸线露缝。
    p.setY(i,height*(1-T.MathUtils.smoothstep(Math.abs(side),2.26,2.5)));
    const shade=(.81+.28*tint+.1*patch)*(1-.4*edge);
    colors.push(shade*(.93+.14*drift),shade,shade*(1.05-.12*drift));
    patina.push(rain,.53*edge+.29*tint+.18*speck,0);
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setAttribute('patina',new T.Float32BufferAttribute(patina,3));
  g.setAttribute('uv1',new T.Float32BufferAttribute(uv,2));
  g.computeVertexNormals();
  mesh.geometry=fillHollows(g,-.0018);
}

// 采样同一张照片的明暗，R 存起伏，G 存粗糙度。石缝比被踩磨的石面更粗糙。
export function photoFinish(tex,materials,kind,anisotropy){
  const paving=kind==='courtyard-flagstone',rock=kind==='hall-rock';
  const beam=kind==='hall-moonbeam',lattice=kind==='hall-lattice';
  const {width,height}=tex.image;
  const canvas=document.createElement('canvas');
  canvas.width=width;
  canvas.height=height;
  const ctx=canvas.getContext('2d');
  ctx.drawImage(tex.image,0,0);
  const rgba=ctx.getImageData(0,0,width,height).data;
  const rg=new Uint8ClampedArray(width*height*2);
  for(let i=0,j=0;i<rgba.length;i+=4,j+=2){
    const value=.299*rgba[i]+.587*rgba[i+1]+.114*rgba[i+2];
    if(beam||lattice){
      // 两张木料的明度中点分别约为 88、61；沿同一组暗孔做微凹和较粗糙的哑面。
      const grain=(value-(beam?88:61))*(beam?2.4:4.1);
      rg[j]=127+grain;
      rg[j+1]=211-grain*.46;
      continue;
    }
    const surface=paving?T.MathUtils.smoothstep(value,52,197):rock?T.MathUtils.smoothstep(value,5,125):value/160;
    rg[j]=paving?25+surface*159+value*.15:rock?45+surface*154:68+surface*125;
    rg[j+1]=paving?235-86*surface:rock?238-41*surface:208-46*surface;
  }
  const relief=new T.DataTexture(new Uint8Array(rg.buffer),width,height,T.RGFormat);
  relief.flipY=tex.flipY;
  tex.colorSpace=T.SRGBColorSpace;
  for(const map of [tex,relief]){
    map.channel=paving?1:0;
    // 木构几何沿 V 轴展开，横纹照片和起伏图一起转向，深木纵纹直接使用。
    if(beam){
      map.center.set(.5,.5);
      map.rotation=Math.PI/2;
      // 梁长约 4.6 米，一根梁内不往返镜像同一处节疤。
      map.repeat.set(.51,.98);
    }else if(lattice){
      map.repeat.set(.87,1.3);
    }
    map.wrapS=map.wrapT=T.MirroredRepeatWrapping;
    map.magFilter=T.LinearFilter;
    map.minFilter=T.LinearMipmapLinearFilter;
    map.anisotropy=anisotropy;
    map.generateMipmaps=map.needsUpdate=true;
  }
  // 共用照片，不同构件保留自己的顶点明暗、磨损和受潮色。
  const previous=new Set();
  for(const mat of materials){
    for(const old of [mat.map,mat.roughnessMap,mat.bumpMap])if(old)previous.add(old);
    mat.map=tex;
    mat.bumpMap=mat.roughnessMap=relief;
    if(paving){
      mat.color.setHex(0x93999e);
      mat.roughness=1;
    }else if(rock){
      mat.color.setRGB(6.2,6.7,7.2);
      mat.bumpScale=.0048;
      mat.roughness=1;
    }else{
      // 校正木色与已有彩色顶点相乘的暗化，保留深浅木料的区别。
      if(lattice)mat.color.setRGB(9.6,10.7,11.4);
      else if(beam)mat.color.setRGB(5.95,5.47,4.24);
      else mat.color.multiply(new T.Color(5.4,11.8,16.8));
      mat.bumpScale=lattice?.00066:beam?.00105:.0018;
    }
    mat.needsUpdate=true;
  }
  for(const old of previous)old.dispose();
}

// 纸与锦边各有独立区域。只在照片到达时合成一次，漫游中不重绘画布。
export function dressScrolls(room,image,linen){
  for(const art of room.artworks){
    const map=art.material.map,canvas=map.image,ctx=canvas.getContext('2d');
    ctx.save();
    ctx.beginPath();
    if(linen)ctx.rect(0,0,canvas.width,canvas.height);
    ctx.rect(43,87,554,850);
    ctx.clip('evenodd');
    if(linen){
      ctx.globalCompositeOperation='soft-light';
      ctx.globalAlpha=.82;
      ctx.drawImage(image,0,8,image.width,image.height-8,-380,0,1400,1024);
    }else{
      ctx.globalCompositeOperation='multiply';
      ctx.globalAlpha=.69;
      ctx.drawImage(image,-20,87,680,850);
    }
    ctx.restore();
    map.needsUpdate=true;
  }
  if(linen){
    // 八面灯罩：布纹调制原有灯芯渐变，暖光从经纬交错处透出。
    const lamp=room.panel.getObjectByName('八角灯纱').material;
    const {width,height,data}=lamp.map.image;
    const cloth=document.createElement('canvas');
    cloth.width=width;cloth.height=height;
    const brush=cloth.getContext('2d');
    brush.drawImage(image,221,20,280,650,0,0,width,height);
    const weave=brush.getImageData(0,0,width,height).data;
    for(let i=0;i<data.length;i+=4){
      const light=.96+(weave[i+1]-113)*.0041;
      for(let j=i;j<i+3;j++)data[j]=T.MathUtils.clamp(data[j]*light,0,255);
    }
    lamp.map.needsUpdate=true;
  }else{
    const map=room.panel.getObjectByName('透光窗纸').material.map;
    const ctx=map.image.getContext('2d');
    ctx.save();
    ctx.resetTransform();
    ctx.globalCompositeOperation='multiply';
    ctx.globalAlpha=.87;
    ctx.drawImage(image,160,0,320,960,0,0,map.image.width,map.image.height);
    ctx.restore();
    map.needsUpdate=true;
  }
}

// 书画装裱：锦地用四合如意纹，画心保留不染色的纸白。
export function damask(ctx,w,h){
  const cloth=document.createElement('canvas');
  cloth.width=cloth.height=48;
  const c=cloth.getContext('2d');
  c.strokeStyle='#ffe7a24d';
  c.lineWidth=1.1;
  for(const [x,y] of [[0,0],[48,0],[0,48],[48,48],[24,24]]){
    c.save();c.translate(x,y);
    for(let i=0;i<4;i++){
      c.rotate(Math.PI/2);
      c.beginPath();c.moveTo(0,17);
      c.bezierCurveTo(-12,10,-4,2,0,7);
      c.bezierCurveTo(4,2,12,10,0,17);c.stroke();
      c.beginPath();c.moveTo(0,23);c.lineTo(23,0);c.stroke();
    }
    c.restore();
  }
  ctx.fillStyle=ctx.createPattern(cloth,'repeat');
  ctx.fillRect(0,0,w,h);
  const fold=ctx.createLinearGradient(0,0,0,h);
  for(const [at,color] of [[0,'#150c04b8'],[.028,'#fff2c62a'],[.07,'#21150200'],
    [.93,'#21150200'],[.979,'#fff4ce24'],[1,'#170e07aa']])fold.addColorStop(at,color);
  ctx.fillStyle=fold;
  ctx.fillRect(0,0,w,h);
  ctx.strokeStyle='#e8b767';
  ctx.lineWidth=1.5;
  for(const x of [7,w-9]){
    ctx.strokeRect(x,0,2,h);
    ctx.fillStyle='#20160659';ctx.fillRect(x+3,0,1,h);
  }
}

export function scrollMount(panel){
  const timber=[],metal=[],cord=[];
  const wood=new T.MeshStandardMaterial({color:0x452319,roughness:.32});
  const brass=new T.MeshStandardMaterial({color:0xc99350,metalness:.72,roughness:.32});
  const silk=new T.MeshStandardMaterial({color:0x724326,roughness:.78});
  for(const y of [.565,2.855]){
    const r=y<1?.042:.025;
    timber.push(new T.CylinderGeometry(r,r,1.47,20).rotateX(Math.PI/2).translate(-2.355,y,0));
    for(const sign of [-1,1]){
      const profile=[[0,0],[1.05,0],[1.05,.009],[.9,.012],[.9,.046],
        [1.21,.052],[1.21,.066],[1.06,.073],[.77,.075],[.67,.08],[0,.08]];
      const cap=new T.LatheGeometry(profile.map(([a,b])=>new T.Vector2(r*a,b)),20);
      metal.push(cap.rotateX(sign*Math.PI/2).translate(-2.355,y,sign*.726));
    }
  }
  for(const sign of [-1,1]){
    const z=sign*.542;
    const line=new T.QuadraticBezierCurve3(new T.Vector3(-2.358,2.879,z),
      new T.Vector3(-2.396,2.964,z*.53),new T.Vector3(-2.443,3.103,0));
    cord.push(new T.TubeGeometry(line,8,.006,5,false));
    metal.push(new T.TorusGeometry(.031,.006,5,16).rotateY(Math.PI/2).translate(-2.355,2.856,z));
  }
  metal.push(new T.CylinderGeometry(.019,.012,.083,12).rotateZ(-Math.PI/2).translate(-2.457,3.095,0));
  for(const [parts,mat] of [[timber,wood],[metal,brass],[cord,silk]]){
    const mesh=new T.Mesh(mergeGeometries(parts),mat);
    if(parts!==cord){
      mesh.name='卷轴五金与木杆';
      const p=mesh.geometry.attributes.position;
      const lift=p.clone(),slide=p.clone();
      for(let i=0;i<p.count;i++){
        const lower=p.getY(i)<1?1:0;
        lift.setXYZ(i,lower,0,0);
        slide.setXYZ(i,0,0,lower);
      }
      mesh.geometry.morphTargetsRelative=true;
      mesh.geometry.morphAttributes.position=[lift,slide];
      mesh.updateMorphTargets();
    }
    mesh.castShadow=mesh.receiveShadow=true;
    panel.add(mesh);
  }
  const paper=new T.PlaneGeometry(1.4,2.27,16,40).rotateY(Math.PI/2);
  const {position,uv}=paper.attributes;
  for(let i=0;i<position.count;i++){
    const u=uv.getX(i),v=uv.getY(i);
    const curl=.032*Math.exp(-v*37)+.021*Math.exp((v-1)*32);
    const undulation=.003*Math.sin(17*u+v*5)*Math.sin(v*Math.PI);
    position.setX(i,curl+undulation-.014*Math.sin(Math.PI*v));
  }
  paper.computeVertexNormals();
  // 纸面两端与轴杆相接。两张相差四分之一周期的波形叠成沿纸面游走的风纹。
  const shapes=[0,1,2,3].map(()=>position.clone());
  for(let i=0;i<position.count;i++){
    const u=uv.getX(i),v=uv.getY(i),a=7*v+3*u;
    const envelope=Math.sin(Math.PI*v)*(.62+1.4*(u-.5)**2);
    shapes[0].setXYZ(i,1-v,0,0);
    shapes[1].setXYZ(i,0,0,1-v);
    shapes[2].setXYZ(i,envelope*Math.sin(a),0,0);
    shapes[3].setXYZ(i,envelope*Math.cos(a),0,0);
  }
  paper.morphTargetsRelative=true;
  paper.morphAttributes.position=shapes;
  return paper;
}
