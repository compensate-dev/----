import * as T from 'three';
import {photoFinish,dressScrolls} from './finishes.js';
import {eaveDepth,eaveHeight} from './rain.js';
import {duskLight} from './mist.js';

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
    ...room.atmosphere,
    eaveSection:{value:new T.Vector2(room.radius-eaveDepth,eaveHeight)}
  };
  const seen=new Set();
  const waterside=new Set(['美人靠与挂落','木纹圆柱','青石柱础','栗色木构']
    .map(name=>room.panel.getObjectByName(name).material));
  room.world.traverse(mesh=>{
    const mat=mesh.material;
    if(!mesh.isMesh || !(mat?.isMeshStandardMaterial || mat?.isMeshLambertMaterial) || seen.has(mat))return;
    seen.add(mat);
    const prev=mat.onBeforeCompile.bind(mat);
    const key=mat.customProgramCacheKey();
    const bounce=waterside.has(mat);
    mat.customProgramCacheKey=()=>key+(bounce?'-sun-water':'-sun-air');
    mat.onBeforeCompile=(shader,renderer)=>{
      prev(shader,renderer);
      Object.assign(shader.uniforms,uniforms);
      if(bounce)Object.assign(shader.uniforms,room.mirror.bounce);
      shader.vertexShader=`varying vec3 airPosition;\n${shader.vertexShader}`.replace('#include <project_vertex>',`
        #include <project_vertex>
        vec4 airVertex=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          airVertex=instanceMatrix*airVertex;
        #endif
        airPosition=(modelMatrix*airVertex).xyz;`);
      // 云只过滤太阳的直射，不调暗灯火；透射枫叶和雨后石板共用这次取光。
      const floor=mat===room.floorMat;
      const directional='getDirectionalLightInfo( directionalLight, directLight );';
      let lighting=T.ShaderChunk.lights_fragment_begin.replace(directional,`${directional}
        directLight.color*=mix(vec3(.54,.61,.74),vec3(1.21,1.16,1.07),sunBreak);`);
      if(floor)lighting=lighting.replace('directionalLightShadow.shadowRadius,',
        'floorPenumbra(directionalLightShadow.shadowMapSize.x),');
      shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_begin>',`
        float sunBreak=cloudLight(airPosition);
        ${lighting}`);
      shader.fragmentShader=`varying vec3 airPosition;
        ${duskLight}
        uniform sampler2D sunDepth;
        uniform mat4 sunView;
        uniform vec2 eaveSection;
        ${bounce?`uniform sampler2D poolWaves;
        uniform vec4 poolFlow;
        uniform float poolHeight;
        // 由木作反推斜阳在池上的反射点。树影或屋檐遮住该处时只留下漫反光。
        vec3 waterBounce(vec3 n,float inward,float cover){
          vec3 path=vec3(sunDirection.x,-sunDirection.y,sunDirection.z);
          vec3 p=airPosition+path*((airPosition.y-poolHeight)/sunDirection.y);
          float bank=1.-smoothstep(eaveSection.x-.24,eaveSection.x+.7,length(p.xz));
          float facing=max(0.,dot(n,path));
          float wash=max(0.,inward-.58*n.y)*(1.-smoothstep(.8,3.2,cover));
          vec3 fill=vec3(.125,.182,.177)*wash;
          if(bank*facing<.001)return fill;
          vec3 q=(sunView*vec4(p,1.)).xyz*.5+.5;
          float light=smoothstep(-.001,.001,texture2D(sunDepth,q.xy).r-q.z);
          vec2 uv=(p.xz-poolFlow.zw)*vec2(.17,.125);
          vec3 swell=textureLod(poolWaves,uv,1.4).rgb-.5;
          float ripple=textureLod(poolWaves,uv*2.4+.09*swell.rg+.15*poolFlow.zw,1.8).b;
          float glint=smoothstep(.28,.83,ripple+.55*swell.b);
          return fill+vec3(1.,.67,.356)*bank*facing*light*(.36+.88*cloudLight(p))*(.14+1.12*glint*glint);
        }`:''}
        ${floor?`float floorPenumbra(float resolution){
          vec3 q=(sunView*vec4(airPosition,1.)).xyz*.5+.5;
          vec2 texel=vec2(1.5/${size}.0,0.);
          vec4 delta=q.zzzz-vec4(texture2D(sunDepth,q.xy+texel.xy).r,texture2D(sunDepth,q.xy-texel.xy).r,
            texture2D(sunDepth,q.xy+texel.yx).r,texture2D(sunDepth,q.xy-texel.yx).r);
          float gap=dot(max(delta,vec4(0.)),vec4(${(light.far-light.near).toFixed(4)}))/
            max(1.,dot(step(vec4(.0001),delta),vec4(1.)));
          return clamp((.014+.012*gap)*resolution/${(light.right-light.left).toFixed(4)},.8,3.8);
        }`:''}
        ${shader.fragmentShader}`.replace('#include <lights_fragment_end>',`
        // 从当前位置看檐口的仰角决定可见天空的比例。只衰减间接照明，
        // 保留直射、宫灯的距离衰减，以及纸面和灯纱本身的亮度。
        float radial=length(airPosition.xz);
        float cover=radial-eaveSection.x;
        float clearance=max(.12,eaveSection.y-airPosition.y);
        float openSky=.5-.5*cover*inversesqrt(cover*cover+clearance*clearance);
        vec3 surfaceNormal=inverseTransformDirection(normal,viewMatrix);
        float inward=dot(surfaceNormal.xz,-airPosition.xz/max(radial,.01));
        float shelter=smoothstep(-.85,1.25,cover)*(1.-smoothstep(eaveSection.y-.24,eaveSection.y+.25,airPosition.y));
        float windowLight=max(0.,inward)*clearance/(clearance+max(0.,cover));
        float skyFill=mix(1.,.34+1.05*openSky+.48*windowLight,shelter);
        #ifdef RE_IndirectDiffuse
          irradiance*=skyFill;
          iblIrradiance*=skyFill;
          vec3 windowTint=mix(vec3(.24,.325,.41),vec3(.64,.366,.213),
            sunBreak*max(0.,dot(surfaceNormal,sunDirection)));
          irradiance+=shelter*(windowTint*windowLight+
            vec3(.26,.146,.08)*max(-surfaceNormal.y,0.));
          ${bounce?'irradiance+=waterBounce(surfaceNormal,inward,cover);':''}
        #endif
        #ifdef RE_IndirectSpecular
          radiance*=mix(1.,.25+1.16*openSky+.35*windowLight,shelter);
        #endif
        #include <lights_fragment_end>
      `).replace('#include <fog_fragment>','').replace('#include <tonemapping_fragment>',`
        // 先在线性光下染上庭中的薄霭，再显影；倒影和无后处理的设备也使用相同霞色。
        #if defined(USE_FOG) && defined(FOG_EXP2)
          vec3 airRay=normalize(airPosition-cameraPosition);
          float hazeDepth=fogDensity*vFogDepth;
          vec3 haze=.49*duskHaze(airRay,sunBreak,.27);
          gl_FragColor.rgb=mix(gl_FragColor.rgb,haze,1.-exp(-hazeDepth*hazeDepth));
        #endif
        #include <tonemapping_fragment>
      `);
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
  return {uniforms,dispose(){stopped=true;atlas.dispose()}};
}
