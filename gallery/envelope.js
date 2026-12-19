import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

// 里外两皮灰墙在窗洞处折返，前皮的 UV 与墙面遮蔽烘焙的坐标保持一致。
export function enclosure(panel,wallMat){
  const faces=[],wood=[],stone=[];
  const zCuts=[-2.3,-1.66,-1.02,1.02,1.66,2.3],yCuts=[0,.84,2.82,3.85];
  for(let i=0;i<5;i++)for(let j=0;j<3;j++){
    if((i===1||i===3)&&j===1)continue;
    const z=zCuts[i],y=yCuts[j],w=zCuts[i+1]-z,h=yCuts[j+1]-y;
    for(const s of [-1,1]){
      const g=new T.PlaneGeometry(w,h).rotateY(s*Math.PI/2).translate(s>0?-2.5:-2.67,y+h/2,z+w/2);
      const {position:p,uv}=g.attributes;
      for(let k=0;k<p.count;k++)uv.setXY(k,.5-p.getZ(k)/4.6,p.getY(k)/3.85);
      faces.push(g);
    }
  }
  const wall=new T.Mesh(mergeGeometries(faces),wallMat);
  wall.name='石灰墙身与窗洞';
  // 转角平接。石材按米投影，木料从横截面向长轴展开；端面抛光略有区别。
  function piece(bin,x,y,z,w,h,d,tone,bevel=.004,wear=0){
    const g=new RoundedBoxGeometry(w,h,d,1,bevel);
    const {position:p,uv,normal:n}=g.attributes,colors=[];
    const color=new T.Color(tone);
    for(let k=0;k<p.count;k++){
      const a=p.getX(k),b=p.getY(k),c=p.getZ(k);
      const top=Math.abs(n.getY(k))>.72,side=Math.abs(n.getX(k))>.72;
      if(bin===stone){
        const pit=Math.max(0,1-Math.abs(c+d*.31)/.19)*Math.max(0,-a/w*2)*Math.max(0,b/h*2);
        p.setY(k,b-wear*pit);
        uv.setXY(k,(side||top?z+c:a+x)*1.15,(top?x+a:b+y)*1.15);
      }else{
        const vertical=h>Math.max(w,d);
        uv.setXY(k,(side?(vertical?c:b):a)*1.6+z,(vertical?b:c)*.42+y);
      }
      const damp=bin===stone?T.MathUtils.smoothstep(y+b,-.5,.05):1;
      const shade=(.62+.38*damp)*(.89+.11*(b/h+.5));
      colors.push(color.r*shade,color.g*shade,color.b*shade);
    }
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    bin.push(g.translate(x,y,z));
  }
  for(const sign of [-1,1]){
    const mid=1.34*sign;
    for(const side of [-1,1]){
      piece(wood,-2.575,1.83,mid+side*.331,.256,2.1,.052,0x613d2d);
      piece(wood,-2.575,1.83+side*1.011,mid,.256,.053,.612,0x624330);
      piece(wood,-2.708,1.83,mid+side*.342,.041,2.16,.067,0x75432b);
      piece(wood,-2.691,1.83,mid+side*.114,.038,1.956,.026,0x573829);
    }
    for(const dy of [-.63,0,.63])piece(wood,-2.671,1.83+dy,mid,.027,.028,.64,0x523327);
    piece(wood,-2.696,.789,mid,.191,.092,.856,0x664029,.009);
    piece(wood,-2.692,2.875,mid,.154,.102,.86,0x5d3a2b,.007);
  }
  piece(wood,-2.693,3.487,0,.13,.247,4.6,0x563329,.009);
  piece(wood,-2.7,1.671,-2.3,.141,3.362,.188,0x684031,.011);
  // 台明绕建筑外缘收阶，通长阶石分条错缝；超出地坪的一级为沿墙检修平台。
  for(let row=0;row<3;row++){
    const top=-row*.15,edge=-3.01-row*.324,depth=row?.324:.56;
    const count=row%2?5:4,span=4.6/count;
    for(let j=0;j<count;j++){
      const z=-2.3+span*(j+.5),tone=[0xa6a39b,0x999991,0x9e9d93][(j+row)%3];
      piece(stone,edge+depth/2,top-.044,z,depth,.088,span-.004,tone,.009,.005);
      piece(stone,edge+depth/2+.013,(top-.088-.46)/2,z,depth-.026,top+.372,span-.003,0x777970,.004);
    }
  }
  const stair=new T.Mesh(mergeGeometries(stone),panel.getObjectByName('青石勒脚').material);
  stair.name='外台明与踏跺';
  const trim=new T.Mesh(mergeGeometries(wood),panel.getObjectByName('槛窗与挂落').material);
  trim.name='窗洞内衬与外檐木作';
  panel.add(wall,trim,stair);
  return wall;
}

// 每四间合为一个裁剪单元。静态木石用实例矩阵；灯、挂轴、每间独立投影的地面仍可单独运动。
export function instanceBays(panel,bays,world,pickables,taper,radius){
  const sources=panel.children.filter(o=>o.isMesh && o.name!=='青石铺墁' && o.name!=='石灰墙身与窗洞'
    && o.castShadow && !o.morphTargetInfluences);
  for(const source of sources){
    const far=source.userData.distant;
    if(far)taper(far,radius);
    const width=far?2:4;
    for(let i=0;i<bays.length;i+=width){
      const chunk=bays.slice(i,i+width);
      const center=new T.Vector3();
      for(const {group} of chunk)center.add(group.position);
      center.divideScalar(chunk.length);
      const make=geometry=>{
        const mesh=new T.InstancedMesh(geometry,source.material,chunk.length);
        mesh.name=source.name;
        mesh.castShadow=mesh.receiveShadow=true;
        chunk.forEach(({group},k)=>{
          const matrix=group.matrix.clone().premultiply(new T.Matrix4().makeTranslation(-center.x,0,-center.z));
          mesh.setMatrixAt(k,matrix);
        });
        mesh.computeBoundingSphere();
        return mesh;
      };
      const batch=make(source.geometry);
      if(far){
        const lod=new T.LOD();
        lod.name='瓦作远近层次';
        lod.position.copy(center);
        lod.addLevel(batch,0);
        lod.addLevel(make(far),12,.12);
        world.add(lod);
      }else{
        batch.position.copy(center);
        world.add(batch);
        pickables.push(batch);
      }
    }
  }
}
