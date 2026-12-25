import * as T from 'three';
import {hills} from './hills.js';
import {weatherVolume,sunset} from './sky.js';
import {createRain,rainWaves} from './rain.js';
import {pondMotionGLSL} from './pond-motion.js';
import {wildGeese} from './geese.js';

// 斜阳越过对岸屋脊。天空亮区、投影、光束和水面碎金共用这一方向。
const sunward=new T.Vector3(1,.50,-.52).normalize();

// 天光同时给天空和材质的环境反射采样；太阳的直射光单独投影。
function eveningSky(){
  const w=512,h=256;
  const data=new Uint16Array(w*h*4);
  const high=new T.Color('#5e6a81'),low=new T.Color('#eda169'),ground=new T.Color('#423632');
  const ember=new T.Color('#ff933e'),light=new T.Color('#ff692e');
  const color=new T.Color(),glow=new T.Color(),dir=new T.Vector3();
  for(let y=0;y<h;y++){
    const a=(y/h-.5)*Math.PI;
    for(let x=0;x<w;x++){
      const b=(x/w-.5)*Math.PI*2;
      dir.set(Math.cos(a)*Math.cos(b),Math.sin(a),Math.cos(a)*Math.sin(b));
      const t=Math.max(0,dir.dot(sunward));
      color.copy(low).lerp(dir.y<0?ground:high,Math.min(1,Math.sqrt(Math.abs(dir.y)*1.5)));
      color.multiplyScalar(1.07);
      color.add(glow.copy(ember).multiplyScalar(.64*t**5+.84*t**32));
      color.add(glow.copy(light).multiplyScalar(1.47*T.MathUtils.smoothstep(t,.989,.994)));
      const k=(y*w+x)*4;
      data[k]=T.DataUtils.toHalfFloat(color.r);
      data[k+1]=T.DataUtils.toHalfFloat(color.g);
      data[k+2]=T.DataUtils.toHalfFloat(color.b);
      data[k+3]=T.DataUtils.toHalfFloat(1);
    }
  }
  const map=new T.DataTexture(data,w,h,T.RGBAFormat,T.HalfFloatType);
  map.mapping=T.EquirectangularReflectionMapping;
  map.minFilter=map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  return map;
}

export function createDusk(world,radius,gl){
  const weather=weatherVolume();
  const atmosphere={skyTime:{value:0},sunDirection:{value:sunward},weather:{value:weather}};
  const sky=sunset(atmosphere),mountains=hills(atmosphere),flock=wildGeese(sunward);
  world.add(mountains,flock);
  const environment=eveningSky();
  sky.material.addEventListener('dispose',()=>weather.dispose());
  const updateSky=t=>{
    atmosphere.skyTime.value=t;
    flock.userData.update(t);
  };
  const sun=new T.DirectionalLight('#ffbc80',7.35);
  sun.position.copy(sunward).multiplyScalar(radius*2+14);
  sun.castShadow=true;
  const extent=radius+3.4;
  const resolution=Math.min(gl.capabilities.maxTextureSize,matchMedia('(pointer:coarse)').matches?1024:2048);
  sun.shadow.mapSize.set(resolution,resolution);
  Object.assign(sun.shadow.camera,{left:-extent,right:extent,top:extent,bottom:-extent,near:1,far:radius*4+25});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias=-.00018;
  sun.shadow.normalBias=.015;
  sun.shadow.radius=2.2;
  // 近处两排灯负责局部照明。交换离开照明范围的灯时强度已衰减为零。
  const lamps=Array.from({length:6},()=>{
    const light=new T.PointLight(0xffb36f,0,4.1,2);
    world.add(light);
    return light;
  });
  const illuminate=(place,bays)=>{
    const center=Math.floor(place);
    for(let i=0;i<lamps.length;i++){
      const edge=center+Math.floor(i/2)-.5;
      const index=((Math.floor(edge)%bays.length)+bays.length)%bays.length;
      const lamp=lamps[i];
      bays[index].lamps[i%2].localToWorld(lamp.position.set(0,-.495,0));
      lamp.intensity=4.75*(1-T.MathUtils.smoothstep(Math.abs(place-edge),.8,1.5));
    }
  };
  return {sun,environment,sky,atmosphere,illuminate,updateSky};
}

