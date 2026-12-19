import * as T from 'three';

const {sin,cos,PI}=Math;
const tau=2*PI;
const vec=(...args)=>new T.Vector3(...args);

// 一张图集收四种疏密不同的细梢。叶缝也参与阴影测试。
function mapleAtlas(random) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=512;
  const ctx=canvas.getContext('2d');
  for(let cell=0;cell<4;cell++){
    ctx.save();
    ctx.translate(128+256*(cell%2),228+256*Math.floor(cell/2));
    const leaves=[];
    function spray(x,y,angle,len,depth) {
      const u=x+sin(angle)*len, v=y-cos(angle)*len;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);
      ctx.strokeStyle='#8c5a44';ctx.lineWidth=depth*.8+.7;ctx.stroke();
      if(!depth){
        for(let i=0;i<3;i++)leaves.push([u,v,angle+i-1,(14+random()*12)*(1-cell*.055)]);
        return;
      }
      for(const sign of [-1,0,1]){
        const spread=sign*(.48+random()*.45);
        spray(u-sign*sign*(u-x)*.28,v-sign*sign*(v-y)*.28,angle+spread+random()*.32-.16,
          len*(.53+random()*.16),depth-1);
      }
    }
    spray(0,0,0,54,3);
    for(const [x,y,angle,r] of leaves){
      ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(r,r);
      const light=.7+random()*.3;
      const g=ctx.createLinearGradient(0,0,0,-1);
      g.addColorStop(0,`rgb(${201*light},${138*light},114)`);
      g.addColorStop(1,`rgb(255,${193+random()*62},180)`);
      ctx.beginPath();ctx.moveTo(0,0);
      for(let k=-2;k<=2;k++){
        const a=k*.69, reach=1-.13*Math.abs(k);
        for(const [j,l] of [[-.34,.31],[-.19,.68],[-.1,.62],[0,1],[.1,.62],[.19,.68],[.34,.31]]){
          ctx.lineTo(sin(a+j)*l*reach,-cos(a+j)*l*reach);
        }
      }
      ctx.closePath();ctx.fillStyle=g;ctx.fill();
      ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(0,-.8);
      ctx.strokeStyle='#ffe8aa80';ctx.lineWidth=.035;ctx.stroke();ctx.restore();
    }
    ctx.restore();
  }
  const atlas=new T.CanvasTexture(canvas);
  atlas.colorSpace=T.SRGBColorSpace;
  return atlas;
}

export function courtyard(radius) {
  const island=new T.Group();
  island.name='枫汀';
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
    const {position}=rocks[detail].attributes;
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
    const bark=new T.Color(0x594235);
    const start=wood.positions.length/3;
    for(let i=0;i<=segments;i++){
      const t=i/segments,p=curve.getPointAt(t);
      const r=T.MathUtils.lerp(base,tip,t);
      for(let j=0;j<sides;j++){
        const a=tau*j/sides;
        const ridge=sin(j*17+i*.19);
        const point=p.clone().addScaledVector(normals[i],r*cos(a)*(1+.09*ridge))
          .addScaledVector(binormals[i],r*sin(a)*(1+.09*ridge));
        vertex(wood,point,bark.clone().multiplyScalar(.84+ridge*.23+random()*.17));
        if(!i)continue;
        const k=start+i*sides+j,l=start+i*sides+(j+1)%sides;
        wood.indices.push(k-sides,l-sides,k,l-sides,l,k);
      }
    }
  }

  // 主干先向水边探出，再回身分杈；留出几处透景的空隙。
  const trunk=[[0,.12,.08],[.12,.65,.51],[.08,1.11,.56],[-.14,1.65,.19],
    [.02,2.02,-.27],[.21,2.69,-.46],[.65,3.3,-.22],[.75,3.95,-.31]].map(p=>vec(...p));
  branch(trunk,.236,.043,27,13);
  for(let i=0;i<8;i++){
    const a=i*tau/8;
    branch([trunk[1],vec(.29*cos(a),.27,.15+.34*sin(a)),vec(.91*cos(a),.06,.9*sin(a))],.105,.015);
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
  const amber=new T.Color(0xffaa31),red=new T.Color(0xb02416);
  // 每根骨枝末端长出侧梢和下垂的叶簇，绕行时各层自然错开。
  for(const [joint,x,y,z] of [
    [2,-.54,1.85,2.08],[2,1.42,2.14,1.37],[3,-1.66,2.18,-.72],
    [3,-.3,2.12,-2.23],[4,1.71,2.7,-1.21],[4,-1.06,2.88,1.42],
    [5,-1.16,3.25,-1.32],[5,.14,3.18,-1.87],[5,1.65,3.41,.84],
    [6,-.54,3.83,.37],[6,.68,3.74,1.41],[7,.75,4.24,-.45]
  ]){
    const root=trunk[joint],tip=vec(x,y,z);
    const elbow=root.clone().lerp(tip,.52).add(vec(range(-.21,.21),.25,range(-.24,.24)));
    const wrist=elbow.clone().lerp(tip,.68).add(vec(.09,-.07,-.07));
    branch([root,elbow,wrist,tip],.108-joint*.009,.016,11,8);
    for(let i=0;i<8;i++){
      const a=i*tau/8+range(-.3,.3);
      const b=i%3?tip:wrist;
      const reach=range(.46,.95);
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
  for(let i=0;i<28;i++){
    const a=(i%3)*2+range(-.29,.29),r=range(1.67,Math.min(3.4,radius*.82));
    const p=vec(cos(a)*r,range(-.153,-.129),sin(a)*r);
    const tint=new T.Color(0x637047).multiplyScalar(range(.62,1.26));
    const k=vertex(plants,p,tint.clone().multiplyScalar(.61));
    const size=range(.08,.24);
    for(let j=0;j<=16;j++){
      const theta=a+j*(tau-.27)/16;
      const point=p.clone().add(vec(size*cos(theta),.015+.013*sin(theta*4),size*sin(theta)));
      vertex(plants,point,tint);
      if(j)plants.indices.push(k,k+j+1,k+j);
    }
  }
  mesh('苔石',stone,new T.MeshStandardMaterial({vertexColors:true,roughness:.84}));
  mesh('枫干',wood,new T.MeshStandardMaterial({vertexColors:true,roughness:.92}));
  mesh('丹枫',leaves,new T.MeshLambertMaterial({
    vertexColors:true,map:mapleAtlas(random),side:T.DoubleSide,alphaTest:.34,
    alphaToCoverage:true,emissive:0x3b0c03
  }));
  mesh('菖蒲与残荷',plants,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),false);
  const spread=T.MathUtils.clamp(radius/5,.94,1.35);
  island.scale.set(spread,1,spread);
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
        .065*T.MathUtils.smoothstep(y+.54*Math.hypot(x,z),1,4.6);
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
