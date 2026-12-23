import * as T from 'three';
import {windX,windZ,breeze} from './wind.js';

export const eaveDepth=3.22,eaveHeight=3.92;
const deckInset=eaveDepth-2.5;
const drift=.38,gustDrift=.24,dropDrift=.135;
// 积水记录整场雨。沿盛行风反推到檐口，低洼处可比瞬时落点再多汇一点水。
// 在世界坐标上求二十边形的内切距，使相邻开间的湿痕连续。
export function pavingRain(x,z,radius,step){
  const reach=eaveHeight*(drift+gustDrift*1.12+dropDrift*.58);
  const tx=x-windX*reach,tz=z-windZ*reach;
  const angle=Math.round(Math.atan2(tz,tx)/step)*step;
  const overhang=tx*Math.cos(angle)+tz*Math.sin(angle)-(radius-eaveDepth);
  return 1-T.MathUtils.smoothstep(overhang,-.65,1.65);
}

// 雨线和水纹用同一格点、时钟和落点。两重格网斜交，换一场雨滴时重新取样落点。
// 每个波圈都在本格内消退，水面只查当前两格，不需要逐滴搜索。
export const rainField=`
  uniform vec4 rainAir; // 时间、风力、主风向 X/Z
  uniform vec3 rainBounds; // 内檐半径、水面高度、每开间的圆心角
  const mat2 rainTurn=mat2(.8,.6,-.6,.8);
  vec3 rainHash(vec3 p){
    p=fract(p*vec3(.1031,.1030,.0973));
    p+=dot(p,p.yxz+33.33);
    return fract((p.xxy+p.yzz)*p.zyx);
  }
  float roofDistance(vec2 p){
    float a=atan(p.y,p.x+.00001),stepAngle=rainBounds.z;
    return length(p)*cos(a-stepAngle*floor(a/stepAngle+.5));
  }
  float spacing(float layer){return mix(.49,.64,layer);}
  vec3 rainClock(vec2 cell,float layer){
    vec3 seed=rainHash(vec3(cell,layer+7.));
    float beat=rainAir.x*(.72+.31*seed.x)+seed.y;
    return vec3(fract(beat),floor(beat),seed.z);
  }
  vec2 impact(vec2 cell,float layer,float serial){
    return .5+(rainHash(vec3(cell,serial+layer*39.)).xy-.5)*.45;
  }
  float slant(float weight){return ${drift}+${gustDrift}*rainAir.y+${dropDrift}*weight;}
  float impactHeight(vec2 landing){
    return roofDistance(landing)>=rainBounds.x+${deckInset.toFixed(3)} ? 0. : rainBounds.y;
  }
  float exposed(vec2 landing,float slope,float height){
    // 从落点沿斜雨反推到檐高：被瓦面截住的那一滴不能出现在檐下。
    vec2 top=landing-rainAir.zw*slope*(${eaveHeight}-height);
    // 池心远离檐口，不需要按每开间的多边形逐像素求角度。
    if(dot(top,top)<pow(rainBounds.x-.1,2.))return 1.;
    return 1.-smoothstep(rainBounds.x-.1,rainBounds.x,roofDistance(top));
  }`;

export const rainWaves=`
  ${rainField}
  vec3 rainRipple(vec2 world,float layer,float height,vec2 footprint){
    float size=spacing(layer);
    vec2 q=(layer<.5?world:rainTurn*world)/size;
    vec2 cell=floor(q);
    vec3 tick=rainClock(cell,layer);
    vec2 delta=fract(q)-impact(cell,layer,tick.y);
    if(layer>.5)delta=delta*rainTurn;
    float age=tick.x,dist=length(delta);
    // 以世界空间的像素足迹滤掉远处的细波。浅水的波列更短，大小随雨滴而变。
    vec2 direction=delta/max(dist,.012);
    float width=max(.014,dot(abs(direction),footprint)*.46/size);
    float front=dist-(.21+.073*tick.z)*sqrt(age);
    float wave=exp(-abs(front)/width)-.78*exp(-abs(front+.036)/width);
    wave+=.29*exp(-abs(front+.077)/(width*1.24));
    float amp=(1.-smoothstep(.06,.78,age))*(1.-smoothstep(.22,.275,dist))*
      (.5+.5*tick.z)*min(1.,.055/width);
    amp*=exposed(world-delta*size,slant(tick.z),height);
    return vec3(direction*wave,max(0.,wave)+1.8*exp(-dist*26.-age*39.))*amp;
  }`;

