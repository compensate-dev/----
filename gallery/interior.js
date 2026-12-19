import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {buildBay} from './architecture.js';
import {courtyard} from './courtyard.js';
import {createDusk,createReflection} from './dusk.js';

const span=4.6,half=span/2,tau=2*Math.PI;

function canvasMap(w,h,draw) {
  const canvas=document.createElement('canvas');
  canvas.width=w;
  canvas.height=h;
  draw(canvas.getContext('2d'),w,h);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

// 从不同尺度的颗粒生成灰泥、石面和宣纸的底纹。
function texture(ctx,w,h,strength) {
  let seed=423;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const grain=document.createElement('canvas');
  const brush=grain.getContext('2d');
  ctx.save();
  ctx.globalCompositeOperation='soft-light';
  for(const scale of [32,8,2,1]){
    grain.width=Math.ceil(w/scale);
    grain.height=Math.ceil(h/scale);
    const pixels=brush.createImageData(grain.width,grain.height);
    for(let i=0;i<pixels.data.length;i+=4){
      const value=random()*255;
      pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=value;
      pixels.data[i+3]=255;
    }
    brush.putImageData(pixels,0,0);
    ctx.globalAlpha=strength*(scale===1?1:.72);
    ctx.drawImage(grain,0,0,w,h);
  }
  ctx.restore();
}

function stone(ctx,w,h){
  const sw=w/5,sh=h/7;
  ctx.fillStyle='#393733';ctx.fillRect(0,0,w,h);
  for(let y=0;y<7;y++)for(let x=0;x<5;x++){
    const v=98+7*Math.sin(x*26+y*75);
    ctx.fillStyle=`rgb(${v+3},${v+2},${v-1})`;
    ctx.fillRect(x*sw+1,y*sh+1,sw-2,sh-2);
    ctx.strokeStyle='#e9dfc85a';ctx.lineWidth=1;
    ctx.strokeRect(x*sw+2,y*sh+2,sw-4,sh-4);
  }
  texture(ctx,w,h,.17);
}

function plaster(ctx,w,h) {
  const g=ctx.createLinearGradient(0,0,0,h);
  for(const [offset,c] of [[0,'#533923'],[.27,'#c7af93'],[.63,'#e9d5b7'],[.88,'#b9a286'],[1,'#6c543a']])g.addColorStop(offset,c);
  ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  const side=ctx.createLinearGradient(0,0,w,0);
  for(const [offset,c] of [[0,'#371d10ac'],[.22,'#49281800'],[.78,'#49281800'],[1,'#371d10ac']])side.addColorStop(offset,c);
  ctx.fillStyle=side;ctx.fillRect(0,0,w,h);
  texture(ctx,w,h,.135);
}

function painting(work,index,image) {
  const map=canvasMap(640,1024,(ctx,w,h)=>{
    ctx.fillStyle=['#405c54','#90694d','#4d626d','#733e32','#907849'][index%5];
    ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='#f7dda032';
    for(let i=-h;i<w;i+=18){
      ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i+h,h);ctx.stroke();
      ctx.beginPath();ctx.moveTo(i,h);ctx.lineTo(i+h,0);ctx.stroke();
    }
    ctx.strokeStyle='#ffdfa1';ctx.lineWidth=2;ctx.strokeRect(35,79,570,866);
    ctx.fillStyle='#fff5e0';ctx.fillRect(43,87,554,850);
    texture(ctx,w,h,.1);
    const ratio=Math.min(474/image.width,776/image.height);
    const iw=ratio*image.width,ih=ratio*image.height;
    ctx.globalCompositeOperation='multiply';
    ctx.drawImage(image,(w-iw)/2,(h-ih)/2,iw,ih);
    ctx.globalCompositeOperation='source-over';
    ctx.fillStyle='#983422';ctx.fillRect(72,849,35,62);
    ctx.font='23px Kai,serif';ctx.fillStyle='#fff1d5';
    ctx.fillText('词',78,874);ctx.fillText('境',78,901);
    ctx.textAlign='center';ctx.font='32px Kai,serif';
    ctx.fillText(`${String(index+1).padStart(2,'0')}　${work.title}`,320,993,520);
  });
  // 阴侧保留可读的纸白，墨迹与宣纸共用同一张反照率图。
  return new T.MeshStandardMaterial({map,roughness:.86,emissiveMap:map,emissive:0xffe3b9,emissiveIntensity:.22});
}

