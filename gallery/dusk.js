import * as T from 'three';

const sunward=new T.Vector3(1,.41,.215).normalize();

// 天光同时给天空和材质的环境反射采样；太阳的直射光单独投影。
function eveningSky(){
  const w=512,h=256;
  const data=new Uint16Array(w*h*4);
  const high=new T.Color('#4d6689'),low=new T.Color('#ff9966'),ground=new T.Color('#402d28');
  const ember=new T.Color('#ffac52'),light=new T.Color('#ffebbc');
  const color=new T.Color(),glow=new T.Color(),dir=new T.Vector3();
  for(let y=0;y<h;y++){
    const a=(y/h-.5)*Math.PI;
    for(let x=0;x<w;x++){
      const b=(x/w-.5)*Math.PI*2;
      dir.set(Math.cos(a)*Math.cos(b),Math.sin(a),Math.cos(a)*Math.sin(b));
      const t=Math.max(0,dir.dot(sunward));
      color.copy(low).lerp(dir.y<0?ground:high,Math.min(1,Math.sqrt(Math.abs(dir.y)*1.5)));
      color.multiplyScalar(1.07);
      color.add(glow.copy(ember).multiplyScalar(.88*t**18+2*t**170));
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
        vec3 litCloud=mix(vec3(.63,.26,.16),vec3(2.85,1.38,.54),pow(mu,8.));
        sky=mix(sky,litCloud,.51*smoothstep(.45,.73,cloud));
        sky+=vec3(8.,4.,1.3)*smoothstep(.99968,.99987,mu);
        gl_FragColor=vec4(sky,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  sky.frustumCulled=false;
  const sun=new T.DirectionalLight('#ffca93',5.25);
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
    const light=new T.PointLight(0xffbf7e,0,3.65,2);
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
      lamp.intensity=1.86*(1-T.MathUtils.smoothstep(Math.abs(place-edge),.75,1.5));
    }
  };
  return {sun,environment,sky,illuminate};
}

// 石砖和池面共享一次低分辨率镜像渲染。反射相机只看 0 层，防止反射面递归取样。
export function createReflection(gl){
  const target=new T.WebGLRenderTarget(1,1,{
    type:gl.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType,
    minFilter:T.LinearMipmapLinearFilter,generateMipmaps:true
  });
  const reflected=new T.PerspectiveCamera(),projection=new T.Matrix4();
  function attach(material,water){
    material.customProgramCacheKey=()=>water?'ink-pond':'ink-stone';
    material.onBeforeCompile=shader=>{
      shader.uniforms.uReflection={value:target.texture};
      shader.uniforms.uReflectedView={value:projection};
      shader.vertexShader=`varying vec3 vPlace;\n${shader.vertexShader}`.replace('#include <project_vertex>',`
        #include <project_vertex>
        vPlace=(modelMatrix*vec4(transformed,1.)).xyz;
      `);
      shader.fragmentShader=`varying vec3 vPlace;
        uniform mat4 uReflectedView;
        uniform sampler2D uReflection;
        ${shader.fragmentShader}`.replace('#include <opaque_fragment>',`
        vec4 reflectedPosition=uReflectedView*vec4(vPlace,1.);
        vec2 mirrorUv=reflectedPosition.xy/reflectedPosition.w*.5+.5;
        float incidence=1.-clamp(normalize(cameraPosition-vPlace).y,0.,1.);
        ${water?`
          vec2 q=vPlace.xz;
          vec2 wave=vec2(sin(dot(q,vec2(8.,16.))+sin(q.y*10.)),
            sin(dot(q,vec2(-19.,42.))+sin(q.x*6.)));
          wave+=.58*sin(q.yx*58.+q.xy*25.+wave*1.8);
          mirrorUv+=wave*vec2(.0027,.0055);
          vec3 reflection=textureLod(uReflection,mirrorUv,.9+.25*wave.x).rgb;
          outgoingLight=mix(outgoingLight*vec3(.67,.94,1.),reflection,.32+.59*pow(incidence,2.));
        `:`
          vec3 stoneNormal=inverseTransformDirection(normal,viewMatrix);
          float polish=(1.-smoothstep(.32,.8,roughnessFactor))*smoothstep(.22,.82,vColor.g);
          mirrorUv+=stoneNormal.xz*vec2(.04,.085);
          vec3 reflection=textureLod(uReflection,mirrorUv,1.3+roughnessFactor*3.3).rgb;
          outgoingLight+=reflection*(.092+.39*pow(incidence,3.))*polish*max(0.,stoneNormal.y);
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
    reflected.position.y*=-1;
    reflected.rotation.set(-camera.rotation.x,camera.rotation.y,0,'YXZ');
    reflected.updateMatrixWorld();
    projection.multiplyMatrices(reflected.projectionMatrix,reflected.matrixWorldInverse);
    const previous=renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    try { renderer.render(scene,reflected); }
    finally { renderer.setRenderTarget(previous); }
  }
  return {attach,render,dispose:()=>target.dispose()};
}
