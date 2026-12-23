import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {buildBay,railingMaterial} from './architecture.js';
import {paving,projectPaving,damask,scrollMount} from './finishes.js';
import {courtyard,cleanMaple} from './courtyard.js';
import {createDusk,createReflection} from './dusk.js';
import {limewash,motes} from './weathering.js';
import {traditional} from './traditional.js';
import {createWind} from './wind.js';
import {fallingMaples} from './maples.js';
import {createDuckweed} from './duckweed.js';
import {enclosure,instanceBays} from './envelope.js';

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

function painting(work,index,image) {
  const map=canvasMap(640,1024,(ctx,w,h)=>{
    ctx.fillStyle=['#405c54','#90694d','#4d626d','#733e32','#907849'][index%5];
    ctx.fillRect(0,0,w,h);
    damask(ctx,w,h);
    ctx.strokeStyle='#ffdfa1';ctx.lineWidth=2;ctx.strokeRect(35,79,570,866);
    ctx.fillStyle='#fff5e0';ctx.fillRect(43,87,554,850);
    texture(ctx,w,h,.1);
    // 依挂轴实宽、高校正画布像素比例；方笺和长条幅都留完整纸边与落款。
    const aspect=image.width/image.height*(w/h)/(1.4/2.27);
    const ih=Math.min(824,528/aspect),iw=ih*aspect;
    const x=(w-iw)/2,y=(h-ih)/2;
    ctx.strokeStyle='#957039';ctx.lineWidth=1.5;
    ctx.strokeRect(x-5,y-5,iw+10,ih+10);
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(image,x,y,iw,ih);
    // 题签落在下端锦地，字号分主次，全文与总览共用同一份展签。
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='30px Kai,KaiTi,STKaiti,serif';ctx.fillStyle='#fff1d5';
    ctx.fillText(work.poemTitle,w/2,965,536);
    ctx.font='21px Kai,KaiTi,STKaiti,serif';ctx.fillStyle='#ffe0ac';
    ctx.fillText(work.style,w/2,995);
    // 后到的装裱纹理也在此画布叠加；给原作留出永久镂空，避免宣纸乘色污染金字。
    if(work.preview){
      ctx.beginPath();
      ctx.rect(0,0,w,h);
      ctx.rect(x,y,iw,ih);
      ctx.clip('evenodd');
    }
  });
  // 阴侧保留可读的纸白，墨迹与宣纸共用同一张反照率图。
  return new T.MeshStandardMaterial({map,roughness:.86,emissiveMap:map,emissive:0xffe3b9,emissiveIntensity:.22});
}