// 把直开间的两个端面收至同一圆心。法线用变换的逆转置，保留柱身圆滑的高光。
function taper(geometry,radius){
  const {position:p,normal:n}=geometry.attributes;
  const v=new T.Vector3();
  for(let i=0;i<p.count;i++){
    const scale=1-p.getX(i)/radius,z=p.getZ(i);
    p.setZ(i,z*scale);
    v.fromBufferAttribute(n,i);
    v.z/=scale;
    v.x+=z*v.z/radius;
    v.normalize();
    n.setXYZ(i,v.x,v.y,v.z);
  }
  geometry.computeBoundingSphere();
}

function railing(){
  const parts=[],chestnut=0x713423,walnut=0x40251c,gold=0xbc8a4d;
  function bar(x,y,z,w,h,d,tint=chestnut,tilt=0){
    const g=new T.BoxGeometry(w,h,d).rotateX(tilt).translate(x,y,z);
    const color=new T.Color(tint),rgb=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<rgb.length;i+=3)color.toArray(rgb,i);
    g.setAttribute('color',new T.BufferAttribute(rgb,3));
    parts.push(g);
  }
  for(const y of [.19,.75,.895])bar(2.35,y,0,.138,.077,span);
  bar(2.35,.946,0,.17,.042,span,walnut);
  bar(2.35,.921,0,.17,.009,span,gold);
  bar(2.35,.071,0,.23,.142,span,0x6d6558);
  for(let i=-3;i<=3;i++){
    const z=i*.595;
    for(const d of [-1,1]){
      bar(2.35,.47,z+d*.255,.06,.51,.044,walnut);
      bar(2.35,.47,z+d*.15,.053,.28,.038,chestnut,d*Math.PI/4);
      bar(2.35,.47,z+d*.15,.053,.28,.038,chestnut,-d*Math.PI/4);
      bar(2.35,.825,z+d*.197,.06,.11,.04);
    }
    bar(2.35,.47,z,.065,.48,.045);
    bar(2.35,.47,z,.077,.107,.107,gold,Math.PI/4);
  }
  // 屋檐、滴水与上方的漏花挂落。
  bar(2.62,3.782,0,.75,.15,span,walnut);
  bar(2.94,3.69,0,.11,.092,span);
  for(let i=-11;i<=11;i++)bar(2.66,3.67,i*.2,.63,.09,.088,walnut);
  for(const sign of [-1,1]){
    for(let j=0;j<4;j++){
      const y=3.04-j*.137,w=.95-j*.174;
      bar(2.35,y,sign*(half-w/2),.074,.044,w);
      bar(2.35,y+.068,sign*(half-w),.075,.17,.046);
    }
  }
  bar(-2.46,.248,0,.09,.496,span,walnut);
  bar(-2.46,.503,0,.14,.058,span);
  bar(-2.46,.54,0,.12,.012,span,gold);
  for(let i=-2;i<=2;i++){
    bar(-2.414,.243,i*.89,.03,.344,.84);
    bar(-2.398,.243,i*.89,.018,.289,.783,walnut);
  }
  for(const z of [-1.83,1.83]){
    bar(-2.46,1.84,z,.086,2.64,.07);
    bar(-2.46,1.84,z-Math.sign(z)*.086,.035,2.64,.023,gold);
  }
  const mesh=new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({vertexColors:true,roughness:.48}));
  mesh.name='美人靠与挂落';
  return mesh;
}

// 庭内能看见屋面：檐口压一道灰瓦，每垄端头以圆瓦当收住。
function tileRoof(){
  const parts=[];
  const pitch=.26;
  parts.push(new T.BoxGeometry(3.34,.104,span).rotateZ(-pitch).translate(1.52,4.23,0));
  for(let j=0;j<29;j++){
    const z=span*((j+.5)/29-.5);
    parts.push(new T.CylinderGeometry(.061,.072,3.37,8).rotateZ(Math.PI/2-pitch).translate(1.54,4.295,z));
    parts.push(new T.CylinderGeometry(.078,.078,.043,12).rotateZ(Math.PI/2).translate(3.165,3.855,z));
    parts.push(new T.CylinderGeometry(.045,.05,.05,8).rotateZ(Math.PI/2).translate(3.172,3.855,z));
  }
  const roof=new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({color:0x434347,roughness:.67}));
  roof.name='筒瓦与瓦当';
  return roof;
}

