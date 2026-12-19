import * as T from 'three';
import {mapleBark} from './bark.js';
import {addRockery} from './rockery.js';

const {sin,cos,PI}=Math;
const tau=2*PI;
const vec=(...args)=>new T.Vector3(...args);

// 原始 JPG 的浅色底会留在锯齿尖。先净边，再缩成枝簇，避免远景把浅色混进整片树冠。
export function cleanMaple(photo){
  const canvas=document.createElement('canvas');
  canvas.width=photo.width;canvas.height=photo.height;
  const ctx=canvas.getContext('2d');
  ctx.drawImage(photo,0,0);
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height),d=pixels.data;
  for(let i=0;i<d.length;i+=4){
    if(!d[i+3])continue;
    const red=d[i],green=d[i+1],blue=d[i+2];
    const chroma=red-Math.max(green,blue);
    const mask=Math.max(T.MathUtils.smoothstep(chroma,14,56),1-T.MathUtils.smoothstep(red,72,145));
    d[i+3]*=mask*T.MathUtils.smoothstep(d[i+3],38,190);
    d[i+1]=Math.min(green,red*.57);
    d[i+2]=Math.min(blue,red*.39);
  }
  ctx.putImageData(pixels,0,0);
  return canvas;
}

// 缩小采样时透明像素仍参与 RGB 平均。向透明区延展叶色，保留独立的透明度通道。
export function foliageMap(canvas){
  const {width,height}=canvas;
  const {data}=canvas.getContext('2d').getImageData(0,0,width,height);
  for(let i=0;i<data.length;i+=4){
    if(data[i+3]===0){data[i]=124;data[i+1]=36;data[i+2]=15;}
  }
  const map=new T.DataTexture(new Uint8Array(data.buffer),width,height);
  map.flipY=true;
  map.colorSpace=T.SRGBColorSpace;
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.anisotropy=4;
  map.generateMipmaps=map.needsUpdate=true;
  return map;
}

// 两张照片已去底、调正叶柄方向。细枝和叶片只合成一次，四格各有疏密、宽窄之别。
function mapleAtlas(random,photo){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=1024;
  const ctx=canvas.getContext('2d');
  ctx.imageSmoothingQuality='high';
  ctx.scale(2,2);
  for(let cell=0;cell<4;cell++){
    ctx.save();
    ctx.translate(128+256*(cell%2),228+256*Math.floor(cell/2));
    const blades=[];
    function spray(x,y,angle,len,depth){
      const u=x+sin(angle)*len,v=y-cos(angle)*len;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);
      ctx.strokeStyle='#79452b';ctx.lineWidth=depth*.72+.85;ctx.stroke();
      if(depth===0){
        for(const sign of [-1,1]){
          if(random()<.06*cell)continue;
          blades.push([u,v,angle+sign*(.25+random()*.68),53+random()*25]);
        }
        return;
      }
      for(const sign of [-1,0,1]){
        const spread=sign*(.51+random()*.44);
        spray(u-sign*sign*(u-x)*.28,v-sign*sign*(v-y)*.28,angle+spread+random()*.32-.16,
          len*(.54+random()*.16),depth-1);
      }
    }
    spray(0,0,0,59,2);
    for(const [x,y,angle,size] of blades){
      const leaf=random()<(cell%2?.68:.32)?1:0;
      const length=Math.max(0,Math.min(size,122-Math.abs(x),y+222));
      ctx.save();ctx.translate(x,y);ctx.rotate(angle);
      ctx.scale(.72+random()*.38,1);
      ctx.drawImage(photo,leaf*512,0,512,512,-length*.47,-length*.968,length,length);
      ctx.restore();
    }
    ctx.restore();
  }
  return foliageMap(canvas);
}

