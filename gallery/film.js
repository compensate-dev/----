import * as T from 'three';
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js';
import {contactShadow} from './contact.js';
import {duskLight} from './mist.js';

const vertexShader=`
  varying vec2 screenUV;
  void main(){
    screenUV=uv;
    gl_Position=vec4(position.xy,0.,1.);
  }`;

// 半分辨率同时采集两种光：RGB 存真正越过亮度阈值的灯火和天光，
// A 存从相机到最近表面之间、能被斜阳照到的雨雾厚度。
const highlights=`
  varying vec2 screenUV;
  uniform sampler2D sceneColor,sceneDepth,sunDepth;
  uniform vec2 pixelSize,projectionScale,clipPlanes;
  uniform mat4 eyeToWorld,sunView;
  ${duskLight}
  vec3 bright(vec2 offset){
    vec3 c=texture2D(sceneColor,screenUV+offset*pixelSize).rgb;
    float energy=dot(c,vec3(.34,.56,.10));
    return min(c,vec3(5.))*smoothstep(.52,1.52,energy);
  }
  void main(){
    vec3 glow=.25*(bright(vec2(-.5,-.5))+bright(vec2(.5,-.5))+
      bright(vec2(-.5,.5))+bright(vec2(.5,.5)));
    float depth=texture2D(sceneDepth,screenUV).r;
    float z=clipPlanes.x*clipPlanes.y/mix(clipPlanes.y,clipPlanes.x,depth);
    vec3 ray=mat3(eyeToWorld)*vec3((screenUV*2.-1.)/projectionScale,-1.);
    float range=length(ray)*z;
    // 远山已有分层岚气，天幕自带日晕；廊内的雨雾不再向远景重复铺白。
    float distant=smoothstep(27.,42.,range);
    glow*=1.-.82*distant;
    if(distant>=1.){
      gl_FragColor=vec4(glow,0.);
      return;
    }
    float span=min(20.,range);
    vec3 eye=eyeToWorld[3].xyz,dir=normalize(ray);
    vec3 start=(sunView*vec4(eye,1.)).xyz*.5+.5;
    vec3 path=(sunView*vec4(dir*span,0.)).xyz*.5;
    // 云影远大于窗棂的投影，只在光路近、远两段取样，步进中插值。
    float nearLight=cloudLight(eye);
    float farLight=cloudLight(eye+dir*span);
    float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    float lit=0.;
    for(int i=0;i<AIR_STEPS;i++){
      float t=(float(i)+jitter)/float(AIR_STEPS);
      vec3 s=start+path*t;
      float h=eye.y+dir.y*span*t;
      float reach=smoothstep(-.00065,.00065,textureLod(sunDepth,s.xy,0.).r-s.z);
      float exposure=mix(nearLight,farLight,t);
      float moisture=1.+.42*(1.-smoothstep(.15,1.65,h));
      lit+=reach*(.28+1.04*exposure)*moisture*exp(-.073*t*span)*(1.-smoothstep(2.6,6.,h));
    }
    float mu=max(0.,dot(dir,sunDirection));
    float beam=lit*span/float(AIR_STEPS)*(.0023+.031*pow(mu,7.)+.074*pow(mu,38.));
    gl_FragColor=vec4(glow,(1.-distant)*beam/(1.+1.32*beam));
  }`;

