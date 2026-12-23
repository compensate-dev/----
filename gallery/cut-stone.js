import {windX,windZ} from './wind.js';

// 覆盆、方座与条石共用一块石料。按米从三个面投影，圆弧转到压边时石脉不断开。
const varyings=`varying vec4 cutPlace,cutFace;\n`;
export function dressStone(material){
  const previous=material.onBeforeCompile.bind(material);
  const key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+'-cut-stone';
  material.onBeforeCompile=(shader,renderer)=>{
    previous(shader,renderer);
    shader.vertexShader=(varyings+shader.vertexShader).replace('#include <uv_vertex>',`
      #include <uv_vertex>
      vec2 cutAxis=vec2(1.,0.);
      #ifdef USE_INSTANCING
        cutAxis=instanceMatrix[0].xz;
      #endif
      cutPlace=vec4(position,fract(dot(cutAxis,vec2(3.79,5.53))));
      cutFace=vec4(normal,dot(cutAxis,vec2(${-windX},${-windZ})));`);
    shader.fragmentShader=(varyings+shader.fragmentShader)
      .replace('#include <map_fragment>',`
        vec3 cutP=cutPlace.xyz,cutN=normalize(cutFace.xyz);
        float cutSeed=cutPlace.w;
        float cutBed=.5;
        vec2 cutGrit=vec2(.5,.84);
        #ifdef USE_MAP
          vec3 cutW=cutN*cutN;
          cutW*=cutW;
          cutW/=dot(cutW,vec3(1.));
          vec3 cutQ=cutP*(.77+.19*cutSeed)+vec3(.52,1.37,.75)*cutSeed;
          mat2 cutTurn=mat2(.986,.167,-.167,.986);
          vec2 cutX=cutTurn*cutQ.zy,cutY=cutTurn*cutQ.xz,cutZ=cutTurn*cutQ.xy;
          vec3 cutPhoto=texture2D(map,cutX).rgb*cutW.x+texture2D(map,cutY).rgb*cutW.y
            +texture2D(map,cutZ).rgb*cutW.z;
          // 将原石照片里的深阴影压回石色，棱角的实际受光交给灯和斜阳。
          cutBed=clamp(2.52*sqrt(cutPhoto.g),0.,1.);
          diffuseColor.rgb*=vec3(.017)+.62*min(cutPhoto,vec3(.125));
          #ifdef USE_ROUGHNESSMAP
            cutGrit=texture2D(roughnessMap,cutX*3.83+.37).rg*cutW.x+
              texture2D(roughnessMap,cutY*3.83+.37).rg*cutW.y+
              texture2D(roughnessMap,cutZ*3.83+.37).rg*cutW.z;
          #endif
        #endif`)
      .replace('#include <roughnessmap_fragment>',`
        // 法线沿石面向外散开的是磨圆的凸棱，内收处是压边或阴线。
        vec3 cutDx=dFdx(cutP),cutDy=dFdy(cutP);
        vec2 cutSpan=max(vec2(dot(cutDx,cutDx),dot(cutDy,cutDy)),vec2(1.e-6));
        float cutCurve=dot(vec2(dot(dFdx(cutN),cutDx),dot(dFdy(cutN),cutDy)),1./cutSpan);
        float cutLip=smoothstep(13.,85.,cutCurve);
        float cutGroove=smoothstep(9.,62.,-cutCurve);
        float cutUp=max(0.,cutN.y);
        float cutExposure=smoothstep(2.04,2.48,cutP.x)*smoothstep(-.27,.75,cutFace.w);
        float cutRise=1.-smoothstep(.007,.101,cutP.y+.062*(cutBed-.46)+.026*(cutGrit.r-.45));
        float cutWet=clamp(.29*cutRise+cutExposure*(.34+.39*cutUp+.21*cutRise)+
          .43*smoothstep(-.01,.14,-cutP.y),0.,1.);
        float cutDust=(.16*cutRise+.55*cutGroove)*(.53+.47*cutUp)*(1.-.69*cutWet);
        float cutQuartz=smoothstep(.59,.78,cutGrit.r)*(.28+.72*cutBed);
        // 约九毫米一道的断续细凿痕。超过像素尺度后逐渐隐去，远处不出摩尔纹。
        float cutLine=dot(cutP,vec3(91.,39.,104.))+cutSeed*7.+.52*cutBed;
        float cutTool=(1.-smoothstep(.09,.27,abs(fract(cutLine)-.5)))*smoothstep(.31,.64,cutGrit.r);
        float cutFilter=(1.-smoothstep(.15,.63,fwidth(cutLine)))*(1.-cutLip);
        float cutMark=cutTool*cutFilter;
        diffuseColor.rgb*=vec3(.95,.997,1.033)*(1.+.18*cutLip-.33*cutGroove-.13*cutMark);
        diffuseColor.rgb+=vec3(.043,.041,.034)*cutQuartz;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.057,.046,.032),cutDust);
        diffuseColor.rgb*=1.-vec3(.39,.31,.28)*cutWet;
        float roughnessFactor=clamp(roughness*cutGrit.g+.12*cutDust-.136*cutLip
          -.33*cutWet-.082*cutQuartz,.32,.97);`)
      .replace('#include <normal_fragment_maps>',`
        #ifdef USE_BUMPMAP
          // 细凿纹随灯光转动，磨过的棱和受潮表面的微起伏更浅。
          float cutHeight=.00137*cutBed+.00083*cutGrit.r;
          vec2 cutSlope=vec2(dFdx(cutHeight),dFdy(cutHeight))-
            .00022*cutFilter*vec2(dFdx(cutTool),dFdy(cutTool));
          cutSlope*=inversesqrt(cutSpan)*(1.-.37*cutWet-.26*cutLip);
          normal=perturbNormalArb(-vViewPosition,normal,clamp(cutSlope,-.18,.18),faceDirection);
        #endif`);
  };
}
