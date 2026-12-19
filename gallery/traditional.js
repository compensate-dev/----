import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// 周期噪声按整数格循环，颜色和高低共用同一组风化位置。
function finish(kind){
  const size=kind==='wood'?512:256;
  let seed=1747;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const grid=Float32Array.from({length:65536},()=>random()-.5);
  function noise(u,v,w,h=w){
    const x=u*w,y=v*h,i=Math.floor(x),j=Math.floor(y);
    const a=x-i,b=y-j,s=a*a*(3-2*a),t=b*b*(3-2*b);
    const p=i&(w-1),q=(i+1)&(w-1),r=(j&(h-1))*256,k=((j+1)&(h-1))*256;
    return (grid[r+p]*(1-s)+grid[r+q]*s)*(1-t)+(grid[k+p]*(1-s)+grid[k+q]*s)*t;
  }
  const rgb=new Uint8ClampedArray(size*size*4),rg=new Uint8ClampedArray(size*size*2);
  for(let i=0;i<size*size;i++){
    const u=(i%size)/size,v=Math.floor(i/size)/size;
    const cloud=noise(u,v,8),fine=noise(u,v,64),dust=random()-.5;
    const grit=fine*24+dust*20+cloud*38;
    const line=noise(u+fine*.005,v+cloud*.025,32,16);
    const crack=Math.max(0,1-Math.abs(line)*52)*Math.max(0,cloud*3+.1);
    let r,g,b,height,rough;
    if(kind==='wood'){
      const flow=u+.032*noise(u,v,8,2)+.005*noise(u,v,32,8);
      const grain=48*noise(flow,v,128,8)+31*noise(flow,v,64,4);
      const annual=Math.pow(.5+.5*Math.cos(2*Math.PI*(flow*28+noise(flow,v,8,2))),8);
      const bare=T.MathUtils.smoothstep(cloud+.58*noise(flow,v,32,4)+.21*fine,.15,.44);
      const l=grit*.85+grain-68*crack-annual*(13+30*bare);
      r=211+l-bare*16;g=203+l+bare*49;b=195+l+bare*42;
      height=128+grain*.67+fine*14-70*crack-31*bare-annual*23;
      rough=198+bare*42+grit*.8+annual*15;
    }else if(kind==='silk'){
      // 经纬线共用一个周期，绢缝和压条附近降低透光率。
      const warp=Math.sin(u*146*Math.PI),weft=Math.cos(v*208*Math.PI);
      const thread=warp*weft*12+noise(u,v,64,8)*29+noise(u,v,8,64)*19+dust*24;
      const x=Math.abs(2*u-1),y=Math.abs(2*v-1);
      const hot=Math.exp(-((v-.45)**2*13+x*x*.52));
      // 灯框在绢上投下软影；四角添如意式卷头，下缘留一点焦黄烟痕。
      const shoulder=Math.exp(-((y-.715)**2)*225);
      const trim=Math.exp(-((y-.528)**2)*900);
      const scroll=Math.hypot((x-.61)*.43,y-.445);
      const corner=1-T.MathUtils.smoothstep(Math.abs(scroll-.061),.005,.015);
      const light=(1-.52*x**6)*(1-.47*shoulder-.23*trim-.39*corner-.21*y**8);
      r=(170+88*hot)*light+thread;
      g=(87+134*hot)*light+thread;
      b=(34+113*hot)*light+thread;
      height=128+thread*2;rough=233+fine*19;
    }else if(kind==='tile'){
      const streak=noise(u,v,64,4)*27;
      const moss=T.MathUtils.smoothstep(cloud+fine*.5,.34,.62);
      const l=grit+streak;
      r=83+l;g=87+l+moss*17;b=89+l-moss*27;
      rough=182+grit+40*moss;height=128+grit+streak;
    }else{
      const l=grit-70*crack;
      r=121+l;g=125+l;b=124+l;
      height=128+grit-90*crack;rough=177+grit;
    }
    rgb.set([r,g,b,255],i*4);rg.set([height,rough],i*2);
  }
  function map(bytes,format){
    const tex=new T.DataTexture(new Uint8Array(bytes.buffer),size,size,format);
    tex.wrapS=tex.wrapT=T.RepeatWrapping;
    tex.generateMipmaps=tex.needsUpdate=true;
    tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.anisotropy=4;
    return tex;
  }
  const albedo=map(rgb,T.RGBAFormat),relief=map(rg,T.RGFormat);
  albedo.colorSpace=T.SRGBColorSpace;
  return new T.MeshStandardMaterial({map:albedo,bumpMap:relief,roughnessMap:relief,
    bumpScale:kind==='wood'?.002:.004,vertexColors:true});
}

