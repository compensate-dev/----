import * as T from 'three';

// 以观庭第一眼的落日为构图基准。雁阵在远山前的真实空间中飞过，
// 漫游、转身和水面倒影看到的是同一群雁，檐角和枫枝自然遮挡。
export function wildGeese(sunward){
  const distance=38;
  const x=distance-13.79,z=distance*sunward.z/sunward.x;
  const y=1.69+distance*sunward.y/sunward.x;
  // 相对日心的横向、竖向偏移，前后错位和翼展。两翼疏密不同，末端留两只掉队的。
  const flock=[
    [.115,.009,0,1.04],[.068,.026,1.1,.94],[.021,.016,1.9,1.1],
    [-.036,.004,.9,.92],[-.083,.003,1.6,.83],[-.122,-.027,2.3,.98],
    [-.176,-.033,3.2,.78],[-.222,-.058,3.9,.89],[-.286,-.065,4.8,.78],
    [.055,-.031,-.7,.94],[-.013,-.05,-1.6,.85],[-.082,-.081,-2.4,.76],
    [-.253,-.125,2.1,.72],[-.315,-.138,3.7,.68]
  ];
  const indices=[];
  // 从肩到翼尖依次收窄。翼根和掌羽错相，掠飞时仍保留弯折的翼肘。
  const profile=[[0,.058],[.22,.072],[.51,.064],[.79,.036],[1,0]];
  const wing=profile.length*2,stride=wing*2+4;
  for(let base=0;base<flock.length*stride;base+=stride){
    for(const start of [base,base+wing]){
      for(let i=start+2;i<start+wing;i+=2){
        indices.push(i-2,i-1,i,i,i-1,i+1);
      }
    }
    const i=base+2*wing;
    indices.push(i,i+1,i+2,i,i+2,i+3);
  }
  const geometry=new T.BufferGeometry();
  const p=new T.BufferAttribute(new Float32Array(flock.length*stride*3),3).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position',p);
  geometry.setIndex(indices);
  const birds=new T.Mesh(geometry,new T.MeshBasicMaterial({
    color:0x39201b,side:T.DoubleSide,fog:false
  }));
  birds.name='归雁横秋';
  birds.userData.update=t=>{
    const angle=t*.009,c=Math.cos(angle),s=Math.sin(angle);
    birds.position.set(c*x-s*z,y+1.04*Math.sin(angle*1.9),s*x+c*z);
    birds.rotation.y=-angle;
    let k=0;
    for(let i=0;i<flock.length;i++){
      const [u,v,d,span]=flock[i],phase=i*2.39996;
      const beat=t*(4.32+.41*Math.sin(phase))+phase;
      const effort=.5+.5*Math.sin(.73*t+phase);
      const h=v*(distance+d)+d*sunward.y/sunward.x+.14*Math.sin(.63*t+phase);
      const side=u*(distance+d)+d*sunward.z/sunward.x+.22*Math.cos(.46*t+phase);
      const bank=.065*Math.sin(.8*t+phase);
      for(const sign of [-1,1]){
        for(const [r,width] of profile){
          const lift=.075+.125*Math.sin(Math.PI*r)+(.09+.146*effort)*Math.sin(beat-r*.94);
          const tip=span*r;
          const height=h+tip*(lift+bank*sign);
          const lateral=side+sign*tip*(.51-.29*lift*lift);
          p.setXYZ(k++,d-.1*tip,height+width*span,lateral);
          p.setXYZ(k++,d+.08*tip,height-width*span,lateral);
        }
      }
      p.setXYZ(k++,d-.14*span,h+.017*span,side-.072*span);
      p.setXYZ(k++,d+.013*span,h+.049*span,side);
      p.setXYZ(k++,d+.23*span,h-.068*span,side+.126*span);
      p.setXYZ(k++,d+.036*span,h-.115*span,side);
    }
    p.needsUpdate=true;
  };
  birds.userData.update(0);
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius+=.8;
  return birds;
}
