import * as T from 'three';
import {hills} from './hills.js';
import {createRain,rainWaves} from './rain.js';

// 斜阳越过对岸屋脊。天空亮区、投影、光束和水面碎金共用这一方向。
const sunward=new T.Vector3(1,.41,.215).normalize();

// 天光同时给天空和材质的环境反射采样；太阳的直射光单独投影。
function eveningSky(){
  const w=512,h=256;
  const data=new Uint16Array(w*h*4);
  const high=new T.Color('#405a75'),low=new T.Color('#dda282'),ground=new T.Color('#302b2c');
  const ember=new T.Color('#ff874b'),light=new T.Color('#ffdaa0');
  const color=new T.Color(),glow=new T.Color(),dir=new T.Vector3();
  for(let y=0;y<h;y++){
    const a=(y/h-.5)*Math.PI;
    for(let x=0;x<w;x++){
      const b=(x/w-.5)*Math.PI*2;
      dir.set(Math.cos(a)*Math.cos(b),Math.sin(a),Math.cos(a)*Math.sin(b));
      const t=Math.max(0,dir.dot(sunward));
      color.copy(low).lerp(dir.y<0?ground:high,Math.min(1,Math.sqrt(Math.abs(dir.y)*1.5)));
      color.multiplyScalar(1.07);
      color.add(glow.copy(ember).multiplyScalar(1.06*t**18+2.3*t**170));
      color.add(glow.copy(light).multiplyScalar(12*t**4400));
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
  world.add(hills(sunward));
  const environment=eveningSky();
  const sky=new T.Mesh(new T.SphereGeometry(65,48,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:{evening:{value:environment},sunDirection:{value:sunward}},
    vertexShader:`varying vec3 dir;
      void main(){
        dir=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position.z=gl_Position.w;
      }`,
    fragmentShader:`uniform sampler2D evening;
      uniform vec3 sunDirection;
      varying vec3 dir;
      #include <common>
      float hash21(vec2 p){
        vec3 p3=fract(p.xyx*.1031);
        p3+=dot(p3,p3.yzx+33.33);
        return fract((p3.x+p3.y)*p3.z);
      }
      float valueNoise(vec2 p){
        vec2 w=fract(p),q=floor(p);
        w=w*w*(3.-2.*w);
        return mix(mix(hash21(q),hash21(q+vec2(1,0)),w.x),
          mix(hash21(q+vec2(0,1)),hash21(q+1.),w.x),w.y);
      }
      void main(){
        vec3 d=normalize(dir);
        vec3 sky=texture2D(evening,equirectUv(d)).rgb;
        vec2 p=d.xz/max(.06,d.y)*vec2(2.8,1.25);
        float cloud=.5*valueNoise(p)+.25*valueNoise(p*2.2)+.15*valueNoise(p*5.)+.1*valueNoise(p*10.);
        float mu=max(0.,dot(d,sunDirection));
        // 雨云背面吸收暖光，云隙只在朝向太阳的一侧透出金橘色边缘。
        vec3 litCloud=mix(vec3(.138,.176,.24),vec3(1.92,.76,.33),pow(mu,9.));
        float wisps=valueNoise(p*vec2(6.,14.)+.23*cloud);
        float cover=smoothstep(.37,.73,cloud+.09*(wisps-.5));
        sky=mix(sky,litCloud*(1.09-.48*cover),.78*cover);
        sky+=vec3(.71,.29,.095)*pow(mu,13.)*4.*cover*(1.-cover);
        sky+=vec3(8.,3.45,1.25)*smoothstep(.99968,.99987,mu);
        gl_FragColor=vec4(sky,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  sky.frustumCulled=false;
  const sun=new T.DirectionalLight('#ffad79',6.15);
  sun.position.copy(sunward).multiplyScalar(radius*2+14);
  sun.castShadow=true;
  const extent=radius+3.4;
  const resolution=Math.min(gl.capabilities.maxTextureSize,matchMedia('(pointer:coarse)').matches?1024:2048);
  sun.shadow.mapSize.set(resolution,resolution);
  Object.assign(sun.shadow.camera,{left:-extent,right:extent,top:extent,bottom:-extent,near:1,far:radius*4+25});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias=-.00018;
  sun.shadow.normalBias=.015;
  sun.shadow.radius=3.1;
  // 近处两排灯负责局部照明。交换离开照明范围的灯时强度已衰减为零。
  const lamps=Array.from({length:6},()=>{
    const light=new T.PointLight(0xffb37b,0,3.65,2);
    world.add(light);
    return light;
  });
  const illuminate=(place,bays)=>{
    const center=Math.floor(place);
    for(let i=0;i<lamps.length;i++){
      const edge=center+Math.floor(i/2)-.5;
      const index=((Math.floor(edge)%bays.length)+bays.length)%bays.length;
      const lamp=lamps[i];
      bays[index].lamps[i%2].localToWorld(lamp.position.set(0,-.55,0));
      lamp.intensity=2.18*(1-T.MathUtils.smoothstep(Math.abs(place-edge),.75,1.5));
    }
  };
  return {sun,environment,sky,illuminate};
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
      if(water)Object.assign(shader.uniforms,waterUniforms);
      else shader.uniforms.pondSurface=waterUniforms.pondSurface;
      shader.vertexShader=`varying vec3 vPlace;
        ${water?'varying vec2 vPond;':''}
        ${shader.vertexShader}`.replace('#include <project_vertex>',`
        #include <project_vertex>
        vPlace=(modelMatrix*vec4(transformed,1.)).xyz;
        ${water?'vPond=uv*2.-1.;':''}
      `);
      shader.fragmentShader=`varying vec3 vPlace;
        uniform mat4 uReflectedView;
        uniform sampler2D uReflection;
        ${water?`${rainWaves}
        uniform vec4 pondFlow,pondRings[4];
        uniform sampler2D pondSurface;
        varying vec2 vPond;
        uniform vec3 pondSun;`:`uniform sampler2D pondSurface;`}
        ${shader.fragmentShader}`.replace('#include <opaque_fragment>',`
        // 镜像相机对准真水位；石板采样平移回地坪高度，复用同一次渲染。
        vec4 reflectedPosition=uReflectedView*vec4(vPlace${water?'':`+vec3(0.,${(2*waterY).toFixed(4)},0.)`},1.);
        vec2 mirrorUv=reflectedPosition.xy/reflectedPosition.w*.5+.5;
        float incidence=1.-clamp(normalize(cameraPosition-vPlace).y,0.,1.);
        ${water?`
          // 长波挟带斜向细纹，贴近石岸时减弱。圆面 UV 同步池径，适应不同开间数。
          vec2 q=vPlace.xz-pondFlow.zw;
          mat2 turn=mat2(.8,.6,-.6,.8);
          vec3 swell=texture2D(pondSurface,q*vec2(.17,.125)).rgb-.5;
          vec2 capillary=texture2D(pondSurface,turn*(q+.39*pondFlow.zw)*.43+.047*swell.rg).rg-.5;
          float bank=1.-smoothstep(.73,.975,length(vPond)+swell.b*.024);
          float island=smoothstep(1.23,2.43,length(vPlace.xz*vec2(.93,1.12))+.13*swell.b);
          float depth=bank*island;
          vec2 slope=(.113*swell.rg+.061*(capillary*turn))*(.53+.55*pondFlow.y)*(.62+.38*depth);
          vec3 drops=rainRipple(vPlace.xz,0.)+rainRipple(vPlace.xz,1.);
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
          vec3 reflection=textureLod(uReflection,clamp(mirrorUv,.002,.998),.29+.47*pondFlow.y+.37*drops.z).rgb;
          float grazing=1.-clamp(dot(pondView,pondNormal),0.,1.);
          float fresnel=.085+.16*grazing+.61*pow(grazing,5.);
          // 用原始受光量保留树影；深水吸收红光，岸石遮住的水线压暗。
          float light=clamp(dot(outgoingLight,vec3(.28,.61,.11))*10.,0.,1.);
          vec3 pool=mix(vec3(.038,.082,.069),vec3(.012,.071,.079),depth)*(.65+.69*light+.18*swell.b);
          // 宽而淡的金色反光托住随波纹移动的亮点，背光水域保留青色。
          float alignment=max(0.,dot(reflect(-pondView,pondNormal),pondSun));
          float glint=.09*pow(alignment,58.)+.81*pow(alignment,460.);
          reflection*=mix(vec3(.52,.87,.98),vec3(.96,.96,.93),smoothstep(.17,.93,reflection.r));
          outgoingLight=mix(pool,reflection,fresnel)*(.56+.44*smoothstep(0.,.32,depth));
          // 掠射角下的碎光随短波时隐时现，只在受光水面上显露。
          float sparks=pow(max(dot(normalize(pondView+pondSun),pondNormal),0.),165.);
          outgoingLight+=vec3(1.,.49,.23)*((.86*glint+1.3*sparks*light)*smoothstep(.08,.51,reflection.r)+.048*crest);
          vec3 waterLight=mix(vec3(.33,.5,.58),vec3(1.1,.64,.32),smoothstep(.78,.98,alignment));
          outgoingLight+=waterLight*drops.z*(.031+.161*visibility)*(.53+.47*light);
        `:`
          vec3 stoneNormal=inverseTransformDirection(normal,viewMatrix);
          // 风雨只润湿临水一侧。沿石纹凹处累积薄水，不把整条回廊磨成镜子。
          float damp=texture2D(pondSurface,vPlace.xz*.093).b;
          float edge=${radius.toFixed(4)}-length(vPlace.xz);
          float wet=smoothstep(.39,2.3,edge+.94*(damp-.5));
          float polish=(1.-smoothstep(.44,.91,roughnessFactor))*smoothstep(.22,.82,vColor.g);
          mirrorUv+=stoneNormal.xz*vec2(.04,.085);
          vec3 reflection=textureLod(uReflection,clamp(mirrorUv,.002,.998),1.3+roughnessFactor*3.3-1.7*wet).rgb;
          outgoingLight*=1.-.22*wet;
          outgoingLight+=reflection*(.057+.19*wet+.38*pow(incidence,3.))*polish*max(0.,stoneNormal.y);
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
  return {attach,render,updateWater,dispose(){surface.dispose();target.dispose()}};
}
