import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
// 碎石缝来自照片，不再用方砖的倒角切断石纹。原 UV 留给各开间的烘焙遮蔽。
export function paving(span){
  const g=new T.PlaneGeometry(5,span,24,24).rotateX(-Math.PI/2);
  const p=g.attributes.position,colors=[];
  for(let i=0;i<p.count;i++){
    const edge=T.MathUtils.smoothstep(Math.abs(p.getX(i)),1.65,2.5);
    const shade=1-.36*edge;
    colors.push(shade,shade,shade);
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const floor=new T.Mesh(g,new T.MeshStandardMaterial({
    color:0x716e6a,roughness:.76,vertexColors:true,bumpScale:.008
  }));
  floor.name='青石铺墁';
  floor.layers.set(1);
  return floor;
}

// 环廊各扇区共用世界坐标投影，首尾的石缝也对齐。轻微扭动采样线，弱化镜像接边。
export function projectPaving(mesh,bay){
  bay.updateMatrix();
  const g=mesh.geometry.clone(),p=g.attributes.position,uv=[];
  const point=new T.Vector3();
  for(let i=0;i<p.count;i++){
    const {x,z}=point.fromBufferAttribute(p,i).applyMatrix4(bay.matrix);
    const u=.96*x+.28*z,v=.28*x-.96*z;
    uv.push((u+.105*Math.sin(1.7*v))/3.2+.31,(v+.085*Math.sin(1.5*u))/4.05+.13);
  }
  g.setAttribute('uv1',new T.Float32BufferAttribute(uv,2));
  mesh.geometry=g;
}

// 采样同一张照片的明暗，R 存起伏，G 存粗糙度。石缝比被踩磨的石面更粗糙。
export function photoFinish(tex,materials,stone,anisotropy){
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
    const surface=stone?T.MathUtils.smoothstep(value,52,197):value/160;
    rg[j]=stone?25+surface*159+value*.15:68+surface*125;
    rg[j+1]=stone?235-86*surface:208-46*surface;
  }
  const relief=new T.DataTexture(new Uint8Array(rg.buffer),width,height,T.RGFormat);
  relief.flipY=tex.flipY;
  tex.colorSpace=T.SRGBColorSpace;
  for(const map of [tex,relief]){
    map.channel=stone?1:0;
    map.wrapS=map.wrapT=T.MirroredRepeatWrapping;
    map.magFilter=T.LinearFilter;
    map.minFilter=T.LinearMipmapLinearFilter;
    map.anisotropy=anisotropy;
    map.generateMipmaps=map.needsUpdate=true;
  }
  // 梁枋和窗棂共用原有贴图，只在两者都换好后释放一次。
  const previous=new Set();
  for(const mat of materials){
    for(const old of [mat.map,mat.roughnessMap,mat.bumpMap])if(old)previous.add(old);
    mat.map=tex;
    mat.bumpMap=mat.roughnessMap=relief;
    if(stone){
      mat.color.setHex(0x93999e);
      mat.roughness=1;
    }else{
      // 顶点已带栗红底色和檐下遮蔽，补偿两次木色相乘带来的偏暗、偏红。
      mat.color.multiply(new T.Color(5.4,11.8,16.8));
      mat.bumpScale=.0018;
    }
    mat.needsUpdate=true;
  }
  for(const old of previous)old.dispose();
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
