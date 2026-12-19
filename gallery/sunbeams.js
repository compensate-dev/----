import * as T from 'three';
import {photoFinish,dressScrolls} from './finishes.js';

// 从夕阳方向拍摄一次深度图，保留枫叶、挂落和栏杆的真实轮廓。
export function sunbeams(room,gl,scene,invalidate){
  const sun=room.world.children.find(o=>o.isDirectionalLight);
  const light=sun.shadow.camera.clone();
  light.position.copy(sun.position);
  light.lookAt(0,0,0);
  light.updateMatrixWorld();
  const mobile=matchMedia('(pointer:coarse)').matches;
  const size=mobile?768:1536;
  const atlas=new T.WebGLRenderTarget(size,size,{depthTexture:new T.DepthTexture(size,size)});
  const prior=gl.getRenderTarget(),hidden=[];
  room.world.traverse(o=>{
    if(o.visible && (o.isSprite || o.isPoints || (o.isMesh && !o.castShadow))){
      hidden.push(o);o.visible=false;
    }
  });
  try{
    gl.setRenderTarget(atlas);
    gl.render(scene,light);
  }finally{
    gl.setRenderTarget(prior);
    for(const o of hidden)o.visible=true;
    gl.shadowMap.needsUpdate=true;
  }
  const uniforms={
    sunDepth:{value:atlas.depthTexture},
    sunView:{value:new T.Matrix4().multiplyMatrices(light.projectionMatrix,light.matrixWorldInverse)},
    sunDir:{value:sun.position.clone().normalize()}
  };
  const seen=new Set();
  room.world.traverse(mesh=>{
    const mat=mesh.material;
    if(!mesh.isMesh || !(mat?.isMeshStandardMaterial || mat?.isMeshLambertMaterial) || seen.has(mat))return;
    seen.add(mat);
    const prev=mat.onBeforeCompile.bind(mat);
    const key=mat.customProgramCacheKey();
    mat.customProgramCacheKey=()=>key+'-sun-air';
    mat.onBeforeCompile=(shader,renderer)=>{
      prev(shader,renderer);
      Object.assign(shader.uniforms,uniforms);
      shader.vertexShader=`varying vec3 airPosition;\n${shader.vertexShader}`.replace('#include <project_vertex>',`
        #include <project_vertex>
        vec4 airVertex=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          airVertex=instanceMatrix*airVertex;
        #endif
        airPosition=(modelMatrix*airVertex).xyz;`);
      shader.fragmentShader=`varying vec3 airPosition;
        uniform sampler2D sunDepth;
        uniform mat4 sunView;
        uniform vec3 sunDir;
        ${shader.fragmentShader}`.replace('#include <opaque_fragment>',`
        // 沿视线积分到可见表面，镜面反射的虚拟相机跳过散射。
        if(cameraPosition.y>0. && cameraPosition.y<4.){
          vec3 sight=airPosition-cameraPosition;
          float span=min(16.,length(sight));
          vec3 dir=normalize(sight);
          vec3 originUV=(sunView*vec4(cameraPosition,1.)).xyz*.5+.5;
          vec3 stepUV=(sunView*vec4(dir*span,0.)).xyz*.5;
          float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
          float energy=0.;
          const int taps=${mobile?10:22};
          for(int j=0;j<taps;j++){
            float t=(float(j)+jitter)/float(taps);
            vec3 s=originUV+stepUV*t;
            float d=texture2D(sunDepth,s.xy).r;
            energy+=smoothstep(-.001,.001,d-s.z)*exp(-.072*t*span);
          }
          float facing=max(dot(dir,sunDir),0.);
          // 窄束逆光与微弱侧光分开。限制长视线的累积，保留树梢和石孔的暗边。
          float shaft=energy*span/float(taps)*(.006+.034*pow(facing,7.)+.103*pow(facing,37.));
          float scatter=shaft/(1.+1.28*shaft);
          // 雨幕近水的部分更浓。保留逆光处的窄金边，侧光不染整面灰墙。
          float damp=exp(-1.3*max(0.,airPosition.y))*(1.-smoothstep(10.,12.,length(airPosition.xz)));
          vec3 haze=mix(vec3(.55,.65,.77),vec3(1.,.46,.18),smoothstep(.3,.89,facing));
          outgoingLight=outgoingLight*exp(-.007*span)+haze*scatter*(1.+.19*damp);
        }
        #include <opaque_fragment>`);
    };
    mat.needsUpdate=true;
  });
  // 一套开间材质供整圈复用。照片异步到达，先显示基础木色与程序纹理。
  const material=name=>room.panel.getObjectByName(name).material;
  let stopped=false;
  const loader=new T.TextureLoader();
  const anisotropy=Math.min(8,gl.capabilities.getMaxAnisotropy());
  const images=new T.ImageLoader();
  for(const file of ['hall-linen','hall-paper']){
    images.load(`../assets/image/${file}.jpg`,image=>{
      if(stopped)return;
      dressScrolls(room,image,file==='hall-linen');
      invalidate();
    },undefined,()=>console.warn('沿用原装裱',file));
  }
  for(const [file,materials] of [
    ['courtyard-flagstone',[room.floorMat]],
    ['hall-timber',[material('美人靠与挂落')]],
    ['hall-moonbeam',[material('栗色木构')]],
    ['hall-lattice',[material('槛窗与挂落')]],
    ['hall-rock',[material('青石柱础'),material('青石勒脚'),room.world.getObjectByName('苔石').material]]
  ]){
    loader.load(`../assets/image/${file}.jpg`,tex=>{
      if(stopped){tex.dispose();return}
      photoFinish(tex,materials,file,anisotropy);
      invalidate();
    },undefined,()=>console.warn('沿用基础材质',file));
  }
  const shaft=room.panel.getObjectByName('木纹圆柱').material;
  loader.load('../assets/image/column-grain.jpg',tex=>{
    if(stopped){tex.dispose();return}
    tex.colorSpace=T.SRGBColorSpace;
    tex.wrapS=T.MirroredRepeatWrapping;
    tex.anisotropy=anisotropy;
    // 原图提供底色与细微起伏，保留柱根和梁下的顶点遮蔽。
    shaft.color.setScalar(1.18);
    shaft.map=shaft.bumpMap=tex;
    shaft.needsUpdate=true;
    invalidate();
  },undefined,()=>console.warn('圆柱沿用木色底漆'));
  loader.load('../assets/image/rough_plaster_broken-rough.webp',tex=>{
    if(stopped){tex.dispose();return}
    tex.wrapS=tex.wrapT=T.RepeatWrapping;
    tex.anisotropy=4;
    tex.repeat.set(3,2);
    for(const m of room.walls){
      m.roughnessMap=tex;
      m.roughness=1;
      m.needsUpdate=true;
    }
    invalidate();
  },undefined,()=>console.warn('沿用灰泥程序材质'));
  return ()=>{stopped=true;atlas.dispose()};
}
