import * as T from 'three';
import {mountainAir} from './mist.js';

// 三重八角攒尖塔。塔基、廊柱、飞檐和塔刹共用一份网格，窗间透出的是真实天色。
export function pagoda(atmosphere){
  const points=[],finish=[],indices=[];
  const stone=new T.Color(0x826153),timber=new T.Color(0x693827);
  const tile=new T.Color(0x414043),bronze=new T.Color(0x84603a);
  const corners=Array.from({length:8},(_,i)=>{
    const a=i*Math.PI/4+.13;
    return [Math.cos(a),Math.sin(a)];
  });
  // 各圈给出高度、半径、局部受光率和檐角升起量。只在檐角附近加密。
  function lathe(profile,color,steps=1,x=0,z=0){
    const count=8*steps;
    let previous;
    for(const [y,r,light,lift=0] of profile){
      const start=points.length/3;
      for(let i=0;i<count;i++){
        const face=Math.floor(i/steps),u=i%steps/steps;
        const a=corners[face],b=corners[(face+1)%8];
        const tip=Math.abs(2*u-1)**3;
        points.push(x+r*(a[0]+u*(b[0]-a[0])),y+lift*tip,z+r*(a[1]+u*(b[1]-a[1])));
        finish.push(color.r,color.g,color.b,light);
        if(previous!==undefined){
          const j=(i+1)%count;
          indices.push(previous+i,start+i,previous+j,previous+j,start+i,start+j);
        }
      }
      previous=start;
    }
  }
  lathe([[-1.5,2.13,.43],[.12,1.95,.8],[.18,2.03,.65],[.34,2.03,1],[.34,.01,.8]],stone);
  const floors=[.33,3.31,5.95],eaves=[2.34,5.06,7.54];
  for(let i=0;i<3;i++){
    const floor=floors[i],y=eaves[i],r=2.72-i*.32,post=r*.60;
    // 下两层有收分的内筒，最上层四面通透。柱头向外挂出斗栱，托住檐底。
    if(i<2)lathe([[floor,.83-.2*i,.56],[y,.78-.2*i,.23]],timber);
    for(const [x,z] of corners){
      lathe([[floor,.135,.63],[y-.52,.106,.42],[y-.34,.21,.36],[y-.17,.24,.24]],
        timber,1,x*post,z*post);
    }
    lathe([[floor,.01,.32],[floor,post+.16,.81],[floor+.19,post+.16,.55],[floor+.19,.01,.44]],timber);
    lathe([[y-.31,.01,.23],[y-.31,post+.29,.33],[y-.09,post+.36,.45]],timber);
    const lift=.162*r;
    const top=floors[i+1]??9.33;
    // 从檐下到瓦当先向外挑，再反弯向上收脊；坡面和檐底有各自的朝向。
    lathe([[y-.16,post+.28,.31],[y-.12,.81*r,.46,.16*lift],[y-.05,r,.64,lift],
      [y+.09,r,1,lift],[y+.12,.86*r,.92,.39*lift],[y+.22,.73*r,.88,.22*lift],
      [y+.49,.61*r,.78,.12*lift],[top,i===2?.22:post-.32,.64]],tile,6);
  }
  lathe([[9.26,.26,.73],[9.45,.24,.85],[9.58,.12,.7],[9.73,.22,.92],
    [9.91,.11,.65],[10.16,.14,1],[10.32,.064,.81],[11.22,.008,1]],bronze);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.setAttribute('finish',new T.Float32BufferAttribute(finish,4));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const material=new T.ShaderMaterial({
    uniforms:atmosphere,
    vertexShader:`
      attribute vec4 finish;
      uniform vec3 sunDirection;
      varying vec3 ink,place,glaze;
      void main(){
        vec4 world=modelMatrix*vec4(position,1.);
        place=world.xyz;
        vec3 n=normalize(mat3(modelMatrix)*normal);
        vec3 view=normalize(cameraPosition-place);
        float key=max(dot(n,sunDirection),0.);
        float sky=.5+.5*n.y;
        vec3 ambient=mix(vec3(.37,.24,.16),vec3(.46,.51,.61),sky);
        ink=finish.rgb*ambient*finish.a;
        vec3 halfDir=sunDirection+view;
        float spec=max(0.,dot(n,halfDir)*inversesqrt(max(.0001,dot(halfDir,halfDir))));
        glaze=(finish.rgb*vec3(1.9,1.14,.65)+vec3(.36,.19,.078)*pow(spec,18.))*key*finish.a;
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader:`
      ${mountainAir}
      varying vec3 ink,place,glaze;
      void main(){
        float light=cloudLight(place);
        gl_FragColor=vec4(aerialPerspective(ink+glaze*(.42+.81*light),place,light),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const tower=new T.Mesh(geometry,material);
  tower.name='烟岚古塔';
  return tower;
}