export function createRain(world,radius,step,waterY,sunward){
  const rim=radius-eaveDepth,compact=matchMedia('(pointer:coarse)').matches;
  const air=new T.Vector4(0,breeze(0),windX,windZ);
  const uniforms={rainAir:{value:air},rainBounds:{value:new T.Vector3(rim,waterY,step)}};
  const seeds=[];
  const reach=eaveHeight*(drift+1.42*gustDrift+dropDrift);
  const extent=rim/Math.cos(step/2)+reach+.24;
  for(let layer=0;layer<2;layer++){
    const pitch=layer?.64:.49,limit=Math.ceil(extent/pitch);
    for(let x=-limit;x<=limit;x++)for(let z=-limit;z<=limit;z++){
      if(Math.hypot(x+.5,z+.5)*pitch>extent)continue;
      seeds.push(x,z,layer,0);
    }
  }
  // 瓦舌贴合瓦垄中线和檐角起翘，水珠离檐后加速，和空中匀速的细雨有区别。
  for(let i=0;i<Math.round(2*Math.PI/step);i++){
    const c=Math.cos(i*step),s=Math.sin(i*step);
    for(let j=i%3;j<26;j+=compact?4:3){
      const z=4.6*((j+.5)/26-.5),offset=z*(1-3.242/radius);
      seeds.push(-(rim-.022)*c-offset*s,-(rim-.022)*s+offset*c,2,3.802+.155*(z/2.3)**6);
    }
  }
  const geo=new T.InstancedBufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,1,0,0,-1,1,0,1,1,0],3));
  geo.setIndex([0,1,2,2,1,3]);
  geo.setAttribute('stream',new T.InstancedBufferAttribute(new Float32Array(seeds),4));
  geo.instanceCount=seeds.length/4;
  const material=new T.ShaderMaterial({
    uniforms:{...uniforms,rainSun:{value:sunward}},
    transparent:true,depthTest:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:`
      ${rainField}
      attribute vec4 stream;
      uniform vec3 rainSun;
      varying vec2 strip;
      varying vec4 light;
      void main(){
        vec2 cell=stream.xy;
        float layer=stream.z;
        vec3 tick=rainClock(cell,layer);
        float seed=tick.z,phase=tick.x,fade=1.,h,slope;
        vec2 xz;
        bool drip=layer>1.5;
        bool splash=!drip && phase<.064;
        if(drip){
          float t=clamp(phase*(1.24+.7*seed),0.,1.);
          h=mix(stream.w,rainBounds.y,t*t);
          slope=.062*rainAir.y;
          xz=cell+rainAir.zw*slope*(stream.w-h);
          fade=smoothstep(.01,.16,t)*(1.-smoothstep(.965,1.,t));
        }else{
          // 雨丝落水后，同一实例在原落点溅起一颗细珠，再回到高空接下一滴。
          vec2 landing=(cell+impact(cell,layer,tick.y+(splash?0.:1.)))*spacing(layer);
          if(layer>.5)landing=landing*rainTurn;
          slope=slant(seed);
          float base=impactHeight(landing);
          fade=exposed(landing,slope,base);
          if(splash){
            float t=phase/.064;
            h=base+(.072+.091*seed)*t*(1.-t);
            xz=landing+rainAir.zw*(.012+.029*seed)*t;
            fade*=smoothstep(.0,.12,t)*(1.-smoothstep(.37,1.,t));
          }else{
            h=base+(1.-phase)*10.68;
            xz=landing-rainAir.zw*slope*(h-base);
            fade*=smoothstep(.064,.135,phase)*smoothstep(0.,.011,1.-phase);
          }
        }
        vec3 p=vec3(xz.x,h,xz.y);
        float len=splash?.012+.014*seed:(drip?.04+.152*phase:.085+.126*seed);
        vec3 trail=vec3(-rainAir.z*slope,1.,-rainAir.w*slope);
        vec4 eye=viewMatrix*vec4(p+trail*len*position.y,1.);
        vec2 axis=(mat3(viewMatrix)*trail).xy;
        float dist=max(0.,-eye.z);
        // 保留亚像素细丝的可见度，按远近淡出，而非将整屏叠一层雨。
        float width=max(splash?.005:(drip?.0038:.0022),dist*${compact?'.00114':'.00088'});
        eye.xy+=normalize(vec2(axis.y,-axis.x))*position.x*width;
        gl_Position=projectionMatrix*eye;
        strip=position.xy;
        vec3 sight=normalize(p-cameraPosition);
        float sun=pow(max(0.,dot(sight,rainSun)),6.);
        float amount=(splash?.53:(drip?.31:.11+.163*seed))*fade*(1.-.76*smoothstep(3.,23.,dist));
        // 逆光水珠在深色檐影前透金，到了高亮云隙前则留下偏冷的折射暗线。
        vec3 color=mix(vec3(.56,.67,.74),vec3(1.65,.97,.51),sun);
        color=mix(color,vec3(.23,.21,.2),smoothstep(.17,.35,sight.y)*smoothstep(.55,.95,sun));
        light=vec4(color,amount*(.89+.44*sun));
      }`,
    fragmentShader:`
      varying vec2 strip;
      varying vec4 light;
      void main(){
        float a=(1.-smoothstep(.10,1.,abs(strip.x)))*smoothstep(0.,.1,strip.y)*(1.-smoothstep(.08,1.,strip.y));
        gl_FragColor=vec4(light.rgb,a*light.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const rain=new T.Mesh(geo,material);
  rain.name='庭雨与檐滴';
  rain.layers.set(1);
  rain.frustumCulled=false;
  world.add(rain);
  return {uniforms,update(time,gust){air.set(time,gust,windX,windZ)}};
}