function tint(g,color,scale=1){
  const rgb=new Float32Array(g.attributes.position.count*3);
  const c=new T.Color(color).multiplyScalar(scale);
  for(let i=0;i<rgb.length;i+=3)c.toArray(rgb,i);
  g.setAttribute('color',new T.BufferAttribute(rgb,3));
  return g;
}

// 前后两坡在正脊合拢，角部沿相邻开间的交线升起。板瓦托水，筒瓦压缝。
function roof(){
  const parts=[],count=26,pitch=4.6/count;
  const top=(x,z)=>4.95-1.12*Math.pow(Math.abs(x)/3.18,.69)
    +.22*Math.pow(Math.abs(z)/2.3,5)*Math.pow(Math.abs(x)/3.18,3);
  for(const sign of [-1,1])for(let j=0;j<count;j++){
    const z=-2.3+j*pitch;
    const tile=new T.PlaneGeometry(1,1,8,8);
    const {position,uv}=tile.attributes;
    for(let k=0;k<position.count;k++){
      const u=uv.getX(k),v=uv.getY(k);
      const x=sign*3.18*(sign>0?v:1-v),s=z+pitch*u;
      const profile=Math.max(0,1-((u-.5)*2)**2);
      position.setXYZ(k,x,top(x,s)-.046*profile,s);
      uv.setXY(k,u*.34+j*.19,v*3.6);
    }
    tile.computeVertexNormals();
    parts.push(tint(tile,0xffffff,.8+.17*Math.sin(j*13.4)));
    const path=new T.CatmullRomCurve3(Array.from({length:9},(_,i)=>{
      const x=sign*i*3.18/8;
      return new T.Vector3(x,top(x,z)+.012,z);
    }));
    const cap=new T.TubeGeometry(path,8,.046,6,false);
    const coords=cap.attributes.uv;
    for(let k=0;k<coords.count;k++)coords.setXY(k,coords.getY(k)*.5+j*.11,coords.getX(k)*3);
    parts.push(tint(cap,0xffffff,.95+.13*Math.sin(j*2.41)));
    const edge=sign*3.18,y=top(edge,z);
    parts.push(tint(new T.CylinderGeometry(.071,.071,.055,12).rotateZ(Math.PI/2).translate(edge,y,z),0xd1c6b4));
    parts.push(tint(new T.TorusGeometry(.049,.009,4,12).rotateY(Math.PI/2).translate(edge+sign*.03,y,z),0xfff5e3));
  }
  parts.push(tint(new T.CylinderGeometry(.118,.118,4.6,12).rotateX(Math.PI/2).translate(0,4.99,0),0xe4e1d4));
  const mat=finish('tile');mat.side=T.DoubleSide;
  const mesh=new T.Mesh(mergeGeometries(parts),mat);
  mesh.name='举折瓦面与勾头';
  return mesh;
}