const develop=`
  varying vec2 screenUV;
  uniform sampler2D sceneColor,sceneDepth,lights;
  uniform vec2 pixelSize,projectionScale,clipPlanes;
  uniform float focus;
  ${contactShadow}
  vec3 halo(float level){
    vec2 d=pixelSize*exp2(level)*1.46;
    return .25*(textureLod(lights,screenUV+vec2(d.x,d.y),level).rgb+
      textureLod(lights,screenUV+vec2(-d.x,d.y),level).rgb+
      textureLod(lights,screenUV+vec2(d.x,-d.y),level).rgb+
      textureLod(lights,screenUV-d,level).rgb);
  }
  void main(){
    vec3 c=texture2D(sceneColor,screenUV).rgb;
    float luminance=dot(c,vec3(.213,.715,.072));
    #ifdef CONTACT_SHADOWS
      float visibility=contactVisibility(screenUV);
      c*=mix(visibility,1.,smoothstep(.28,1.25,luminance));
    #endif
    // 近灯罩边缘的窄光晕和雨气中的宽光晕分开。近看作品时减弱镜头效果。
    vec3 bloom=.42*halo(1.25)+.35*halo(2.9)+.23*halo(4.4);
    float shaft=mix(textureLod(lights,screenUV,0.).a,textureLod(lights,screenUV,1.).a,.5);
    float lens=1.-.84*focus;
    c+=lens*(.215*bloom+vec3(1.,.487,.159)*shaft);
    // 保住深木的暗纹，石面接受偏冷的天光，纸白不参与分色。
    float shade=1.-smoothstep(.018,.29,luminance);
    c*=mix(vec3(1.),vec3(.99,1.045,1.09),shade*lens);
    c+=vec3(.0027,.0035,.004)*shade;
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export function galleryFilm(gl,light){
  // 不支持浮点颜色附件时保留原相机直出，避免在 8 位缓冲中截断高光。
  if(!gl.extensions.has('EXT_color_buffer_float'))return null;
  const mobile=matchMedia('(pointer:coarse)').matches;
  const size=new T.Vector2(),pixelSize=new T.Vector2(),projectionScale=new T.Vector2();
  const context=gl.getContext();
  const samples=mobile?0:context.getInternalformatParameter(context.RENDERBUFFER,context.RGBA16F,context.SAMPLES)
    .find(n=>n===2||n===4)??0;
  const frame=new T.WebGLRenderTarget(1,1,{
    type:T.HalfFloatType,depthTexture:new T.DepthTexture(1,1),
    samples:Math.min(2,samples),
    storeMultisampledColorBuffer:false,storeMultisampledDepthBuffer:false
  });
  const lightMap=new T.WebGLRenderTarget(1,1,{
    type:T.HalfFloatType,depthBuffer:false,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  });
  const uniforms={
    ...light,sceneColor:{value:frame.texture},sceneDepth:{value:frame.depthTexture},
    lights:{value:lightMap.texture},pixelSize:{value:pixelSize},projectionScale:{value:projectionScale},
    eyeToWorld:{value:new T.Matrix4()},clipPlanes:{value:new T.Vector2()},focus:{value:0}
  };
  const make=(fragmentShader,defines)=>new T.ShaderMaterial({
    vertexShader,fragmentShader,uniforms,defines,depthTest:false,depthWrite:false,blending:T.NoBlending
  });
  const gather=make(highlights,{AIR_STEPS:mobile?14:28});
  const finish=make(develop,mobile?{}:{CONTACT_SHADOWS:1});
  const quad=new FullScreenQuad(gather);
  function render(scene,camera,focus){
    gl.getDrawingBufferSize(size);
    const scale=Math.min(1,Math.sqrt((mobile?1400000:3200000)/Math.max(1,size.x*size.y)));
    const w=Math.max(2,Math.round(size.x*scale)),h=Math.max(2,Math.round(size.y*scale));
    frame.setSize(w,h);
    lightMap.setSize(w>>1,h>>1);
    pixelSize.set(1/w,1/h);
    projectionScale.set(camera.projectionMatrix.elements[0],camera.projectionMatrix.elements[5]);
    uniforms.eyeToWorld.value.copy(camera.matrixWorld);
    uniforms.clipPlanes.value.set(camera.near,camera.far);
    uniforms.focus.value=focus;
    const previous=gl.getRenderTarget();
    try{
      gl.setRenderTarget(frame);
      gl.render(scene,camera);
      gl.setRenderTarget(lightMap);
      quad.material=gather;
      quad.render(gl);
    }finally{
      gl.setRenderTarget(previous);
    }
    quad.material=finish;
    quad.render(gl);
  }
  return {render,dispose(){
    frame.dispose();lightMap.dispose();quad.dispose();gather.dispose();finish.dispose();
  }};
}