export function interior(works,images,gl) {
  const step=tau/works.length,radius=half/Math.tan(step/2);
  const world=new T.Group(),panel=buildBay();
  const {environment,sun,sky,illuminate}=createDusk(world,radius,step,gl);
  const mirror=createReflection(gl);
  const wallMat=new T.MeshStandardMaterial({map:canvasMap(1024,768,plaster),roughness:.92,side:T.DoubleSide});
  wallMat.bumpMap=wallMat.map;wallMat.bumpScale=.007;
  const floorMat=new T.MeshStandardMaterial({map:canvasMap(1024,1024,stone),roughness:.4});
  floorMat.bumpMap=floorMat.map;floorMat.bumpScale=.008;
  mirror.attach(floorMat,false);
  const floor=new T.Mesh(new T.PlaneGeometry(5,span,20,20).rotateX(-Math.PI/2),floorMat);
  floor.layers.set(1);
  const wall=new T.Mesh(new T.PlaneGeometry(span,3.85).rotateY(Math.PI/2).translate(-2.5,1.925,0),wallMat);
  panel.add(floor,wall,railing(),tileRoof());
  panel.traverse(mesh=>{
    if(!mesh.isMesh)return;
    mesh.castShadow=mesh!==floor && !mesh.material.isMeshBasicMaterial;
    mesh.receiveShadow=true;
    taper(mesh.geometry,radius);
  });
  // 矩形挂轴不随墙面拉伸，保证字形与原作一致。
  const rollerMat=new T.MeshStandardMaterial({color:0x432416,roughness:.43});
  const capMat=new T.MeshStandardMaterial({color:0xd39c50,metalness:.62,roughness:.31});
  function mount(geometry,material,x,y,z){
    const mesh=new T.Mesh(geometry,material);
    mesh.position.set(x,y,z);
    mesh.castShadow=mesh.receiveShadow=true;
    panel.add(mesh);
    return mesh;
  }
  for(const y of [.565,2.855]){
    mount(new T.CylinderGeometry(.039,.039,1.58,16).rotateX(Math.PI/2),rollerMat,-2.355,y,0);
    for(const s of [-1,1])mount(new T.CylinderGeometry(.044,.044,.095,16).rotateX(Math.PI/2),capMat,-2.355,y,s*.786);
  }
  mount(new T.BoxGeometry(.043,2.291,1.414),rollerMat,-2.404,1.71,0);
  const artGeo=new T.PlaneGeometry(1.4,2.27).rotateY(Math.PI/2);
  const halo=new T.SpriteMaterial({
    map:canvasMap(128,128,(ctx,w,h)=>{
      const glow=ctx.createRadialGradient(64,64,0,64,64,64);
      for(const [f,color] of [[0,'#ffebadbf'],[.19,'#ffaf5060'],[.43,'#ff8a3027'],[1,'#ff812000']])glow.addColorStop(f,color);
      ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
    }),
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false
  });
  for(const side of [-1,1]){
    const lamp=new T.Sprite(halo);
    const x=side*1.56;
    lamp.position.set(x,2.69,-half*(1-x/radius));
    lamp.scale.setScalar(1.33);
    panel.add(lamp);
  }
  const pickables=[],artworks=[];
  const bays=works.map((work,i)=>{
    const group=panel.clone(),angle=i*step;
    const art=new T.Mesh(artGeo,painting(work,i,images[i].image));
    art.position.set(-2.366,1.71,0);
    art.receiveShadow=true;
    group.add(art);
    artworks.push(art);
    group.position.set(-radius*Math.cos(angle),0,-radius*Math.sin(angle));
    group.rotation.y=-angle;
    group.traverse(o=>{if(o.isMesh && o.castShadow)pickables.push(o)});
    world.add(group);
    return {number:i,group,art};
  });
  const pondMat=new T.MeshStandardMaterial({color:0x243e38,roughness:.28,metalness:.12});
  mirror.attach(pondMat,true);
  const pond=new T.Mesh(new T.CircleGeometry((radius-2.5)/Math.cos(step/2)+.12,96).rotateX(-Math.PI/2),pondMat);
  pond.layers.set(1);
  pond.position.y=-.16;
  pond.receiveShadow=true;
  const bank=new T.Mesh(new T.CylinderGeometry((radius-2.5)/Math.cos(step/2),(radius-2.5)/Math.cos(step/2),.34,
    works.length,1,true,-Math.PI/2-step/2),new T.MeshStandardMaterial({color:0x574d40,side:T.DoubleSide}));
  bank.layers.set(1);bank.position.y=-.17;
  world.add(sun,sky,pond,bank,courtyard(radius-2.5));
  function dispose(){
    const resources=new Set([environment]);
    world.traverse(obj=>{
      if(obj.geometry)resources.add(obj.geometry);
      if(obj.material){
        resources.add(obj.material);
        for(const value of Object.values(obj.material))if(value?.isTexture)resources.add(value);
      }
    });
    for(const res of resources)res.dispose();
    sun.shadow.dispose();
    mirror.dispose();
  }
  return {world,panel,wallMat,floorMat,mirror,environment,bays,radius,step,pickables,artworks,illuminate,dispose};
}