// 一间内的细木作共用顶点缓冲。将截面沿折线放样，转角处斜接，避免端头互穿。
function joineryDetails(frame,bar){
  function mould(x,points,r,depth,color,closed=false){
    const section=[[-depth,-r*.68],[-depth*.68,-r],[depth*.68,-r],
      [depth,-r*.68],[depth,r*.68],[depth*.68,r],[-depth*.68,r],[-depth,r*.68]];
    const p=[],uv=[],idx=[];
    let length=0;
    const count=points.length;
    for(let i=0;i<count;i++){
      const [z,y]=points[i];
      const a=points[i?i-1:closed?count-1:0],b=points[i+1<count?i+1:closed?0:i];
      if(i)length+=Math.hypot(z-a[0],y-a[1]);
      const back=new T.Vector2(z-a[0],y-a[1]).normalize();
      const next=new T.Vector2(b[0]-z,b[1]-y).normalize();
      const tangent=back.clone().add(next).normalize();
      const scale=1/Math.max(.5,tangent.dot(i||closed?back:next));
      for(let k=0;k<8;k++){
        const [dx,d]=section[k];
        p.push(x+dx,y+tangent.x*d*scale,z-tangent.y*d*scale);
        uv.push(k*r*.9,length*.42);
        if(i||closed){
          const u=((i+count-1)%count)*8,v=i*8,j=(k+1)%8;
          idx.push(u+k,u+j,v+k,u+j,v+j,v+k);
        }
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(idx);g.computeVertexNormals();
    frame.push(tint(g,color));
  }
  const walnut=0x65432d,red=0x834634,edge=0xa16c42;
  for(const s of [-1,1]){
    const z=s*1.34;
    // 双层窗套，里口起线，外侧留出压纸的边梃。
    for(const [offset,r,x,tone] of [[.372,.014,-2.353,walnut],[.321,.009,-2.379,edge]]){
      const h=.67+offset;
      mould(x,[[z-offset,1.83-h],[z+offset,1.83-h],[z+offset,1.83+h],[z-offset,1.83+h]],r,.014,tone,true);
    }
    for(const y of [1.83-.848,1.83+.848]){
      for(let j=-2;j<=2;j++){
        const c=z+j*.111;
        mould(-2.394,[[c-.052,y],[c,y-.096],[c+.052,y],[c,y+.096]],.009,.012,red,true);
      }
    }
    // 中段步步锦，空心折角与横档相扣。
    for(const side of [-1,1])for(const sign of [-1,1]){
      const c=z+.164*side,y=1.83+.552*sign;
      mould(-2.4,[[c,y-sign*.17],[c+side*.095,y-sign*.17],
        [c+side*.095,y-sign*.079],[c+side*.045,y-sign*.079],[c+side*.045,y]],.012,.013,walnut);
    }
    for(const [y,d,w] of [[.706,.88,.14],[.678,.79,.087],[2.942,.874,.16],[2.985,.794,.092]])
      bar(frame,-2.397,y,z,w,.035,d,walnut);
    // 柱头下两层卷草挂落，外圈承接横枋，内部留透空。
    for(const [size,x,r,tone] of [[1,2.32,.042,red],[.79,2.31,.025,edge]]){
      const curve=new T.CubicBezierCurve(
        new T.Vector2(1.08,0),new T.Vector2(.93,.35),
        new T.Vector2(.29,.12),new T.Vector2(.17,.68));
      const path=curve.getPoints(10).map(v=>[s*(2.3-v.x*size),3.12-v.y*size]);
      path.push([s*2.26,3.12-.68*size]);
      mould(x,path,r,r*1.35,tone);
    }
    for(let k=0;k<4;k++){
      const c=s*(2.3-.29-k*.152);
      const length=[.326,.219,.168,.128][k];
      bar(frame,2.32,3.12-length/2,c,.065,length,.041,walnut);
    }
    // 中段垂花短柱及收分莲瓣，根部与檐枋相接。
    const profile=[[0,0],[.037,.034],[.056,.076],[.045,.104],[.076,.121],
      [.076,.142],[.051,.154],[.052,.224],[.069,.234],[.069,.262],[.054,.274],[.054,.364],[0,.364]];
    const finial=new T.LatheGeometry(profile.map(([a,b])=>new T.Vector2(a,b)),10);
    frame.push(tint(finial.translate(2.33,2.765,s*.98),red));
  }
  // 扶手下的透雕连续成带，围绕原有菱心，内外两面均有真实进深。
  for(let i=-3;i<=3;i++){
    const c=i*.595;
    mould(2.316,[[c-.238,.47],[c,.246],[c+.238,.47],[c,.694]],.016,.022,edge,true);
    for(const side of [-1,1]){
      const z=c+side*.253;
      bar(frame,2.305,.47,z,.043,.50,.021,walnut);
      for(const y of [.254,.691])bar(frame,2.311,y,z,.069,.041,.088,red);
    }
  }
}

// 椽身与飞椽沿坡向交叠。端头留在瓦口内侧，角部随每间起翘。
function rafters(parts){
  for(let i=0;i<18;i++){
    const z=4.6*((i+.5)/18-.5);
    const rise=.22*Math.pow(Math.abs(z)/2.3,5);
    const a=new T.Vector3(2.32,3.77,z);
    const b=new T.Vector3(3.108,3.668+rise,z);
    const dir=b.clone().sub(a);
    const g=new T.CylinderGeometry(.057,.066,dir.length(),10);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize()));
    const center=a.clone().lerp(b,.5);
    parts.push(tint(g.translate(center.x,center.y,center.z),0x72432e));
    const tip=new T.CylinderGeometry(.043,.043,.013,10).rotateZ(-Math.PI/2);
    parts.push(tint(tip.translate(b.x,b.y,z),0xbb925d));
    const upper=new T.BoxGeometry(.555,.072,.09).rotateZ(Math.atan2(rise*.67-.032,.555));
    parts.push(tint(upper.translate(2.89,3.764+rise*.67,z),0x5e3828));
  }
}

