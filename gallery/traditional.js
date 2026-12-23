import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {tiledRoof} from './roof.js';
import {dressStone} from './cut-stone.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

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
  const weather=kind==='wood'?new Uint8ClampedArray(rgb.length):null;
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
      const loss=cloud+.58*noise(flow,v,32,4)+.21*fine;
      const bare=T.MathUtils.smoothstep(loss,.15,.44);
      // 裂缝顺着木纤维渐细、间断；另存漆层厚薄，照片替换底色后仍沿用这张图。
      const split=Math.max(0,1-16*Math.abs(noise(flow,v,64,8)+.045*fine))*
        T.MathUtils.smoothstep(noise(flow,v,32,16)+cloud*.48,.06,.34);
      weather.set([128+grain*2.9-annual*43,255*split,120+loss*157+dust*32,128+cloud*228],i*4);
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
      const l=grit+streak-41*crack;
      r=83+l;g=87+l+moss*17;b=89+l-moss*27;
      rough=159+grit+67*moss+55*crack;height=128+grit+streak-91*crack+18*moss;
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
  const material=new T.MeshStandardMaterial({map:albedo,bumpMap:relief,roughnessMap:relief,
    bumpScale:kind==='wood'?.002:.004,vertexColors:true});
  if(weather)material.woodWeather=map(weather,T.RGBAFormat);
  return material;
}

// 四类木料共用一张线性遮罩。开间的朝向决定取样起点，保持每根木料的纹路静止。
function agedWood(wood,rail,joinery,shaft){
  const varyings=`varying vec4 woodUV; varying vec2 woodPlace;\n`;
  for(const mat of [wood,rail,joinery,shaft]){
    const frame=mat===wood;
    mat.customProgramCacheKey=()=>frame?'beam-wood':'aged-wood';
    mat.onBeforeCompile=shader=>{
      shader.uniforms.woodWeather={value:wood.woodWeather};
      shader.uniforms.isBanister={value:mat===rail?1:0};
      shader.vertexShader=(varyings+shader.vertexShader).replace('#include <uv_vertex>',`
        #include <uv_vertex>
        vec2 offset=vec2(0.);
        #ifdef USE_INSTANCING
          offset=fract(mat2(2.63,-4.71,3.38,1.83)*instanceMatrix[0].xz);
        #endif
        woodUV=vec4(uv+offset,normal.y,1.-max(max(abs(normal.x),abs(normal.y)),abs(normal.z)));
        woodPlace=position.xy;
        #ifdef USE_MAP
          vMapUv+=(mapTransform*vec3(offset.x,${frame?'offset.y':'0.'},0.)).xy;
        #endif
        #ifdef USE_BUMPMAP
          vBumpMapUv+=(bumpMapTransform*vec3(offset.x,${frame?'offset.y':'0.'},0.)).xy;
        #endif
        #ifdef USE_ROUGHNESSMAP
          vRoughnessMapUv+=(roughnessMapTransform*vec3(offset.x,${frame?'offset.y':'0.'},0.)).xy;
        #endif`);
      shader.fragmentShader=(varyings+'uniform sampler2D woodWeather; uniform float isBanister;\n'+shader.fragmentShader)
        .replace('#include <roughnessmap_fragment>',`
          #include <roughnessmap_fragment>
          vec4 age=texture2D(woodWeather,woodUV.xy);
          float yWood=woodPlace.y, sideWood=woodPlace.x;
          float rail=isBanister*smoothstep(2.12,2.24,sideWood);
          float grip=rail*smoothstep(.936,.987,yWood);
          float bevel=smoothstep(.018,.26,woodUV.w);
          float joint=min(abs(yWood-.228),abs(yWood-.71));
          float seat=rail*(1.-smoothstep(.003,.061,joint));
          float grime=max(seat,${frame?'.24':'1.'}*(1.-smoothstep(.005,.096,abs(yWood-3.77))));
          float dust=grime*(.22+.65*max(woodUV.z,0.))*(.3+.7*age.a);
          float wear=smoothstep(.789,.871,age.b+.085*bevel+.096*grip);
          float wet=max(smoothstep(2.25,2.46,sideWood),smoothstep(2.74,3.15,abs(sideWood)))*
            (.18+.64*grip+.15*max(woodUV.z,0.));
          float faded=smoothstep(.46,.92,age.a)*.32;
          vec3 timberTone=diffuseColor.rgb*(.81+.39*age.r)*(1.-.21*grime-.12*wet);
          timberTone=mix(timberTone,timberTone*vec3(.94,1.25,1.44)+vec3(.022,.017,.01),faded);
          timberTone=mix(timberTone,vec3(.29,.147,.065)*(.52+.74*age.r),.64*wear);
          diffuseColor.rgb=mix(timberTone,vec3(.135,.099,.064),dust*.52)*(1.-.81*age.g);
          roughnessFactor=clamp(roughnessFactor+.24*wear+.16*dust+.14*age.g-.21*wet,.34,.97);
          ${frame?`
          // 缓慢弯曲的年轮来自整幅木料，细木丝另取一层不同尺度的顺纹。
          vec4 fibre=texture2D(woodWeather,woodUV.xy*vec2(2.86,1.17)+.043*age.ra);
          float grain=texelRoughness.r-.5;
          float check=max(age.g,fibre.g*.62)*smoothstep(.25,.62,age.a);
          float lacquer=smoothstep(.21,.78,.68*age.a+.32*fibre.b)*(1.-wear);
          float rubbed=bevel*(.19+.81*fibre.a);
          float thread=fibre.r-.5;
          diffuseColor.rgb*=clamp(1.+1.42*grain+.34*thread,.52,1.57)*(1.-.47*check);
          diffuseColor.rgb+=vec3(.052,.024,.009)*rubbed;
          roughnessFactor=clamp(roughnessFactor-.18*lacquer-.095*rubbed-.16*thread+.16*check,.4,.92);
          float timberHeight=.0018*grain+.00054*thread-.00125*check-.00046*wear;`:''}`)
        .replace('#include <normal_fragment_maps>',`
          #ifdef USE_BUMPMAP
            ${frame?`
            vec2 pixel=max(vec2(length(dFdx(vViewPosition)),length(dFdy(vViewPosition))),vec2(.0015));
            vec2 relief=vec2(dFdx(timberHeight),dFdy(timberHeight))/pixel;
            normal=perturbNormalArb(-vViewPosition,normal,clamp(relief,-.14,.14),faceDirection);`:`
            #include <normal_fragment_maps>
            float coatHeight=.024*age.r-.046*age.g-.017*wear;
            normal=perturbNormalArb(-vViewPosition,normal,vec2(dFdx(coatHeight),dFdy(coatHeight)),faceDirection);`}
          #endif`);
    };
  }
}