// 把直开间的两个端面收至同一圆心。法线用变换的逆转置，保留柱身圆滑的高光。
function taper(geometry,radius){
  const {position:p,normal:n}=geometry.attributes;
  const v=new T.Vector3();
  const angle=Math.atan(half/radius),c=Math.cos(angle),s=Math.sin(angle);
  const posts=geometry.userData.posts||[];
  let j=0;
  for(let i=0;i<p.count;i++){
    while(j<posts.length && i>=posts[j].stop)j++;
    if(j<posts.length && i>=posts[j].start){
      const center=posts[j].x,a=p.getX(i)-center,b=p.getZ(i)+half;
      p.setXYZ(i,center+c*a-s*b,p.getY(i),-half*(1-center/radius)+s*a+c*b);
      n.setXYZ(i,c*n.getX(i)-s*n.getZ(i),n.getY(i),s*n.getX(i)+c*n.getZ(i));
      continue;
    }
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
  function bar(x,y,z,w,h,d,tint=chestnut){
    const rounded=d>1 && h>.04 && w>.1 || x>0 && h>.4;
    const g=rounded?new RoundedBoxGeometry(w,h,d,1,Math.min(.012,h*.22,d*.11)):
      new T.BoxGeometry(w,h,d).toNonIndexed();
    const {position,uv,normal}=g.attributes;
    const alongY=h>Math.max(w,d);
    const color=new T.Color(tint),rgb=new Float32Array(position.count*3);
    const stain=.94+.085*Math.sin(z*31.7+y*64.5);
    for(let i=0;i<position.count;i++){
      const a=position.getX(i),b=position.getY(i),c=position.getZ(i);
      const face=Math.abs(normal.getX(i))>.7;
      const cross=face?(alongY?c:b):a;
      uv.setXY(i,cross*1.6+y+z, (alongY?b:c)*.42+x+z);
      rgb[3*i]=color.r*stain;rgb[3*i+1]=color.g*stain;rgb[3*i+2]=color.b*stain;
    }
    g.translate(x,y,z);
    g.setAttribute('color',new T.BufferAttribute(rgb,3));
    parts.push(g);
  }
  const clear=span-.344;
  for(const y of [.19,.75,.895])bar(2.35,y,0,.138,.077,clear);
  // 扶手由带压线的拱形截面放样，端头埋入圆柱肩部。
  const profile=[[-.09,.933],[-.09,.948],[-.081,.952],[-.083,.967],[-.071,.981],
    [-.043,.987],[0,.99],[.043,.987],[.071,.981],[.083,.967],[.081,.952],[.09,.948],[.09,.933]];
  const handrail=new T.ExtrudeGeometry(new T.Shape(profile.map(([x,y])=>new T.Vector2(x,y))),
    {depth:clear,steps:64,bevelThickness:.003,bevelSize:.002,bevelSegments:1});
  const {position:hp,uv:ht}=handrail.attributes,shades=[];
  for(let i=0;i<hp.count;i++){
    const x=hp.getX(i),y=hp.getY(i),z=hp.getZ(i);
    ht.setXY(i,(x+y)*1.6,z*.42);
    // 同一个空间点只取一次磕痕，压线与扶手的三角面在变形后仍然合缝。
    const rim=T.MathUtils.smoothstep(Math.abs(x),.046,.083);
    const nick=rim*Math.max(0,Math.sin(z*15.37+Math.sign(x)*2.1)+.46*Math.cos(z*29.6)-.81);
    hp.setXYZ(i,x-Math.sign(x)*nick*.007,y-nick*.004,z);
    const polish=T.MathUtils.smoothstep(y,.948,.992)*(1-.54*(2*z/clear-1)**8);
    shades.push(.092+.075*polish+.102*nick,.032+.036*polish+.066*nick,.019+.014*polish+.038*nick);
  }
  handrail.computeVertexNormals();
  handrail.setAttribute('color',new T.Float32BufferAttribute(shades,3));
  parts.push(handrail.translate(2.35,0,-clear/2));
  bar(2.35,.848,0,.147,.018,clear,walnut);
  bar(2.35,.921,0,.156,.009,clear,gold);
  bar(2.35,.076,0,.23,.152,span-.576,0x6d6558);
  for(let i=-3;i<=3;i++){
    const z=i*.595;
    for(const d of [-1,1]){
      bar(2.35,.47,z+d*.255,.06,.51,.044,walnut);
      bar(2.35,.825,z+d*.197,.06,.11,.04);
    }
    bar(2.35,.47,z,.065,.496,.045);
  }
  // 屋檐、滴水与上方的漏花挂落。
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
  const mesh=new T.Mesh(mergeGeometries(parts),railingMaterial());
  mesh.name='美人靠与挂落';
  return mesh;
}

export function interior(works,images,gl,maple) {
  const step=tau/works.length,radius=half/Math.tan(step/2);
  const world=new T.Group(),panel=buildBay();
  const {environment,sun,sky,atmosphere,illuminate,updateSky}=createDusk(world,radius,gl);
  const waterY=-.16;
  const mirror=createReflection(gl,waterY,world,radius,step);
  const walls=[937,961,978].map(limewash);
  const wallMat=walls[0];
  const pure=new URLSearchParams(location.search).has('architecture');
  const floor=paving(span),floorMat=floor.material;
  mirror.attach(floorMat,false);
  panel.add(floor,railing());
  traditional(panel);
  const wall=enclosure(panel,wallMat);
  panel.traverse(mesh=>{
    if(!mesh.isMesh)return;
    mesh.castShadow=mesh!==floor && mesh.name!=='八角灯纱' && !mesh.material.isMeshBasicMaterial;
    mesh.receiveShadow=true;
    if(mesh.parent===panel)taper(mesh.geometry,radius);
  });
  // 矩形挂轴不随墙面拉伸，保证字形与原作一致。
  const artGeo=pure?null:scrollMount(panel);
  const shadow=canvasMap(256,384,(ctx,w,h)=>{
    ctx.filter='blur(8px)';
    ctx.fillStyle='#1a0e07';
    ctx.fillRect(22,18,w-44,h-36);
  });
  const shade=new T.Mesh(new T.PlaneGeometry(1.7,2.56).rotateY(Math.PI/2),
    new T.MeshBasicMaterial({map:shadow,transparent:true,depthWrite:false,opacity:.43}));
  shade.position.set(-2.494,1.673,-.015);
  shade.name='卷影';
  if(!pure)panel.add(shade);
  else {shadow.dispose();shade.material.dispose();shade.geometry.dispose();}
  const halo=new T.SpriteMaterial({
    map:canvasMap(128,128,(ctx,w,h)=>{
      const glow=ctx.createRadialGradient(64,64,0,64,64,64);
      for(const [f,color] of [[0,'#ffebadbf'],[.19,'#ffaf5060'],[.43,'#ff8a3027'],[1,'#ff812000']])glow.addColorStop(f,color);
      ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
    }),
    transparent:true,opacity:.34,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false
  });
  const lamp=panel.getObjectByName('宫灯');
  const glow=new T.Sprite(halo);
  glow.position.y=-.495;
  glow.scale.setScalar(.96);
  lamp.add(glow);
  const outer=lamp.clone();
  outer.position.x*=-1;
  panel.add(outer);
  for(const holder of [lamp,outer])holder.position.z=-half*(1-holder.position.x/radius);
  const pickables=[],artworks=[];
  // 先取下静态模板，再克隆活动部分。模板完整留给几何遮蔽烘焙。
  const fixed=panel.children.filter(o=>o.isMesh && o!==wall && o!==floor && o.castShadow && !o.morphTargetInfluences);
  panel.remove(...fixed);
  const bays=works.map((work,i)=>{
    const group=panel.clone(),angle=i*step;
    group.children[panel.children.indexOf(wall)].material=walls[i%walls.length];
    const dust=motes(i);
    group.add(dust);
    const art=pure?null:new T.Mesh(artGeo,painting(work,i,images[i].image));
    if(art){
      art.position.set(-2.366,1.71,0);
      art.castShadow=art.receiveShadow=true;
      group.add(art);
      artworks.push(art);
    }
    group.position.set(-radius*Math.cos(angle),0,-radius*Math.sin(angle));
    group.rotation.y=-angle;
    projectPaving(group.children[panel.children.indexOf(floor)],group,radius,step);
    group.traverse(o=>{if(o.isMesh && o.castShadow && o!==art)pickables.push(o)});
    world.add(group);
    const lamps=[outer,lamp].map(o=>group.children[panel.children.indexOf(o)]);
    return {number:i,group,art,lamps,dust};
  });
  panel.add(...fixed);
  instanceBays(fixed,bays,world,pickables,taper,radius);
  const earth=new T.Mesh(new T.RingGeometry(radius+2.42,57,100).rotateX(-Math.PI/2),
    new T.MeshStandardMaterial({color:0x52503a,roughness:1}));
  earth.position.y=-.449;
  earth.receiveShadow=true;
  earth.name='台基外地坪';
  world.add(earth);
  const pondMat=new T.MeshStandardMaterial({color:0x243e38,roughness:.24,metalness:0});
  mirror.attach(pondMat,true);
  const pond=new T.Mesh(new T.CircleGeometry((radius-2.5)/Math.cos(step/2)+.12,96).rotateX(-Math.PI/2),pondMat);
  pond.layers.set(1);
  pond.position.y=waterY;
  pond.receiveShadow=true;
  const bank=new T.Mesh(new T.CylinderGeometry((radius-2.5)/Math.cos(step/2),(radius-2.5)/Math.cos(step/2),.34,
    works.length,1,true,-Math.PI/2-step/2),new T.MeshStandardMaterial({color:0x574d40,side:T.DoubleSide}));
  bank.layers.set(1);bank.position.y=-.17;
  const leafImage=cleanMaple(maple.image);
  const garden=courtyard(radius-2.5,leafImage,pond.position.y);
  // 浮萍以池岸为界，在世界坐标下贴水，不跟随岛上的横向缩放。
  const weed=createDuckweed(radius-2.5,pond.position.y);
  world.add(sun,sky,pond,bank,garden,weed);
  const autumn=fallingMaples(world,garden,leafImage,radius-2.5,pond.position.y,mirror,step);
  const wind=createWind(bays,garden,step,autumn,(t,gust,dx,dz)=>{
    weed.userData.update(t,gust,dx,dz);
    updateSky(t);
  });
  function dispose(){
    const resources=new Set([environment]);
    world.traverse(obj=>{
      if(obj.isInstancedMesh)resources.add(obj);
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
  return {world,panel,wallMat,walls,floorMat,mirror,environment,atmosphere,bays,radius,step,pickables,artworks,wind,illuminate,dispose};
}
