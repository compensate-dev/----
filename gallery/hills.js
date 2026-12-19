import * as T from 'three';

// 廊外借景。按方位生成闭合的山脊，远近三层随行走产生视差。
export function hills(sunward){
  const {sin,cos,PI,floor}=Math, tau=2*PI;
  const positions=[],colors=[],indices=[];
  const warm=new T.Color('#ec9b76'),mist=new T.Color('#cf9790');
  function vertex(x,y,z,c){
    positions.push(x,y,z);
    colors.push(c.r,c.g,c.b);
    return positions.length/3-1;
  }
  function quad(a,b,c,d){indices.push(a,b,c,c,b,d)}
  function noise(t,n){
    const f=t*n,k=floor(f),u=f-k;
    const sample=i=>{const v=sin((i%n)*127.1+n*51.7)*43758.5453;return v-floor(v)-.5};
    return T.MathUtils.lerp(sample(k),sample(k+1),u*u*(3-2*u));
  }
  const bearing=-.87;
  let plinth=0;
  for(const [layer,r,base,stone] of [[0,74,17.1,0xaf8591],[1,62,13.7,0x927886],[2,51,9.3,0x775f70]]){
    const tint=new T.Color(stone);
    const ridge=t=>{
      const q=t+.21*layer+1;
      return base+3.8*noise(q,9)+3.1*noise(q,18)+1.46*noise(q,43)+
        .66*noise(q,117)+.33*noise(q,288)+.17*noise(q,719)+
        (layer===2?3.6*Math.exp(-16*(1-cos(t*tau-bearing))):0);
    };
    if(layer===2)plinth=ridge(bearing/tau+1)-.24;
    const segments=1536;
    for(let i=0;i<=segments;i++){
      const t=i/segments,a=tau*t,x=r*cos(a),z=r*sin(a),h=ridge(t);
      const side=(ridge(t+.0018)-ridge(t-.0018));
      const lit=Math.max(0,cos(a)*sunward.x+sin(a)*sunward.z);
      const shade=tint.clone().multiplyScalar(.95+.11*Math.tanh(side)+.1*noise(t,56));
      shade.lerp(warm,.57*lit**5);
      const low=shade.clone().lerp(mist,.79);
      const k=vertex(x,h,z,shade);
      vertex(x,h-2.7,z,shade.clone().lerp(low,.46));
      vertex(x,-1,z,low);
      if(i){quad(k-3,k-2,k,k+1);quad(k-2,k-1,k+1,k+2)}
    }
  }
  // 山腹上一座七级小塔。每级用八角截面收分，檐角翘起，窗洞借天色透亮。
  const centerX=51*cos(bearing),centerZ=51*sin(bearing);
  const dark=new T.Color(0x785964),glow=new T.Color(0xb57c6b);
  function ring(y,r,lift,color){
    const first=positions.length/3;
    for(let j=0;j<16;j++){
      const a=tau*j/16,c=j%2?Math.cos(PI/8):1;
      vertex(centerX+r*cos(a)*c,plinth+y+(j%2?0:lift),centerZ+r*sin(a)*c,
        color.clone().multiplyScalar(.94+.12*cos(a)));
    }
    return first;
  }
  function join(a,b,windows=false){
    for(let j=0;j<16;j++){
      const next=(j+1)%16;
      if(!windows)quad(a+j,a+next,b+j,b+next);
      else{
        const k=vertex(.64*positions[(a+j)*3]+.36*positions[(a+next)*3],
          positions[(a+j)*3+1],.64*positions[(a+j)*3+2]+.36*positions[(a+next)*3+2],dark);
        vertex(positions[k*3],positions[(b+j)*3+1],positions[k*3+2],dark);
        quad(a+j,k,b+j,k+1);
      }
    }
  }
  let y=-.45;
  for(let i=0;i<7;i++){
    const r=1.24-i*.088,h=i?1.08-i*.044:1.68;
    const a=ring(y,r*.64,0,dark),b=ring(y+h*.51,r*.64,0,glow);
    const c=ring(y+h*.79,r*.64,0,dark),d=ring(y+h*.79,r,.13,dark);
    const e=ring(y+h*.85,r,.14,glow),f=ring(y+h,r*.56,0,dark);
    join(a,b);join(b,c,true);join(c,d);join(d,e);join(e,f);
    y+=h;
  }
  join(ring(y,.45,0,dark),ring(y+.46,.105,0,dark));
  join(ring(y+.46,.105,0,dark),ring(y+1.45,.012,0,dark));
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(indices);
  const landscape=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog:false}));
  landscape.name='暮山与远塔';
  return landscape;
}