function tint(g,color,scale=1){
  const rgb=new Float32Array(g.attributes.position.count*3);
  const c=new T.Color(color).multiplyScalar(scale);
  for(let i=0;i<rgb.length;i+=3)c.toArray(rgb,i);
  g.setAttribute('color',new T.BufferAttribute(rgb,3));
  return g;
}


// 一间内的细木作共用顶点缓冲。将截面沿折线放样，转角处斜接，避免端头互穿。
function joineryDetails(frame,bar){
  function mould(x,points,r,depth,color,closed=false){
    const section=[[-depth,-r*.68],[-depth*.68,-r],[depth*.68,-r],
      [depth,-r*.68],[depth,r*.68],[depth*.68,r],[-depth*.68,r],[-depth,r*.68]];
    const p=[],uv=[],idx=[];
    let length=0;
    const count=points.length;
    // 闭合压线在起点留一道 UV 缝，不把最后一条窗梃反向拉满整圈木纹。
    for(let i=0;i<count+(closed?1:0);i++){
      const [z,y]=points[i%count];
      const a=points[i?i-1:closed?count-1:0],b=points[i+1<count?i+1:closed?(i+1)%count:i];
      if(i)length+=Math.hypot(z-a[0],y-a[1]);
      const back=new T.Vector2(z-a[0],y-a[1]).normalize();
      const next=new T.Vector2(b[0]-z,b[1]-y).normalize();
      const tangent=back.clone().add(next).normalize();
      const scale=1/Math.max(.5,tangent.dot(i||closed?back:next));
      for(let k=0;k<8;k++){
        const [dx,d]=section[k];
        p.push(x+dx,y+tangent.x*d*scale,z-tangent.y*d*scale);
        uv.push(k*r*.9,length*.42);
        if(i){
          const u=(i-1)*8,v=i*8,j=(k+1)%8;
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
  // 直棂上下用短榫收口，和内侧的立梃齐平。
  for(let i=-3;i<=3;i++){
    const c=i*.595;
    for(const side of [-1,1]){
      const z=c+side*.253;
      bar(frame,2.305,.47,z,.043,.50,.021,walnut);
      for(const y of [.254,.691])bar(frame,2.311,y,z,.069,.041,.088,red);
    }
  }
}


// 两侧槛窗让开正中的习帖；纸背使用低强度漫透光，木棂单独投影。
export function traditional(panel){
  const wood=finish('wood'),stone=finish('stone');
  dressStone(stone);
  dressStone(panel.getObjectByName('青石柱础').material);
  // 将牛腿木雕转入窗棂所在的深木批次；铜嵌边仍跟随各自的金属材质。
  const brackets=panel.getObjectByName('牛腿与雀替');
  const joinery=brackets.material;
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
      const soot=1-.12*Math.exp(-Math.abs(y-3.68)*6)-.2*Math.exp(-y*2);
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
  agedWood(wood,rail.material,joinery,panel.getObjectByName('木纹圆柱').material);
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
    const rounded=parts===base||Math.min(w,h,d)>.06;
    const g=rounded?new RoundedBoxGeometry(w,h,d,1,parts===base?.006:.004):new T.BoxGeometry(w,h,d);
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
  const {surface,soffit}=tiledRoof(finish('tile'),(g,tone)=>frame.push(tint(g,tone)));
  // 远坡的搭接与端盖缩为轮廓，保留每道瓦垄的中心线。
  surface.userData.distant=tiledRoof(surface.material,null,true).surface.geometry;
  frame.push(soffit);
  for(const sign of [-1,1]){
    const mid=sign*1.34,walnut=0x583e2b;
    bar(paper,-2.451,1.83,mid,.006,1.98,.652,0xffffff);
    for(const s of [-1,1]){
      bar(frame,-2.417,1.83,mid+s*.353,.122,2.18,.069,walnut);
      bar(frame,-2.413,1.83+s*1.023,mid,.124,.085,.76,walnut);
      bar(frame,-2.39,1.83+s*.715,mid,.075,.039,.66,walnut);
      for(let i=-2;i<=2;i++)bar(frame,-2.421,1.83+s*.848,mid+i*.111,.037,.24,.017,walnut);
    }
    for(let i=-1;i<=1;i++)bar(frame,-2.425,1.83,mid+i*.164,.044,1.43,.023,walnut);
    // 横棂分段抵住竖棂，面上留出 3 毫米高差。
    for(let i=-2;i<=2;i++)for(let j=-2;j<2;j++){
      bar(frame,-2.426,1.83+i*.276,mid+(j+.5)*.164,.04,.022,.142,walnut);
    }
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
  const gauze=new T.MeshStandardMaterial({map,emissiveMap:map,emissive:0xffca80,emissiveIntensity:.34,roughness:.96});
  for(const g of paper){
    const {uv,position:p}=g.attributes;
    for(let i=0;i<p.count;i++)uv.setXY(i,(Math.abs(p.getZ(i))-1.014)/.652,(p.getY(i)-.84)/1.98);
  }
  const join=parts=>mergeGeometries(parts.map(g=>g.index?g.toNonIndexed():g));
  const plinth=new T.Mesh(join(base),stone);
  const carved=brackets.geometry;
  brackets.geometry=join([...frame,carved]);
  carved.dispose();
  const windows=new T.Mesh(join(paper),gauze);
  plinth.name='青石勒脚';
  brackets.name='槛窗与挂落';
  windows.name='透光窗纸';
  panel.add(surface,plinth,windows);
}