// 两侧槛窗让开正中的习帖；纸背使用低强度漫透光，木棂单独投影。
export function traditional(panel){
  const wood=finish('wood'),stone=finish('stone');
  const joinery=new T.MeshStandardMaterial({vertexColors:true});
  joinery.roughness=.86;
  joinery.color.setHex(0xc2b5a7);
  wood.color.setHex(0xe1d5c9);
  wood.bumpScale=.00135;
  const lantern=panel.getObjectByName('八角灯纱');
  if(lantern){
    panel.getObjectByName('灯骨').material=joinery;
    const oldSilk=lantern.material;
    const silk=finish('silk');
    silk.vertexColors=false;
    silk.color.setHex(0x725438);
    silk.bumpScale=.00042;
    silk.emissiveMap=silk.map;
    silk.emissive.setHex(0xffe2b6);
    silk.emissiveIntensity=2.08;
    lantern.material=silk;
    oldSilk.map?.dispose();
    oldSilk.dispose();
  }
  const rail=panel.children.find(m=>m.name==='美人靠与挂落');
  const timber=panel.children.find(m=>m.name==='栗色木构');
  const bronze=panel.children.find(m=>m.name==='鎏金镶边');
  const old=new Set();
  for(const mesh of [timber,rail]){
    if(!mesh)continue;
    old.add(mesh.material);
    mesh.material=mesh===rail?new T.MeshStandardMaterial({vertexColors:true,color:0xc2b5a7,roughness:.86}):wood;
    const {position:p,color:c,normal:n}=mesh.geometry.attributes;
    for(let i=0;i<c.count;i++){
      const y=p.getY(i),edge=Math.abs(n.getY(i));
      const dust=Math.max(0,n.getY(i))*.022;
      const rub=edge>.08 && edge<.98?.041:0;
      const fade=.94+.06*Math.sin(p.getZ(i)*6+y*1.7);
      const soot=1-.29*Math.exp(-Math.abs(y-3.68)*6)-.2*Math.exp(-y*2);
      const red=c.getX(i)*fade;
      c.setXYZ(i,(red*.84+dust+rub)*soot,(c.getY(i)*1.3+red*.069+dust+rub*.63)*soot,
        (c.getZ(i)*1.28+red*.054+dust*.85+rub*.34)*soot);
    }
  }
  const unused=new Set();
  for(const m of old){
    for(const t of Object.values(m))if(t?.isTexture)unused.add(t);
    m.dispose();
  }
  for(const t of unused)if(!panel.children.some(m=>m.material && Object.values(m.material).includes(t)))t.dispose();
  if(bronze){
    bronze.material.color.setHex(0xb9a784);
    bronze.material.roughness=.71;
    bronze.material.metalness=.78;
    const {position:p,color:c}=bronze.geometry.attributes;
    for(let i=0;i<c.count;i++){
      const patina=.48*Math.max(0,Math.sin(p.getX(i)*13+p.getY(i)*27+p.getZ(i)*7));
      c.setXYZ(i,c.getX(i)*(1-patina),c.getY(i)+patina*.06,c.getZ(i)+patina*.09);
    }
  }
  const frame=[],paper=[],base=[];
  function bar(parts,x,y,z,w,h,d,color){
    const g=new T.BoxGeometry(w,h,d);
    const {position:p,uv,normal:n}=g.attributes;
    for(let i=0;i<p.count;i++){
      const a=p.getX(i),b=p.getY(i),c=p.getZ(i);
      const side=Math.abs(n.getX(i))>.7;
      if(parts===base){
        uv.setXY(i,(z+c)*1.1,(Math.abs(n.getY(i))>.7?a:b+y)*1.32);
      }else uv.setXY(i,(side?(h>d?c:b):a)*1.6+z,(h>d?b:c)*.42+y);
    }
    parts.push(tint(g.translate(x,y,z),color));
  }
  joineryDetails(frame,bar);
  rafters(frame);
  for(const sign of [-1,1]){
    const mid=sign*1.34,walnut=0x583e2b;
    bar(paper,-2.471,1.83,mid,.013,1.98,.652,0xffffff);
    for(const s of [-1,1]){
      bar(frame,-2.417,1.83,mid+s*.353,.122,2.18,.069,walnut);
      bar(frame,-2.413,1.83+s*1.023,mid,.124,.085,.76,walnut);
      bar(frame,-2.39,1.83+s*.715,mid,.075,.039,.66,walnut);
      for(let i=-2;i<=2;i++)bar(frame,-2.421,1.83+s*.848,mid+i*.111,.037,.24,.017,walnut);
    }
    for(let i=-1;i<=1;i++)bar(frame,-2.425,1.83,mid+i*.164,.044,1.43,.023,walnut);
    for(let i=-2;i<=2;i++)bar(frame,-2.428,1.83+i*.276,mid,.042,.022,.66,walnut);
    bar(frame,-2.37,.76,mid,.205,.064,.823,0x513423);
  }
  // 青石勒脚的错缝和向庭心出挑的压顶。
  for(let i=0;i<6;i++){
    const z=(i-2.5)*4.6/6;
    bar(base,-2.388,.107,z,.119,.213,4.6/6-.005,0xaaa9a0);
    bar(base,2.445,-.115,z,.165,.23,4.6/6-.006,0x808778);
    bar(base,2.44,.035,z,.167,.07,4.6/6-.004,0xc3c3ba);
  }
  const canvas=document.createElement('canvas');
  canvas.width=256;canvas.height=768;
  const ctx=canvas.getContext('2d');
  ctx.scale(2,3);
  const g=ctx.createRadialGradient(64,119,4,64,129,154);
  g.addColorStop(0,'#fff1ce');g.addColorStop(1,'#af8b5b');
  ctx.fillStyle=g;ctx.fillRect(0,0,128,256);
  ctx.strokeStyle='#73553524';
  for(let i=0;i<1600;i++){
    const x=i*71.13%128,y=i*37.73%256;
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.sin(i)*2,y+4);ctx.stroke();
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  const gauze=new T.MeshStandardMaterial({map,emissiveMap:map,emissive:0xffca80,emissiveIntensity:.44,roughness:.96});
  for(const g of paper){
    const {uv,position:p}=g.attributes;
    for(let i=0;i<p.count;i++)uv.setXY(i,(Math.abs(p.getZ(i))-1.014)/.652,(p.getY(i)-.84)/1.98);
  }
  const plinth=new T.Mesh(mergeGeometries(base),stone);
  const lattice=new T.Mesh(mergeGeometries(frame),joinery);
  const windows=new T.Mesh(mergeGeometries(paper),gauze);
  plinth.name='青石勒脚';
  lattice.name='槛窗与挂落';
  windows.name='透光窗纸';
  panel.add(roof(),plinth,lattice,windows);
}
