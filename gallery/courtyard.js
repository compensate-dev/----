import * as T from 'three';
import {mapleBark} from './bark.js';
import {addRockery} from './rockery.js';
import {appendLotus} from './lotus.js';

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

  // 粗枝在分叉处鼓起，老干下段的纵棱顺着扭势探入板根。纵向 UV 按实际弧长铺开。
  function branch(path,base,tip,segments=6,sides=6){
    const curve=new T.CatmullRomCurve3(path);
    curve.arcLengthDivisions=Math.max(16,segments*3);
    const {normals,binormals}=curve.computeFrenetFrames(segments,false);
    const length=curve.getLength(),turns=Math.max(1,Math.round(base*spread*7));
    const bark=new T.Color(0xa39481),offset=path[0].y*.73+base*2.1;
    const start=wood.positions.length/3;
    const age=T.MathUtils.smoothstep(base,.045,.26);
    for(let i=0;i<=segments;i++){
      const t=i/segments,p=curve.getPointAt(t);
      const collar=1+.24*(1-T.MathUtils.smoothstep(t,0,.19))+.045*age*cos(17*t+offset);
      const r=collar*T.MathUtils.lerp(base,tip,t);
      for(let j=0;j<=sides;j++){
        const a=tau*j/sides;
        const ridge=.68*sin(7*a+2.8*t+offset)+.32*cos(11*a-3*t);
        const flute=age*(.063*sin(3*a+5*t)+.14*Math.max(0,cos(5*a-3*t))**3);
        const radius=r*(1+.085*ridge+flute);
        const point=p.clone().addScaledVector(normals[i],radius*cos(a))
          .addScaledVector(binormals[i],radius*sin(a));
        const wet=1-.36*Math.exp(-Math.max(0,point.y)*3);
        vertex(wood,point,bark.clone().multiplyScalar((.94+.18*ridge+flute)*wet));
        wood.uv.push(j/sides*turns+offset,t*length/1.36+offset);
        if(!i || !j)continue;
        const k=start+i*(sides+1)+j,l=k-sides-1;
        wood.indices.push(l-1,l,k-1,l,k,k-1);
      }
    }
    return curve;
  }

  // 一树双势：老干收向天际，副干沿水横出。大庭院只放长骨架，单片叶子不随池径放大。
  const growth=T.MathUtils.smoothstep(radius,4.2,11.5);
  const reachScale=1+.44*growth,rise=1+.55*growth;
  const growthPoint=(x,y,z)=>vec(x*reachScale,.12+(y-.12)*rise,z*reachScale);
  const trunk=[[0,.04,.08],[.1,.58,.39],[.09,1.05,.49],[-.16,1.56,.2],
    [-.17,1.97,-.28],[.24,2.67,-.51],[.67,3.31,-.41],[.6,3.97,-.79]].map(p=>growthPoint(...p));
  const bole=branch(trunk,.266*reachScale,.048,48,30);
  const arm=[trunk[2],growthPoint(-.14,1.48,.91),growthPoint(-.06,1.83,1.55),
    growthPoint(.43,2.47,1.76),growthPoint(.35,2.94,2.12)];
  branch(arm,.142*reachScale,.044,23,16);
  // 板根先沿石面隆起，再分成短趾没入石缝，避免一圈等长放射的圆管。
  for(let i=0;i<9;i++){
    const a=i*tau/9+range(-.17,.17),len=range(.91,1.48);
    const root=bole.getPointAt(range(.09,.17));
    const knee=vec(.62*cos(a),range(.34,.47),.15+.53*sin(a));
    const toe=vec(len*cos(a+.13),.045,.83*len*sin(a+.13));
    branch([root,knee,knee.clone().lerp(toe,.57).add(vec(.04,.055,-.06)),toe],range(.12,.18),.024,9,9);
    if(i%2===0)branch([knee,knee.clone().lerp(toe,.46),vec(1.26*cos(a-.23),.02,sin(a-.23))],.074,.012);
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
  // 支点、梢端、基径。低枝探水，中段横展，冠顶错开留出两道透光的天窗。
  const amber=new T.Color(1.39,3.1,1.05),red=new T.Color(.77,.56,.65);
  for(const [root,x,y,z,base] of [
    [arm[1],-.83,1.91,2.51,.089],[arm[2],.34,1.74,2.75,.076],
    [arm[2],1.69,2.19,1.64,.081],[arm[3],1.55,2.84,.93,.062],
    [arm[4],-.57,2.97,2.53,.043],[arm[4],.89,3.17,2.07,.036],
    [trunk[3],-1.88,2.36,.86,.104],[trunk[3],-1.72,2.17,-1.18,.092],
    [trunk[4],.23,2.29,-2.6,.111],[trunk[4],1.91,2.66,-1.26,.096],
    [trunk[5],-1.22,3.46,-1.68,.079],[trunk[5],.62,3.12,-2.35,.071],
    [trunk[5],-1.31,3.28,.39,.074],[trunk[6],2.09,3.38,-.03,.059],
    [trunk[6],1.12,3.86,1.22,.063],[trunk[6],-.38,3.93,.64,.056],
    [trunk[7],.83,4.37,-.97,.043],[trunk[7],1.55,3.98,-1.4,.039],
    [trunk[7],-.24,4.19,-1.11,.038]
  ]){
    const tip=growthPoint(x,y,z),heading=Math.atan2(tip.z-root.z,tip.x-root.x);
    const elbow=root.clone().lerp(tip,.44).add(vec(range(-.19,.19),range(.09,.39),range(-.22,.22)));
    const wrist=elbow.clone().lerp(tip,.66).add(vec(.12,-.115,-.09));
    const limb=branch([root,elbow,wrist,tip],base*reachScale,.019,13,10);
    const autumn=range(0,.58)+.23*T.MathUtils.smoothstep(y,2.2,4.4);
    for(let i=0;i<8;i++){
      // 两列互生的旁枝沿弧长错开。最外层压低，内侧新梢迎光向上。
      const f=i/7,b=limb.getPointAt(.43+.57*f);
      const a=heading+(i%2?1:-1)*(1.66-1.46*f)+range(-.29,.29);
      const reach=range(.54,.94)*(1+.23*growth);
      const droop=f*f*(y<3?.52:.24);
      const end=b.clone().add(vec(cos(a)*reach,range(-.09,.41)-droop,sin(a)*reach));
      const fork=b.clone().lerp(end,.58).add(vec(.055,range(.1,.25),-.05));
      branch([b,fork,end],.025,.005,4,5);
      const color=red.clone().lerp(amber,Math.min(1,autumn+random()**3*.45));
      for(const side of [-1,1]){
        const dir=a+side*range(.48,1.12);
        const base=side<0?fork:end;
        const bud=base.clone().add(vec(.34*cos(dir),range(-.18,.23)-droop*.4,.34*sin(dir)));
        const twig=branch([base,base.clone().lerp(bud,.48).add(vec(-.03,.058,.01)),bud],.01,.002,3,3);
        for(let n=0;n<12;n++){
          const t=n/11,theta=dir+(n%2?1:-1)*range(.22,1.74);
          const lift=range(-.65,1.18)-droop-.24*t;
          const tint=color.clone().multiplyScalar(range(.73,1.24)*(.79+.35*t));
          sprig(twig.getPointAt(t),theta-PI/2,lift,range(.33,.63),tint);
        }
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
  const maple=new T.MeshLambertMaterial({
    vertexColors:true,map:mapleAtlas(random,photo),side:T.DoubleSide,alphaTest:.33
  });
  // 薄叶背光透红，逆光时最明显。沿用直射光已算出的阴影，深处不再整片自发光。
  maple.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_lambert_pars_fragment>',`
      #include <lights_lambert_pars_fragment>
      void mapleLight(const in IncidentLight light, const in vec3 pos, const in vec3 n,
          const in vec3 view, const in vec3 coat, const in LambertMaterial leaf, inout ReflectedLight result){
        if(!light.visible)return;
        RE_Direct_Lambert(light,pos,n,view,coat,leaf,result);
        float back=max(0.,-dot(n,light.direction));
        float toward=max(0.,-dot(view,light.direction));
        vec3 pigment=leaf.diffuseColor+leaf.diffuseColor.r*vec3(0.,.13,.018);
        result.directDiffuse+=BRDF_Lambert(pigment)*light.color*back*(.31+.67*toward*toward);
      }
      #undef RE_Direct
      #define RE_Direct mapleLight
    `);
  };
  mesh('丹枫',leaves,maple);
  appendLotus(plants,radius,spread,waterY);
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
