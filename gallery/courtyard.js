import * as T from 'three';
import {mapleBark} from './bark.js';
import {addRockery} from './rockery.js';
import {appendLotus,createLotusMotion} from './lotus.js';
import {lotusVeins} from './lotus-veins.js';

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
      const collar=1+.24*(1-T.MathUtils.smoothstep(t,0,.19))+.052*age*cos(17*t+offset);
      const r=collar*T.MathUtils.lerp(base,tip,t);
      for(let j=0;j<=sides;j++){
        const a=tau*j/sides;
        const ridge=.68*sin(7*a+2.8*t+offset)+.32*cos(11*a-3*t);
        // 主干的筋槽延续到根颈，背阴凹沟压暗，避免粗干像一根均匀弯管。
        const flute=age*(.09*sin(3*a+5*t)+.19*Math.max(0,cos(5*a-3*t))**3
          -.095*Math.max(0,sin(4*a+3.6*t))**6);
        const radius=r*(1+.085*ridge+flute);
        const point=p.clone().addScaledVector(normals[i],radius*cos(a))
          .addScaledVector(binormals[i],radius*sin(a));
        const wet=1-.36*Math.exp(-Math.max(0,point.y)*3);
        vertex(wood,point,bark.clone().multiplyScalar((.94+.18*ridge+1.34*flute)*wet));
        wood.uv.push(j/sides*turns+offset,t*length/1.36+offset);
        if(!i || !j)continue;
        const k=start+i*(sides+1)+j,l=k-sides-1;
        wood.indices.push(l-1,l,k-1,l,k,k-1);
      }
    }
    return curve;
  }

  // 老干回身向天，副干沿水横出，低处的长臂承托外沿垂枝。仅延伸骨架，不放大单叶。
  const growth=T.MathUtils.smoothstep(radius,4.2,11.5);
  const reachScale=1+.57*growth,rise=1+.67*growth;
  const growthPoint=(x,y,z)=>vec(x*reachScale,.12+(y-.12)*rise,z*reachScale);
  const trunk=[[0,.04,.05],[.13,.55,.38],[.06,1.04,.48],[-.22,1.55,.21],
    [-.22,2.04,-.36],[.17,2.65,-.57],[.36,3.36,-.38],[-.03,4.06,-.63]].map(p=>growthPoint(...p));
  const bole=branch(trunk,.316*reachScale,.069,54,36);
  const arm=[trunk[2],growthPoint(-.14,1.48,.92),growthPoint(-.14,1.75,1.61),
    growthPoint(.29,2.32,1.94),growthPoint(.2,2.98,2.37)];
  branch(arm,.174*reachScale,.059,28,20);
  const wing=[trunk[3],growthPoint(-.51,1.87,-.55),growthPoint(-.8,2.09,-1.37),
    growthPoint(-.65,2.04,-1.98),growthPoint(-.93,2.25,-2.44)];
  branch(wing,.132*reachScale,.049,24,16);
  // 板根先沿石面隆起，再分成短趾没入石缝，避免一圈等长放射的圆管。
  for(let i=0;i<9;i++){
    const a=i*tau/9+range(-.17,.17),len=range(.91,1.48);
    const root=bole.getPointAt(range(.12,.2));
    const knee=vec(.72*cos(a),range(.32,.52),.17+.62*sin(a));
    const toe=vec(len*cos(a+.13),-.09,.83*len*sin(a+.13));
    branch([root,knee,knee.clone().lerp(toe,.57).add(vec(.04,.085,-.06)),toe],range(.15,.225),.02,12,11);
    if(i%2===0)branch([knee,knee.clone().lerp(toe,.46),vec(1.26*cos(a-.23),.02,sin(a-.23))],.074,.012);
  }
  function sprig(origin,angle,lift,size,tint){
    const u=vec(cos(angle),0,sin(angle)).multiplyScalar(size*.48);
    const v=vec(-sin(angle)*cos(lift),sin(lift),cos(angle)*cos(lift)).multiplyScalar(size);
    const cell=Math.floor(random()*4);
    const k=leaves.positions.length/3;
    // Fold the maple blade around a raised centre ridge. The broken outline
    // reads as a pointed leaf in close shots while remaining a tiny mesh.
    const points=[
      [0,-.11,0],[-1,.18,0],[-.5,.69,0],[0,1.01,0],
      [.5,.69,0],[1,.18,0],[0,.55,.075]
    ];
    const uv=[
      [.5,0],[0,.22],[.24,.68],[.5,1],[.76,.68],[1,.22],[.5,.55]
    ];
    const normal=u.clone().cross(v).normalize();
    for(let i=0;i<points.length;i++){
      const [sx,sy,sz]=points[i];
      const p=origin.clone().addScaledVector(u,sx).addScaledVector(v,sy-.11)
        .addScaledVector(normal,sz*size);
      vertex(leaves,p,tint.clone().multiplyScalar(i===6?1.08:(i===0?.52:.97)));
      leaves.uv.push((cell%2+uv[i][0])/2,(Math.floor(cell/2)+uv[i][1])/2);
    }
    leaves.indices.push(
      k,k+6,k+1, k+1,k+6,k+2, k+2,k+6,k+3,
      k+3,k+6,k+4, k+4,k+6,k+5, k+5,k+6,k
    );
  }
  // 支点、梢端、基径、末梢下垂量。下层疏而长，主冠分成三叠，斜阳从枝层间漏下。
  const amber=new T.Color(1.74,3.55,.85),red=new T.Color(.88,.39,.53);
  for(const [root,x,y,z,base,fall=.31] of [
    [arm[1],-1.1,2.06,2.56,.098,.66],[arm[2],-.27,1.84,3.22,.081,.92],
    [arm[2],1.86,2.14,2.07,.088,.49],[arm[3],2.32,2.71,1.33,.068],
    [arm[3],1.49,2.57,2.88,.06,.64],[arm[4],-.91,3.08,2.74,.052,.54],
    [arm[4],.86,3.31,2.23,.047],[arm[4],-.54,3.46,1.59,.036],
    [wing[1],-2.49,2.13,-.84,.095,.58],[wing[2],-1.97,2.52,-1.81,.071,.38],
    [wing[3],.49,2.28,-2.84,.071,.52],[wing[4],-1.27,2.07,-2.96,.044,.82],
    [wing[4],-.51,2.65,-2.94,.038,.48],
    [trunk[3],-2.76,2.48,.76,.113,.47],[trunk[4],2.72,2.35,-.89,.116,.56],
    [trunk[4],1.89,2.96,-2.07,.099,.42],[trunk[5],-1.48,3.39,-1.98,.094],
    [trunk[5],.76,3.28,-2.41,.085,.48],[trunk[5],-1.93,3.18,.22,.081],
    [trunk[5],2.27,3.13,.24,.083],[trunk[6],1.61,3.64,-.86,.067],
    [trunk[6],.68,3.82,1.22,.066],[trunk[6],-.79,3.99,.95,.063],
    [trunk[6],-.51,3.88,-1.77,.054,.4],
    [trunk[7],.19,4.71,-.4,.048,.16],[trunk[7],.83,4.21,-1.03,.047],
    [trunk[7],-.98,4.37,-.69,.045,.26],[trunk[7],-.18,4.48,.42,.039,.19]
  ]){
    const tip=growthPoint(x,y,z),heading=Math.atan2(tip.z-root.z,tip.x-root.x);
    const elbow=root.clone().lerp(tip,.41).add(vec(range(-.25,.25),range(.12,.43),range(-.27,.27)));
    const wrist=elbow.clone().lerp(tip,.66).add(vec(.14,fall*.49-.19,-.12));
    const limb=branch([root,elbow,wrist,tip],base*reachScale,.017,12,base>.07?11:8);
    const autumn=range(.01,.41)+.21*T.MathUtils.smoothstep(y,2.2,4.4);
    const forks=base>.082?10:base>.052?8:6;
    for(let i=0;i<forks;i++){
      // 越靠枝端越向外披垂，外轮廓的嫩梢略呈金红，内膛保留绛色。
      const f=i/(forks-1),b=limb.getPointAt(.39+.61*f);
      const a=heading+(i%2?1:-1)*(1.66-1.46*f)+range(-.29,.29);
      const reach=range(.61,1.04)*(1+.25*growth)*(y>4?.78:1);
      const droop=f*f*fall;
      const end=b.clone().add(vec(cos(a)*reach,range(-.12,.44)-droop,sin(a)*reach));
      const fork=b.clone().lerp(end,.58).add(vec(.055,range(.1,.27)+.17*droop,-.05));
      branch([b,fork,end],.025,.005,4,5);
      const color=red.clone().lerp(amber,Math.min(1,autumn+.18*f+random()**3*.34));
      for(const side of [-1,1]){
        const dir=a+side*range(.48,1.12);
        const base=side<0?fork:end;
        const bud=base.clone().add(vec(.41*cos(dir),range(-.22,.27)-droop*.46,.41*sin(dir)));
        const twig=branch([base,base.clone().lerp(bud,.48).add(vec(-.03,.058,.01)),bud],.01,.002,3,3);
        const sprays=9+Math.floor(random()*5);
        for(let n=0;n<sprays;n++){
          const t=n/(sprays-1),theta=dir+(n%2?1:-1)*range(.22,1.74);
          const lift=range(-.65,1.18)-droop-.24*t;
          const tint=color.clone().multiplyScalar(range(.71,1.27)*(.72+.47*t));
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
  island.userData.lotus=appendLotus(plants,radius,spread,waterY);
  mesh('菖蒲与残荷',plants,new T.MeshLambertMaterial({map:lotusVeins(),vertexColors:true,side:T.DoubleSide}));
  island.scale.set(spread,1,spread);
  addRockery(island,radius,waterY);
  return island;
}

// 枝干、叶柄共用空间风场。以初始坐标为基准，长时间漫游也不会累积形变。
export function createGardenMotion(island,dx,dz){
  const layers=['枫干','丹枫','菖蒲与残荷'].map((name,index)=>{
    const geometry=island.getObjectByName(name).geometry;
    const pos=geometry.attributes.position.setUsage(T.DynamicDrawUsage);
    const rest=pos.array.slice(),stride=index===1?21:3;
    const lotus=index===2?island.userData.lotus:null;
    const moveLotus=lotus && createLotusMotion(lotus,geometry,rest,island.scale.x,dx,dz);
    const end=(lotus?.stems[0]?.start ?? pos.count)*3;
    const bend=new Float32Array(end/stride);
    const phase=new Float32Array(bend.length);
    for(let i=0,k=0;i<end;i+=stride,k++){
      // 每片叶的基点跟随同一段细枝，叶尖和两侧尖角有不同的风摆幅度。
      const x=rest[i];
      const y=rest[i+1];
      const z=rest[i+2];
      // 按真实距离算风吹过树冠的时差。高枝先动，枝下缓一拍，叶柄与邻近木梢同相。
      const along=x*island.scale.x*dx+z*island.scale.z*dz;
      phase[k]=along*.21-.057*y+.13*sin(.87*z+.51*x);
      bend[k]=index===2?.062*T.MathUtils.smoothstep(y,-.1,.44):
        .113*T.MathUtils.smoothstep(y+.87*Math.hypot(x,z),1.55,7.9);
    }
    geometry.computeBoundingSphere();
    geometry.boundingSphere.radius+=lotus?.68:.32;
    return {pos,rest,stride,bend,phase,end,moveLotus};
  });
  return (time,gust)=>{
    for(const {pos,rest,stride,bend,phase,end,moveLotus} of layers){
      const out=pos.array;
      moveLotus?.(time,gust);
      for(let i=0,k=0;i<end;i+=stride,k++){
        if(!bend[k])continue;
        const local=time-phase[k],strength=gust*bend[k];
        const sway=strength*(.63+.51*sin(2.14*local)+.23*sin(3.87*local));
        const flutter=stride===21?gust*(.036*sin(6.2*local)+.017*sin(9.4*local+k*2.4)):0;
        for(let j=i;j<i+stride;j+=3){
          const leafVertex=(j-i)/3;
          const tip=stride===21?flutter*[0,.34,.72,1,.72,.34,.68][leafVertex]:0;
          out[j]=rest[j]+dx*(sway+tip);
          out[j+1]=rest[j+1]-.12*sway+.5*tip;
          out[j+2]=rest[j+2]+dz*(sway+tip);
        }
      }
      pos.needsUpdate=true;
    }
  };
}
