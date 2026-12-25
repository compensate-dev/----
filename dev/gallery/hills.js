import * as T from 'three';
import {ImprovedNoise} from 'three/addons/math/ImprovedNoise.js';
import {pagoda} from './pagoda.js';
import {mountainAir} from './mist.js';

const {sin,cos,abs,hypot,max}=Math;
const {smoothstep,lerp}=T.MathUtils;

// 山外的斜阳超出了回廊阴影相机。沿太阳在地面的投影逐行扫过山脊，
// 记录各处被上一道峰遮住的高度，薄云下的光在交界处有一段半影。
function ridgeShadows(vertices,sun){
  const n=256,step=160/n,map=new Float32Array(n*n);
  const slope=sun.y/hypot(sun.x,sun.z),dx=sun.x/sun.y*slope,dz=sun.z/sun.y*slope;
  const cells=new Uint32Array(vertices.length/3);
  for(let i=0;i<cells.length;i++){
    const x=vertices[3*i],z=vertices[3*i+2];
    const u=Math.floor((x*dx+z*dz+80)/step),v=Math.floor((z*dx-x*dz+80)/step);
    const k=cells[i]=v*n+u;
    map[k]=max(map[k],vertices[i*3+1]);
  }
  for(let v=0;v<n;v++){
    for(let k=(v+1)*n-2;k>=v*n;k--)map[k]=max(map[k],map[k+1]-step*slope);
  }
  const shadow=new Float32Array(cells.length);
  for(let i=0;i<cells.length;i++){
    const k=cells[i],level=(map[k-n]+2*map[k]+map[k+n])*.25;
    shadow[i]=1-smoothstep(level-vertices[i*3+1],.12,1.95);
  }
  return new T.BufferAttribute(shadow,1);
}

// 山势随方位分成几组。各层山脚错开收坡，坡尽处退到视线下方，留出开阔天际。
function ridgeGroup(a,layer){
  const range=(bearing,core,edge)=>{
    const d=abs(Math.atan2(sin(a-bearing),cos(a-bearing)));
    return 1-smoothstep(d,core,edge);
  };
  const shift=(layer-1)*.067;
  return max(range(-.81+shift,.32,.73),range(.88-shift,.12,.43),
    range(2.1+shift,.23,.57),range(-2.5-shift,.15,.47));
}

function relief(sun,tower){
  const noise=new ImprovedNoise(),f=(x,z,s)=>noise.noise(x*s,z*s,2.73);
  const points=[],faces=[],layers=[];
  const small=matchMedia('(pointer:coarse)').matches;
  const columns=small?640:1024;
  const rings=[-14,-11,-9,-7.5,-6,-5,-4,-3,-2.1,-1.4,-.8,-.35,0,.39,.92,1.8,3,4.2];
  for(const [layer,radius,base] of [[0,51,11.2],[1,61,16.7],[2,71,22.2]]){
    const start=points.length/3;
    for(let i=0;i<columns;i++){
      const a=i*2*Math.PI/columns,c=cos(a),s=sin(a);
      const mass=ridgeGroup(a,layer);
      const mx=c*radius,mz=s*radius;
      const peak=base+7.8*f(mx,mz,.052)+3.9*f(mx,mz,.106)+1.8*f(mx,mz,.229);
      const shift=1.9*Math.tanh(1.63*f(mx+7,mz-8,.107)+.39*f(mx,mz,.44));
      for(let j=0;j<rings.length;j++){
        const d=rings[j],r=radius+d+shift*(1-smoothstep(abs(d),1,4.2));
        const x=c*r,z=s*r;
        const ribs=2.65*f(x,z,.218)+1.26*f(x,z,.49)+.72*f(x,z,1.16)+.37*f(x,z,2.27);
        const cut=d<0?smoothstep(-d,-.85,15.2):smoothstep(d,-.65,4.55);
        let y=lerp(-2,peak+ribs,mass*(1-cut));
        if(layer===1){
          // 石台埋进局部缓坡，周围的碎石逐渐过渡到原有起伏。
          const distance=hypot(x-tower.x,z-tower.z);
          const shoulder=smoothstep(distance,1.85,7.2);
          y=lerp(tower.y-.055-.03*distance+.08*ribs,y,shoulder)
            +1.65*ribs*shoulder*(1-shoulder);
        }
        const p=points.length/3,q=start+((i+1)%columns)*rings.length+j;
        points.push(x,y,z);
        layers.push(layer);
        if(j&&mass>0)faces.push(p-1,q-1,p,p,q-1,q);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('mountain',new T.Float32BufferAttribute(layers,1));
  g.setAttribute('sunlight',ridgeShadows(points,sun));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}

export function hills(atmosphere){
  const sunward=atmosphere.sunDirection.value;
  const tower=new T.Vector3(61*cos(-.696),16.7,61*sin(-.696));
  const material=new T.ShaderMaterial({
    uniforms:{...atmosphere,tower:{value:tower}},
    vertexShader:`
      attribute float sunlight,mountain;
      varying vec3 place,slope;
      varying float layer,lit;
      void main(){
        layer=mountain;
        lit=sunlight;
        slope=normal;
        place=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      ${mountainAir}
      uniform vec3 tower;
      varying vec3 place,slope;
      varying float layer,lit;
      void main(){
        vec3 n=normalize(slope);
        float light=cloudLight(place);
        float sunlit=lit*(.42+.81*light);
        float day=sunlit*max(0.,dot(n,sunDirection));
        float grain=texture(weather,place*.13).r;
        vec3 rock=mix(vec3(.026,.021,.028),vec3(.104,.063,.041),smoothstep(.32,.68,grain));
        rock*=.55+.49*max(0.,n.y)+.24*dot(n,vec3(.48,.42,.76));
        // 只让越过谷雾并朝向夕阳的山肩接到金光。
        float crest=smoothstep(10.7,14.,place.y-4.5*layer+(grain-.5)*1.9);
        rock+=vec3(.31,.135,.047)*day*(.5+.8*grain);
        rock+=vec3(.67,.284,.065)*crest*sunlit*smoothstep(-.12,.6,dot(n,sunDirection));
        // 塔基接触影和背日坡投影，塔尖不会在雾中投出一根硬黑线。
        vec2 delta=place.xz-tower.xz;
        float run=max(0.,-dot(delta,normalize(sunDirection.xz)));
        float axis=length(delta+run*normalize(sunDirection.xz));
        float shade=(1.-smoothstep(.75,2.24+run*.14,axis))*(1.-smoothstep(2.,9.,run));
        rock*=1.-.48*shade*(1.-abs(layer-1.));
        gl_FragColor=vec4(aerialPerspective(rock,place,light),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const landscape=new T.Mesh(relief(sunward,tower),material);
  landscape.name='暮山与远塔';
  const pavilion=pagoda(atmosphere);
  pavilion.scale.setScalar(.745);
  pavilion.position.copy(tower);
  landscape.add(pavilion);
  return landscape;
}
