import * as T from 'three';
import {mountainAir} from './mist.js';

// 周期性三维密度场。生成一次，天空、山岚和镜像共用，转过整圈也不会出现接缝。
export function weatherVolume(){
  const size=64,field=new Float32Array(size**3);
  let seed=7937;
  const {lerp}=T.MathUtils;
  for(const [n,weight] of [[4,.46],[8,.26],[16,.15],[32,.085],[64,.045]]){
    const grid=Float32Array.from({length:n**3},()=>{
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      return seed/4294967296;
    });
    const cell=Array.from({length:size},(_,i)=>{
      const k=i*n/size,a=Math.floor(k),u=k-a;
      return [a,(a+1)%n,u*u*(3-2*u)];
    });
    let k=0;
    for(const [z0,z1,w] of cell)for(const [y0,y1,v] of cell){
      const a=(z0*n+y0)*n,b=(z0*n+y1)*n,c=(z1*n+y0)*n,d=(z1*n+y1)*n;
      for(const [x0,x1,u] of cell){
        const lo=lerp(lerp(grid[a+x0],grid[a+x1],u),lerp(grid[b+x0],grid[b+x1],u),v);
        const hi=lerp(lerp(grid[c+x0],grid[c+x1],u),lerp(grid[d+x0],grid[d+x1],u),v);
        field[k++]+=weight*lerp(lo,hi,w);
      }
    }
  }
  const texture=new T.Data3DTexture(Uint8Array.from(field,x=>Math.round(255*x)),size,size,size);
  texture.format=T.RedFormat;
  texture.wrapS=texture.wrapT=texture.wrapR=T.RepeatWrapping;
  texture.minFilter=texture.magFilter=T.LinearFilter;
  texture.needsUpdate=true;
  return texture;
}

export function sunset(atmosphere){
  const material=new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    defines:{CLOUD_STEPS:matchMedia('(pointer:coarse)').matches?4:7},
    uniforms:atmosphere,
    vertexShader:`varying vec3 dir;
      void main(){
        dir=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position.z=gl_Position.w;
      }`,
    fragmentShader:`
      ${mountainAir}
      varying vec3 dir;
      float field(vec3 p){return texture(weather,p).r;}
      void main(){
        vec3 d=normalize(dir);
        float r=length(d-sunDirection);
        float warm=exp(-1.68*r*r),aureole=exp(-11.*r*r);
        float h=max(.08,d.y);
        vec3 wind=cloudDrift();
        // 高层卷云被风拉出细丝，底部随大尺度气流弯折。近层积云另算厚度。
        vec3 highPoint=cameraPosition+d*((310.-cameraPosition.y)/h);
        vec3 cirrus=highPoint*vec3(.0028,.003,.0011)+wind*.65;
        float fold=field(cirrus*.59)-.5;
        cirrus.z+=fold*.17;
        float lace=.51*field(cirrus)+.32*field(cirrus*3.37+wind)+.17*field(cirrus*8.41);
        vec3 low=mix(vec3(.53,.238,.177),vec3(1.32,.205,.043),warm);
        vec3 high=mix(vec3(.052,.092,.174),vec3(.60,.096,.054),warm);
        vec3 sky=mix(low,high,smoothstep(.085,.81,h+.29*(lace-.5)));
        vec3 gold=mix(vec3(.86,.403,.234),vec3(2.04,.655,.153),warm);
        float veil=smoothstep(.444,.61,lace+.18*fold);
        sky=mix(sky,mix(vec3(.41,.215,.243),gold,.22+.64*warm),veil*.43);
        sky+=vec3(.61,.255,.059)*aureole*(.68+.56*lace);
        // 日心透亮，越到边缘越偏朱红。高空水汽软化日缘，薄云在轮廓内外连续移动。
        float elevation=smoothstep(-.113,.12,d.y-sunDirection.y);
        vec3 vault=d*vec3(4.6,22.,1.65)+wind*2.3;
        float gauze=.6*field(vault)+.28*field(vault*2.71+wind)+.12*field(vault*6.4);
        float limb=r+.004*(lace-.5)+.0018*(gauze-.5);
        float radius=.104;
        float disk=1.-smoothstep(radius-.005,radius+.005+.011*(1.-elevation),limb);
        float center=sqrt(max(0.,1.-limb*limb/(radius*radius)));
        vec3 solar=mix(vec3(1.06,.022,.004),vec3(2.36,.143,.017),pow(center,3.3));
        solar+=vec3(.32,.088,.014)*(1.-elevation);
        float aurea=exp(-34.*abs(limb-radius));
        sky+=vec3(.46,.078,.018)*aurea;
        sky=mix(sky,solar,disk);
        float threads=smoothstep(.444,.624,.32*lace+.68*gauze);
        sky=mix(sky,gold,(.16+.29*warm)*threads*(1.-.62*disk*elevation));
        // 在一段真实厚度内，从近到远积累透射率。沿太阳方向再取样判断云自身的遮光。
        vec3 start=(cameraPosition+d*((113.-cameraPosition.y)/h))*cloudScale+wind;
        vec3 span=d*(29./h)*cloudScale;
        vec3 sunlight=sunDirection*cloudScale*22.;
        vec3 scatter=vec3(0.);
        float transmittance=1.;
        vec3 shade=mix(vec3(.074,.076,.126),vec3(.42,.082,.049),warm);
        for(int i=0;i<CLOUD_STEPS;i++){
          float t=(float(i)+.5)/float(CLOUD_STEPS);
          vec3 p=start+t*span;
          float density=cloudDensity(p);
          float edge=abs(2.*t-1.);
          float water=smoothstep(.436,.621,density-.095*edge*edge);
          float shadow=field(p+sunlight);
          float light=clamp(.46+3.75*(density-shadow)+.41*t-.58*water,0.,1.);
          float rim=(1.-water)*(.25+.75*light)*(.24+.76*warm);
          vec3 cloud=mix(shade,gold,light*light);
          cloud+=vec3(.87,.32,.076)*rim+vec3(.52,.221,.061)*aureole*(1.-water);
          float absorbed=1.-exp(-water*3.18/float(CLOUD_STEPS));
          scatter+=transmittance*absorbed*cloud;
          transmittance*=1.-absorbed;
        }
        // 在太阳方向，穿过薄云的直射红光强于云体自身散射，厚云仍会遮住日面。
        float direct=disk*(.27+.67*elevation)*smoothstep(.025,.56,transmittance);
        sky=mix(sky,sky*transmittance+scatter,(1.-direct)*smoothstep(.08,.21,d.y));
        gl_FragColor=vec4(valleyMist(sky,d,95.),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const sky=new T.Mesh(new T.SphereGeometry(65,48,24),material);
  sky.frustumCulled=false;
  // 先由实景写入深度，只在枝叶和檐角之间的空隙计算云层。
  sky.renderOrder=10;
  return sky;
}