export function courtyard(radius,photo,waterY) {
  const island=new T.Group();
  island.name='枫汀';
  const spread=T.MathUtils.clamp(radius/5,.94,1.35);
  // 固定种子，镜头往返和切换视图不会换树形。
  let seed=937;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const range=(a,b)=>a+(b-a)*random();
  const batch=()=>({positions:[],colors:[],indices:[],uv:[]});
  const stone=batch(),wood=batch(),leaves=batch(),plants=batch();
  function vertex(b,p,c){
    b.positions.push(p.x,p.y,p.z);
    b.colors.push(c.r,c.g,c.b);
    return b.positions.length/3-1;
  }
  function mesh(name,b,material,casts=true){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(b.positions,3));
    g.setAttribute('color',new T.Float32BufferAttribute(b.colors,3));
    if(b.uv.length)g.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2));
    g.setIndex(b.indices);
    g.computeVertexNormals();
    const object=new T.Mesh(g,material);
    object.name=name;
    object.castShadow=casts;
    object.receiveShadow=true;
    island.add(object);
  }

  // 湖石有共用的层理和湿润的深色水线，顶面略生青苔。
  const rocks=[0,1,2].map(n=>new T.IcosahedronGeometry(1,n));
  function rock(x,y,z,w,h,d,detail=1){
    const {position,uv}=rocks[detail].attributes;
    const tint=new T.Color(0x797269).multiplyScalar(range(.65,1.1));
    const moss=new T.Color(0x6c703b);
    const offset=range(0,7);
    for(let i=0;i<position.count;i++){
      const p=vec().fromBufferAttribute(position,i);
      const grain=sin(p.x*8+offset)*cos(p.y*14+p.z*5);
      const taper=1+grain*.12+.1*sin(5*p.z+offset);
      const point=vec(x+w*(p.x*taper+.17*p.y),y+h*(p.y+grain*.09),z+d*p.z*taper);
      const color=tint.clone().lerp(moss,T.MathUtils.smoothstep(p.y+grain*.3,.48,.88))
        .multiplyScalar((.86+grain*.18)*(.34+.66*T.MathUtils.smoothstep(point.y,-.14,.16)));
      stone.indices.push(vertex(stone,point,color));
      // 沿用二十面体的球面展开，按石块大小控制岩纹尺度，湿痕仍由顶点色表现。
      const repeats=2*Math.max(1,Math.round((w+d)*1.15));
      stone.uv.push(uv.getX(i)*repeats+offset,uv.getY(i)*Math.max(.42,2.5*h)+offset*.31);
    }
  }
  rock(0,-.2,0,1.52,.52,1.18,2);
  rock(.73,.24,.57,.45,.8,.43,2);
  rock(.47,.16,.89,.36,.48,.25,2);
  rock(-.58,.07,-.45,.52,.5,.35,2);
  for(let i=0;i<34;i++){
    const a=range(0,tau),r=range(.86,1.68),s=range(.09,.43);
    rock(cos(a)*r,-.15,sin(a)*r*.83,s,s*range(.58,1.48),s*range(.62,1.3),i<12?1:0);
  }
  rocks.forEach(g=>g.dispose());

  function branch(path,base,tip,segments=6,sides=6){
    const curve=new T.CatmullRomCurve3(path);
    const {normals,binormals}=curve.computeFrenetFrames(segments,false);
    const length=curve.getLength(),turns=Math.max(1,Math.round(base*9));
    const bark=new T.Color(0xa39481),offset=path[0].y*.73+base*2.1;
    const start=wood.positions.length/3;
    for(let i=0;i<=segments;i++){
      const t=i/segments,p=curve.getPointAt(t);
      const r=T.MathUtils.lerp(base,tip,t);
      // 纹路沿枝条弧长生长。圆周接缝重复首点，让 U 从 0 走到整数而不折返。
      for(let j=0;j<=sides;j++){
        const a=tau*j/sides;
        const ridge=.68*sin(7*a+1.7*t)+.32*cos(11*a-3*t);
        const point=p.clone().addScaledVector(normals[i],r*cos(a)*(1+.09*ridge))
          .addScaledVector(binormals[i],r*sin(a)*(1+.09*ridge));
        const wet=1-.36*Math.exp(-Math.max(0,point.y)*3);
        vertex(wood,point,bark.clone().multiplyScalar((.94+.18*ridge)*wet));
        wood.uv.push(j/sides*turns+offset,t*length/1.36+offset);
        if(!i || !j)continue;
        const k=start+i*(sides+1)+j,l=k-sides-1;
        wood.indices.push(l-1,l,k-1,l,k,k-1);
      }
    }
  }

  // 主干先向水边探出，再回身分杈；留出几处透景的空隙。
  // 池面随展位增大。只延长骨枝与树干，叶片、树皮纹理和水岸石块仍按原尺寸绘制。
  const growth=T.MathUtils.smoothstep(radius,4.2,11.5);
  const reachScale=1+.38*growth,rise=1+.54*growth;
  const growthPoint=(x,y,z)=>vec(x*reachScale,.12+(y-.12)*rise,z*reachScale);
  const trunk=[[0,.12,.08],[.12,.65,.51],[.08,1.11,.56],[-.14,1.65,.19],
    [.02,2.02,-.27],[.21,2.69,-.46],[.65,3.3,-.22],[.75,3.95,-.31]].map(p=>growthPoint(...p));
  branch(trunk,.236*reachScale,.056,46,26);
  for(let i=0;i<8;i++){
    const a=i*tau/8;
    branch([trunk[1],vec(.38*cos(a),.27,.2+.39*sin(a)),vec(.98*cos(a),.06,.96*sin(a))],.13,.015);
  }
  function sprig(origin,angle,lift,size,tint){
    const u=vec(cos(angle),0,sin(angle)).multiplyScalar(size*.48);
    const v=vec(-sin(angle)*cos(lift),sin(lift),cos(angle)*cos(lift)).multiplyScalar(size);
    const cell=Math.floor(random()*4);
    const k=leaves.positions.length/3;
    for(const [s,t] of [[0,0],[1,0],[1,1],[0,1]]){
      vertex(leaves,origin.clone().addScaledVector(u,s*2-1).addScaledVector(v,t-.11),
        tint.clone().multiplyScalar(t?.97:.52));
      leaves.uv.push((cell%2+s)/2,(Math.floor(cell/2)+t)/2);
    }
    leaves.indices.push(k,k+1,k+2,k,k+2,k+3);
  }
  // 照片本身已有朱红色，顶点仅调叶背的暖度与枝丛深浅。
  const amber=new T.Color(1.18,1.95,1.04),red=new T.Color(.92,.78,.71);
  // 每根骨枝末端长出侧梢和下垂的叶簇，绕行时各层自然错开。
  for(const [joint,x,y,z] of [
    [2,-.54,1.85,2.08],[2,1.42,2.14,1.37],[3,-1.66,2.18,-.72],
    [3,-.3,2.12,-2.23],[4,1.71,2.7,-1.21],[4,-1.06,2.88,1.42],
    [5,-1.16,3.25,-1.32],[5,.14,3.18,-1.87],[5,1.65,3.41,.84],
    [6,-.54,3.83,.37],[6,.68,3.74,1.41],[7,.75,4.24,-.45],
    [3,-1.82,2.35,.66],[4,.63,2.81,1.95],[5,1.93,3.09,-.32],
    [6,.06,3.79,-1.32],[6,-1.32,3.49,.07],[7,1.34,4.03,.35]
  ]){
    const root=trunk[joint],tip=growthPoint(x,y,z);
    const elbow=root.clone().lerp(tip,.52).add(vec(range(-.21,.21),.25,range(-.24,.24)));
    const wrist=elbow.clone().lerp(tip,.68).add(vec(.09,-.07,-.07));
    branch([root,elbow,wrist,tip],(.108-joint*.009)*reachScale,.018,14,12);
    for(let i=0;i<8;i++){
      const a=i*tau/8+range(-.3,.3);
      const b=i%3?tip:wrist;
      const reach=range(.46,.95)*(1+.25*growth);
      const end=b.clone().add(vec(cos(a)*reach,range(-.21,.39),sin(a)*reach));
      const fork=b.clone().lerp(end,.6).add(vec(.05,.21,-.06));
      branch([b,fork,end],.024,.004,4,4);
      const color=red.clone().lerp(amber,random()**2*.75+.035*y);
      for(let n=0;n<25;n++){
        const theta=range(0,tau),s=range(.05,.4);
        const p=fork.clone().lerp(end,random()).add(vec(s*cos(theta),range(-.13,.18),s*sin(theta)));
        sprig(p,theta,range(-1.04,1.25),range(.33,.64),color.clone().multiplyScalar(range(.68,1.3)));
      }
    }
  }

  // 水际的菖蒲与零星残荷。
  for(let i=0;i<50;i++){
    const a=range(0,tau),r=range(.93,1.52);
    const center=vec(cos(a)*r,-.11,sin(a)*r*.78);
    const tint=new T.Color(0x899146).multiplyScalar(range(.6,1.18));
    for(let j=0;j<14;j++){
      const theta=range(0,tau),h=range(.27,.63);
      const p=center.clone().add(vec(range(-.055,.055),0,range(-.055,.055)));
      const u=vec(sin(theta),0,-cos(theta)),v=vec(cos(theta),0,sin(theta));
      const k=plants.positions.length/3;
      for(const [w,y,d] of [[-.012,0,0],[.012,0,0],[-.009,.66,.13],[.009,.66,.13],[0,.85,.52]]){
        const point=p.clone().addScaledVector(u,w).addScaledVector(v,d*h);
        point.y+=h*y;
        vertex(plants,point,tint.clone().multiplyScalar(.14+y));
      }
      plants.indices.push(k,k+1,k+2,k+2,k+1,k+3,k+2,k+3,k+4);
    }
  }
  mesh('苔石',stone,new T.MeshStandardMaterial({vertexColors:true,roughness:.84}));
  mesh('枫干',wood,mapleBark());
  const atlas=mapleAtlas(random,photo);
  mesh('丹枫',leaves,new T.MeshLambertMaterial({
    vertexColors:true,map:atlas,side:T.DoubleSide,alphaTest:.33,
    emissiveMap:atlas,emissive:0x943d1d,emissiveIntensity:.38
  }));
  // 枯梗从水下长出，弯折处接卷叶或莲房。与菖蒲合批，沿用同一风场。
  const put=(p,c)=>vertex(plants,p,c);
  const face=(a,b,c,d)=>plants.indices.push(a,b,c,c,b,d);
  function stalk(base,tip,lean,pod){
    const tint=new T.Color(0x906034).multiplyScalar(range(.64,1.18));
    const bend=base.clone().lerp(tip,.71).addScaledVector(lean,.14);
    const end=pod?tip.clone().addScaledVector(lean,.085).add(vec(0,-.046,0)):tip;
    const rings=[[base,.012],[bend,.009],[tip,.007]];
    if(pod)rings.push([end,.041],[end.clone().addScaledVector(lean,.055).add(vec(0,-.02,0)),.068]);
    const side=vec(-lean.z,0,lean.x);
    const start=plants.positions.length/3;
    for(let i=0;i<rings.length;i++){
      const [p,r]=rings[i];
      const axis=i<3?lean:vec(0,1,0);
      for(let j=0;j<7;j++){
        const a=tau*j/7;
        put(p.clone().addScaledVector(side,r*cos(a)).addScaledVector(axis,r*sin(a)),
          tint.clone().multiplyScalar(i===0?.32:i===4?1.5:.92));
        const k=start+i*7+j,next=start+i*7+(j+1)%7;
        if(i)face(k-7,next-7,k,next);
      }
    }
    if(pod){
      const center=put(rings[4][0],new T.Color(0x3b2719));
      for(let j=0;j<7;j++)plants.indices.push(center,start+28+j,start+28+(j+1)%7);
    }
  }
  function lotus(x,z,kind){
    const angle=range(0,tau),lean=vec(cos(angle),0,sin(angle));
    const floating=kind===0;
    const p=vec(x,waterY+(floating?.019:range(.34,.89)),z);
    if(!floating)stalk(vec(x,waterY-.075,z).addScaledVector(lean,-.23),p,lean,kind===2);
    if(kind===2)return;
    const radius=range(.17,.33),phase=range(0,tau);
    const tone=new T.Color(floating?0x717740:random()<.5?0x936333:0xa98a4a);
    const mid=put(p,tone.clone().multiplyScalar(.42));
    const segments=24;
    for(let j=0;j<=segments;j++){
      const a=angle+j*(tau-(floating?.14:.46))/segments;
      const ripple=sin(5*a+phase)+.5*cos(9*a);
      // 缺口顺叶脉向内撕开，立叶边缘干枯下垂，浮叶在水线之上起伏。
      const torn=!floating && random()<.17;
      const size=radius*(torn?range(.47,.68):1+.055*ripple);
      for(const f of [.46,1]){
        const h=floating?.009*(1+ripple*.53):radius*(.47*cos(a-angle)*f+.46*f-.82*f*f*f+.15*f*ripple);
        const point=p.clone().add(vec(f*size*cos(a),h,f*size*sin(a)));
        const k=put(point,tone.clone().multiplyScalar((j%2?.87:1.15)*(f===1?.76:1)));
        if(!j)continue;
        if(f<1)plants.indices.push(mid,k,k-2);
        else face(k-3,k-1,k-2,k);
      }
    }
  }
  // 不等距分汀，给枫影与廊窗倒影留出大片开水。
  for(const [angle,dist,count] of [[2.55,.63,14],[3.38,.56,9],[-1.64,.72,11],[.72,.48,9],[1.44,.76,6]]){
    for(let i=0;i<count;i++){
      const a=angle+range(-.21,.21),r=radius/spread*(dist+range(-.095,.095));
      lotus(cos(a)*r,sin(a)*r,i%6===1?2:i%3===0?1:0);
    }
  }
  mesh('菖蒲与残荷',plants,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
  island.scale.set(spread,1,spread);
  addRockery(island,radius,waterY);
  return island;
}