// 整数波数让纹理在两轴闭合。RG 存水面斜率，B 存较慢的起伏，远处交给 mipmap 滤波。
function pondSurface(){
  const size=256,bytes=new Uint8ClampedArray(size*size*4);
  const wave=Float32Array.from({length:size},(_,i)=>Math.sin(2*Math.PI*i/size));
  const bands=[[3,-1,13],[4,3,24],[7,-3,18],[9,1,17],[11,-8,14],
    [13,5,15],[16,-5,13],[22,3,12],[27,-11,9],[33,8,7],[46,-15,5]];
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    let sx=0,sz=0,height=0;
    for(let k=0;k<bands.length;k++){
      const [u,v,weight]=bands[k],j=(x*u+y*v+53*k*k)&255;
      const slope=weight*wave[j];
      sx+=slope;
      sz+=slope*v/u;
      if(k<4)height+=wave[(j+64)&255]*weight;
    }
    const p=(y*size+x)*4;
    bytes[p]=128+sx;bytes[p+1]=128+sz;bytes[p+2]=128+1.65*height;bytes[p+3]=255;
  }
  const map=new T.DataTexture(new Uint8Array(bytes.buffer),size,size);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=map.needsUpdate=true;
  return map;
}

// 石砖和池面共享一次低分辨率镜像渲染。反射相机只看 0 层，防止反射面递归取样。
export function createReflection(gl,waterY,world,radius,stepAngle){
  const rain=createRain(world,radius,stepAngle,waterY,sunward);
  const target=new T.WebGLRenderTarget(1,1,{
    type:gl.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType,
    minFilter:T.LinearMipmapLinearFilter,generateMipmaps:true
  });
  const reflected=new T.PerspectiveCamera(),projection=new T.Matrix4();
  // 位移按风速累积；风转向时波峰连续移动，避免整片水纹绕池心旋转。
  const flow=new T.Vector4(0,.4,0,0),surface=pondSurface();
  const waterUniforms={
    ...rain.uniforms,
    pondFlow:{value:flow},pondSun:{value:sunward},pondSurface:{value:surface},
    pondRings:{value:Array.from({length:4},()=>new T.Vector4(0,0,0,0))}
  };
  function updateWater(time,gust,dx,dz,ripples){
    rain.update(time,gust);
    const step=T.MathUtils.clamp(time-flow.x,0,.15)*(.084+.21*gust);
    flow.set(time,gust,flow.z+dx*step,flow.w+dz*step);
    waterUniforms.pondRings.value=ripples;
  }
  function attach(material,water){
    material.customProgramCacheKey=()=>water?'ink-pond':'ink-stone';
    material.onBeforeCompile=shader=>{
      shader.uniforms.uReflection={value:target.texture};
      shader.uniforms.uReflectedView={value:projection};
      Object.assign(shader.uniforms,waterUniforms);
      shader.vertexShader=`varying vec3 vPlace;
        ${water?'varying vec2 vPond;':'attribute vec3 patina; varying vec4 vPatina;'}
        ${shader.vertexShader}`.replace('#include <project_vertex>',`
        #include <project_vertex>
        vPlace=(modelMatrix*vec4(transformed,1.)).xyz;
        ${water?'vPond=uv*2.-1.;':'vPatina=vec4(patina,uv.x);'}
      `);
      if(!water){
        shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
          #include <roughnessmap_fragment>
          // R 为照片提取的石面高度。泥土留在暗缝，近墙、近栏更易长苔。
          float relief=.72;
          #ifdef USE_ROUGHNESSMAP
            relief=texelRoughness.r;
          #endif
          float joint=1.-smoothstep(.18,.59,relief);
          float moss=smoothstep(.27,.65,vPatina.y+.28*joint);
          vec3 deposit=mix(vec3(.061,.038,.021),vec3(.046,.076,.026),moss);
          diffuseColor.rgb=mix(diffuseColor.rgb,deposit*(.49+.82*relief),.77*joint);
          // 水位和石面的高差按毫米计。高出的石粒露出水面，水沿低处的灰缝浸开。
          float grain=0.;
          #ifdef USE_ROUGHNESSMAP
            grain=texture2D(roughnessMap,vRoughnessMapUv*3.87+vec2(.27,.83)).r-.5;
          #endif
          float depth=vPatina.z+(.49-relief)*3.7+.84*joint-1.18*grain;
          float puddle=smoothstep(.08,1.82,depth)*smoothstep(.14,.63,vPatina.x);
          float soaked=smoothstep(-3.8,.8,depth)*vPatina.x;
          float wet=min(1.,.075+.63*smoothstep(.06,.94,vPatina.x+.15*joint)+.42*soaked);
          float worn=(1.-smoothstep(.25,1.55,abs(vPatina.w-.5)*5.))*(1.-joint);
          diffuseColor.rgb*=vec3(1.-.41*wet,1.-.35*wet,1.-.28*wet)*(1.-.16*soaked);
          float grit=.045*(1.-.72*wet)*(1.-.5*worn);
          roughnessFactor=mix(clamp(roughnessFactor-.19*wet-.08*worn+grit,.3,.97),.245,puddle);
        `).replace('#include <normal_fragment_maps>',`
          #include <normal_fragment_maps>
          normal=normalize(mix(normal,mat3(viewMatrix)*vec3(0.,1.,0.),.97*puddle));
        `);
      }
      shader.fragmentShader=`varying vec3 vPlace;
        uniform mat4 uReflectedView;
        uniform sampler2D uReflection;
        ${rainWaves}
        uniform vec4 pondFlow;
        uniform sampler2D pondSurface;
        uniform vec3 pondSun;
        ${water?`${pondMotionGLSL}
        uniform vec4 pondRings[4];
        varying vec2 vPond;`:`varying vec4 vPatina;`}
        ${shader.fragmentShader}`.replace('#include <opaque_fragment>',`
        // 镜像相机对准真水位；石板采样平移回地坪高度，复用同一次渲染。
        vec4 reflectedPosition=uReflectedView*vec4(vPlace${water?'':`+vec3(0.,${(2*waterY).toFixed(4)},0.)`},1.);
        vec2 mirrorUv=reflectedPosition.xy/reflectedPosition.w*.5+.5;
        float incidence=1.-clamp(normalize(cameraPosition-vPlace).y,0.,1.);
        vec2 footprint=fwidth(vPlace.xz);
        ${water?`
          // 长波挟带斜向细纹，贴近石岸时减弱。圆面 UV 同步池径，适应不同开间数。
          vec4 wave=pondMotion(vPlace.xz,rainAir);
          vec2 q=vPlace.xz-2.12*pondFlow.zw;
          mat2 turn=mat2(.8,.6,-.6,.8);
          vec3 swell=texture2D(pondSurface,q*vec2(.17,.125)).rgb-.5;
          vec2 capillary=texture2D(pondSurface,turn*(q+.93*pondFlow.zw)*.43+.067*swell.rg+wave.zw*.43).rg-.5;
          float bank=1.-smoothstep(.73,.975,length(vPond)+swell.b*.024);
          float island=smoothstep(1.23,2.43,length(vPlace.xz*vec2(.93,1.12))+.13*swell.b);
          float depth=bank*island;
          // 迎风的波峰碎得快，背风处仍看得清倒影。向浅滩逐渐减弱，保留独立的雨圈。
          float chop=wave.x*(.54+.46*depth);
          float ridge=smoothstep(-.003,.008,wave.y+.008*swell.b);
          vec2 slope=wave.zw*(.57+.65*depth)
                    +swell.rg*(.052+.125*chop)
                    +(capillary*turn)*(.024+chop*(.074+.08*ridge));
          vec3 drops=rainRipple(vPlace.xz,0.,rainBounds.y,footprint)+rainRipple(vPlace.xz,1.,rainBounds.y,footprint);
          float visibility=1.-smoothstep(5.,21.,distance(cameraPosition,vPlace));
          slope+=drops.xy*(.021+.072*visibility);
          // 以落点为圆心，只扰动向外行进的窄波带，波后恢复平静。
          float crest=0.;
          for(int i=0;i<4;i++){
            vec4 hit=pondRings[i];
            if(hit.w<=0. || hit.z<0. || hit.z>=2.4)continue;
            vec2 delta=vPlace.xz-hit.xy;
            float radius=length(delta);
            float front=radius-.47*hit.z;
            float envelope=smoothstep(-.31,-.12,front)*(1.-smoothstep(0.,.09,front));
            float ripple=hit.w*envelope*(1.-smoothstep(.15,2.4,hit.z))*sin(43.*front+1.2);
            slope+=delta/max(radius,.04)*ripple*.10;
            crest+=max(0.,ripple);
          }
          vec3 pondNormal=normalize(vec3(slope.x,1.,slope.y));
          vec3 pondView=normalize(cameraPosition-vPlace);
          vec3 viewSlope=mat3(viewMatrix)*vec3(slope.x,0.,slope.y);
          mirrorUv+=viewSlope.xz*vec2(.137,-.259);
          vec3 reflection=textureLod(uReflection,clamp(mirrorUv,.002,.998),.24+.57*chop+.37*drops.z).rgb;
          float grazing=1.-clamp(dot(pondView,pondNormal),0.,1.);
          float fresnel=.075+.14*grazing+.69*pow(grazing,4.);
          // 分开算透入池底的直射光与水面反射。浅滩露出暖灰石色，水深处先吸收红光。
          vec3 incident=reflectedLight.directDiffuse/max(diffuseColor.rgb,vec3(.001));
          float light=clamp(dot(incident,vec3(.44,.46,.10))*1.36,0.,1.);
          float pathLength=depth*(1.+.32*grazing+.14*swell.b);
          vec3 pool=vec3(.009,.024,.024)+vec3(.069,.055,.036)*exp(-vec3(2.6,1.53,1.16)*pathLength);
          pool*=vec3(.72,.81,.87)+vec3(.66,.46,.25)*light;
          // 暗处保留木柱、枫叶本色，亮处直接承接天空和灯火；水线仍受岸石遮挡。
          float reflectedEnergy=dot(reflection,vec3(.34,.56,.10));
          reflection*=mix(vec3(.86,.92,.93),vec3(1.,.97,.93),smoothstep(.05,.48,reflectedEnergy));
          outgoingLight=mix(pool,reflection,fresnel)*(.54+.46*smoothstep(0.,.32,depth));
          // 夕照沿日向拉长，窄波面在金带里闪动；树冠与屋瓦能遮断这条光路。
          vec3 bounce=reflect(-pondView,pondNormal);
          vec2 course=normalize(pondSun.xz);
          float across=dot(bounce.xz,vec2(-course.y,course.x));
          float rise=bounce.y-pondSun.y;
          float spread=1.8*across*across+.39*rise*rise;
          float glint=exp(-34.*spread)*smoothstep(.64,.91,dot(bounce.xz,course));
          float facets=smoothstep(.035,.23,dot(capillary*turn,course)+.4*swell.b);
          float sparks=glint*(.11+(.69+.48*ridge*chop)*facets+.56*exp(-154.*spread));
          outgoingLight+=vec3(1.,.54,.21)*(sparks*light*smoothstep(.056,.34,reflectedEnergy)+.045*crest);
          vec3 waterLight=mix(vec3(.39,.46,.47),vec3(1.08,.67,.36),glint);
          outgoingLight+=waterLight*drops.z*(.029+.135*visibility)*(.52+.48*light);
        `:`
          vec3 stoneNormal=inverseTransformDirection(normal,viewMatrix);
          // 水洼保留水底石纹，斜风带进的细滴在低洼处漾开，干石不动。
          vec3 eyeDir=normalize(cameraPosition-vPlace);
          vec2 slope=stoneNormal.xz;
          float crest=0.,trough=0.;
          if(puddle>0.){
            vec3 drops=rainRipple(vPlace.xz,0.,0.,footprint)+rainRipple(vPlace.xz,1.,0.,footprint);
            vec2 wave=textureLod(pondSurface,(vPlace.xz-.21*pondFlow.zw)*.35,1.35).rg-.5;
            slope+=(.031*wave+.128*drops.xy)*puddle;
            // 波峰只有转向亮处的部分能接到天光，不给整圈描白边。
            float facet=dot(drops.xy,pondSun.xz-.72*eyeDir.xz);
            crest=(max(0.,facet)+.12*drops.z)*puddle;
            trough=max(0.,-facet)*puddle;
          }
          vec3 viewSlope=mat3(viewMatrix)*vec3(slope.x,0.,slope.y);
          mirrorUv+=viewSlope.xz*vec2(.095,-.21);
          float blur=mix(2.4+roughnessFactor*3.1,.62+.46*crest,puddle);
          vec3 reflection=textureLod(uReflection,clamp(mirrorUv,.002,.998),blur).rgb;
          float polish=(1.-.86*joint)*(.45+.55*worn)*max(0.,stoneNormal.y);
          float fresnel=pow(incidence,3.);
          vec3 filmNormal=normalize(vec3(slope.x,1.,slope.y));
          float grazing=1.-clamp(dot(eyeDir,filmNormal),0.,1.);
          float strength=mix((.02+.11*wet+.16*fresnel)*polish,
            .16+.18*grazing+.61*pow(grazing,4.),puddle);
          vec3 sky=vec3(.047,.074,.095)*vPatina.x;
          outgoingLight=mix(outgoingLight,reflection+sky*puddle,strength)*(1.-.32*trough)
            +crest*(vec3(.093,.12,.14)+.34*min(reflection,vec3(.64)));
        `}
        #include <opaque_fragment>
      `);
    };
  }
  function render(renderer,scene,camera,size){
    const scale=Math.min(.55,850/Math.max(1,size.width),520/Math.max(1,size.height));
    target.setSize(Math.max(1,Math.round(size.width*scale)),Math.max(1,Math.round(size.height*scale)));
    reflected.projectionMatrix.copy(camera.projectionMatrix);
    reflected.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    reflected.position.copy(camera.position);
    reflected.position.y=2*waterY-camera.position.y;
    reflected.rotation.set(-camera.rotation.x,camera.rotation.y,0,'YXZ');
    reflected.updateMatrixWorld();
    projection.multiplyMatrices(reflected.projectionMatrix,reflected.matrixWorldInverse);
    const previous=renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    try { renderer.render(scene,reflected); }
    finally { renderer.setRenderTarget(previous); }
  }
  const bounce={poolWaves:{value:surface},poolFlow:{value:flow},poolHeight:{value:waterY}};
  return {attach,render,updateWater,bounce,dispose(){surface.dispose();target.dispose()}};
}
