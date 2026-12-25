import * as T from 'three';

// 一开间 4.60 米。起翘随檐口的出挑量变化，正脊保持水平。
// 以坡向坐标 r 和开间坐标 z 同时控制瓦面、望板、连檐与椽头。
const edge=3.22, half=2.3;
function height(r,z){
  const t=r/edge;
  return 4.98-1.71*t+.65*t*t+.155*t**4*(z/half)**6;
}

// 沿坡向放样多条折线。每一行都有自己的搭接唇口，法线不会抹平上下片的接缝。
export function tiledRoof(material,wood,distant=false){
  const positions=[],colors=[],uv=[],indices=[];
  const tint=new T.Color();
  function grid(rows,cols,reverse,sample){
    const base=positions.length/3;
    for(let j=0;j<rows;j++)for(let k=0;k<cols;k++){
      const [x,y,z,u,v,shade]=sample(j,k);
      positions.push(x,y,z);
      uv.push(u,v);
      colors.push(shade,shade,shade);
      if(j && k){
        const i=base+j*cols+k;
        if(reverse)indices.push(i-cols-1,i-1,i,i-cols-1,i,i-cols);
        else indices.push(i-cols-1,i-cols,i,i-cols-1,i,i-1);
      }
    }
  }
  const count=26,pitch=2*half/count,courses=distant?4:11;
  for(const s of [-1,1]){
    for(let i=0;i<count;i++){
      const z0=-half+i*pitch;
      // 每垄板瓦横截面下凹，筒瓦压两垄交界；左端由相邻开间共用。
      for(let j=0;j<courses;j++){
        const a=.036+(edge-.036)*j/courses,b=.036+(edge-.036)*(j+1)/courses;
        const value=.85+.08*Math.sin(i*34.14+j*7.81);
        for(const cap of [false,true]){
          const sections=distant?2:cap?6:4;
          const lip=cap?.018:.013;
          grid(distant?2:3,sections+1,s<0,(row,k)=>{
            const q=k/sections;
            const r=distant?(row?b:a):row===0?a:row===1?b+.012:b+.007;
            const z=cap?z0-.05*Math.cos(Math.PI*q):z0+pitch*q;
            const dy=cap?.003+.056*Math.sin(Math.PI*q):-.037*4*q*(1-q);
            const y=height(r,z)+dy+(distant?.005:[0,lip,-.004][row]);
            const tone=(cap?1.07:.91)*value*(row===2?.59:row===0?.83:1);
            return [s*r,y,z,z*1.6+.36*i,r*1.17,tone];
          });
        }
      }
      // 勾头端盖：用同心台阶剖面转出阳圈、凹地与中央乳钉。
      const rings=distant?[[.059,.018],[0,.018]]:[[.059,-.009],[.061,.022],[.053,.031],[.045,.03],[.041,.022],[.014,.022],[.009,.031],[0,.032]];
      grid(rings.length,distant?7:15,s>0,(j,k)=>{
        const [r,out]=rings[j],angle=k*Math.PI/(distant?3:7);
        // 勾头外圈偶有缺釉、掉角。在同一角度闭合首尾，中心乳钉保持完整。
        const chip=r>.044?Math.max(0,Math.sin(i*27.83+angle*3+s)+.39*Math.cos(5*angle)-.94):0;
        const h=(r-chip*.009)*Math.sin(angle),w=(r-chip*.009)*Math.cos(angle);
        const shade=[.75,.94,1.24,1.18,.69,.82,1.09,1.12][j]*(1-.62*chip);
        return [s*(edge+out-chip*.011),height(edge,z0)+h,z0+w,w*3+i*.32,h*3,shade];
      });
      // 滴水在两枚勾头之间，瓦舌有前后两面和折下的薄边。
      const tongue=distant?[[.019,0],[.022,1]]:[[-.004,0],[.019,0],[.027,.75],[.022,1],[.009,.98],[-.004,.04]];
      grid(tongue.length,distant?5:9,s<0,(j,k)=>{
        const f=k/(distant?2:4)-1,z=z0+pitch*(.5+.46*f);
        const [out,t]=tongue[j],d=(1-Math.abs(f));
        const rim=-.036*(1-f*f)+.013;
        const nick=Math.max(0,Math.cos(14.1*i+5*f+s)-.79)*t;
        const y=height(edge,z)+rim-t*(.033+.062*d*d)+.028*nick;
        return [s*(edge+out-.015*nick),y,z,z*2,y*2,[.69,1,.89,1.15,.68,.64][j]*(1-nick)];
      });
    }
    // 筒瓦下承着连续的苫背，檐口不能透出天空。
    grid(13,27,s<0,(i,k)=>{
      const r=i*(edge-.014)/12,z=-half+k*pitch;
      return [s*r,height(r,z)-.045,z,z,r,.52];
    });
  }
  // 厚瓦脊沿开间收口，底座两肩压入两坡瓦端。
  const ridge=[[-.152,-.09],[-.152,-.042],[-.106,-.01],[-.094,.074],
    [-.106,.097],[-.082,.135],[-.042,.158],[0,.163],[.042,.158],[.082,.135],
    [.106,.097],[.094,.074],[.106,-.01],[.152,-.042],[.152,-.09]];
  grid(2,ridge.length,true,(j,k)=>{
    const [x,h]=ridge[k],z=j?half:-half;
    return [x,4.98+h,z,k*.08,z,1.08];
  });
  const roof=new T.BufferGeometry();
  roof.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  roof.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  roof.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  roof.setIndex(indices);
  roof.computeVertexNormals();
  material.side=T.DoubleSide;
  const surface=new T.Mesh(roof,material);
  surface.name='举折瓦面与勾头';
  if(distant)return {surface};

  // 望板、封檐板共用同一剖面；端头留出滴水，正反两坡均封底。
  const deckP=[],deckUV=[],deckC=[],deckI=[];
  for(const s of [-1,1]){
    const section=[[2.22,-.108],[2.48,-.108],[2.81,-.108],[3.08,-.108],
      [3.085,-.176],[3.099,-.19],[3.148,-.19],[3.164,-.172],[3.164,-.096],
      [3.19,-.086],[3.19,-.043],[2.81,-.043],[2.48,-.043],[2.22,-.043]];
    const cols=section.length;
    for(let i=0;i<=36;i++){
      const z=half*(i/18-1);
      for(let j=0;j<cols;j++){
        const [r,h]=section[j],offset=deckP.length/3;
        const rim=j>=4 && j<=7;
        const chip=rim && i>0 && i<36?Math.max(0,Math.sin(i*8.71+s)+.51*Math.sin(i*2.03)-.86):0;
        deckP.push(s*(r-chip*.005),height(r,z)+h+chip*.009,z);
        deckUV.push((r+h)*1.6,z*.42);
        tint.setHex(j===5||j===6?0x875339:0x583427);
        const drip=1-.18*Math.max(0,Math.cos(i*7.97+s))-.16*(j===3||j===8);
        tint.multiplyScalar(drip);
        tint.r+=.088*chip;tint.g+=.067*chip;tint.b+=.031*chip;
        deckC.push(tint.r,tint.g,tint.b);
        if(i && j){
          const a=offset-cols-1,b=offset-cols,c=offset,d=offset-1;
          if(s>0)deckI.push(a,b,c,a,c,d);
          else deckI.push(a,c,b,a,d,c);
        }
      }
    }
    // 檐檩直接落在纵枋上。圆椽从檩上伸出，方飞椽伏在圆椽上。
    const purlin=new T.CylinderGeometry(.093,.093,4.6,16,1,true);
    const coords=purlin.attributes.uv;
    for(let i=0;i<coords.count;i++)coords.setY(i,coords.getY(i)*4.6*.42);
    wood(purlin.rotateX(Math.PI/2).translate(s*2.327,3.794,0),0x55362b);
    for(let i=0;i<18;i++){
      const z=half*((i+.5)/9-1);
      const start=new T.Vector3(s*2.258,3.956,z);
      const end=new T.Vector3(s*3.048,height(3.048,z)-.241,z);
      const axis=end.clone().sub(start),length=axis.length();
      const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize());
      const rafter=new T.CylinderGeometry(.057,.067,length,12);
      const uv=rafter.attributes.uv;
      for(let k=0;k<uv.count;k++)uv.setXY(k,uv.getX(k)*.61+i*.11,uv.getY(k)*length*.42);
      const mid=start.lerp(end,.5);
      wood(rafter.applyQuaternion(q).translate(mid.x,mid.y,mid.z),0x724631);
      const endcap=new T.CylinderGeometry(.043,.046,.008,12).applyQuaternion(q);
      const tip=end.clone().addScaledVector(axis,.004);
      wood(endcap.translate(tip.x,tip.y,tip.z),0xaa804d);
      // 每根飞椽的前后截面随局部坡度、檐角高度单独取值。
      const fly=new T.BoxGeometry(.516,.072,.079);
      const {position:p,uv:v}=fly.attributes;
      for(let k=0;k<p.count;k++){
        const r=2.821+p.getX(k),w=z+p.getZ(k),dy=p.getY(k);
        v.setXY(k,1.6*(dy+w),.42*r);
        p.setXYZ(k,s*r,height(r,w)-.144+dy,w);
      }
      if(s<0){
        const f=fly.index.array;
        for(let k=0;k<f.length;k+=3)[f[k],f[k+1]]=[f[k+1],f[k]];
      }
      fly.computeVertexNormals();
      wood(fly,0x774633);
    }
  }
  const soffit=new T.BufferGeometry();
  soffit.setAttribute('position',new T.Float32BufferAttribute(deckP,3));
  soffit.setAttribute('uv',new T.Float32BufferAttribute(deckUV,2));
  soffit.setAttribute('color',new T.Float32BufferAttribute(deckC,3));
  soffit.setIndex(deckI);
  soffit.computeVertexNormals();
  return {surface,soffit};
}