// 枝干、叶柄共用空间风场。以初始坐标为基准，长时间漫游也不会累积形变。
export function createGardenMotion(island){
  const layers=['枫干','丹枫','菖蒲与残荷'].map((name,index)=>{
    const geometry=island.getObjectByName(name).geometry;
    const pos=geometry.attributes.position.setUsage(T.DynamicDrawUsage);
    const rest=pos.array.slice(),stride=index===1?12:3;
    const bend=new Float32Array(rest.length/stride);
    const phase=new Float32Array(bend.length);
    for(let i=0,k=0;i<rest.length;i+=stride,k++){
      // 每张叶簇卡片的下缘中心是柄，四角跟随同一段细枝。
      const x=stride===12?(rest[i]+rest[i+3])*.5:rest[i];
      const y=stride===12?(rest[i+1]+rest[i+4])*.5:rest[i+1];
      const z=stride===12?(rest[i+2]+rest[i+5])*.5:rest[i+2];
      phase[k]=1.4*x-.93*z+.72*y;
      bend[k]=index===2?.062*T.MathUtils.smoothstep(y,-.1,.44):
        .085*T.MathUtils.smoothstep(y+.54*Math.hypot(x,z),1,6.4);
    }
    geometry.computeBoundingSphere();
    geometry.boundingSphere.radius+=.2;
    return {pos,rest,stride,bend,phase};
  });
  return (time,gust,dx,dz)=>{
    for(const {pos,rest,stride,bend,phase} of layers){
      const out=pos.array;
      for(let i=0,k=0;i<rest.length;i+=stride,k++){
        if(!bend[k])continue;
        const p=phase[k],strength=gust*bend[k];
        const sway=strength*(.62+.55*sin(2.35*time-p)+.23*sin(3.87*time-1.6*p));
        const flutter=stride===12?gust*(.028*sin(6.2*time-p*2)+.016*sin(9.4*time+k*2.4)):0;
        for(let j=i;j<i+stride;j+=3){
          const tip=j-i>=6?flutter:0;
          out[j]=rest[j]+dx*(sway+tip);
          out[j+1]=rest[j+1]-.12*sway+.5*tip;
          out[j+2]=rest[j+2]+dz*(sway+tip);
        }
      }
      pos.needsUpdate=true;
    }
  };
}
