import * as T from 'three';

const {sin,cos,PI}=Math,turn=2*PI;
const vec=(x,y,z)=>new T.Vector3(x,y,z);

// 与菖蒲共用网格、阴影和风场。按米建模，入批时抵消中岛的水平缩放。
export function appendLotus(plants,radius,spread,waterY){
  let seed=7787;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const range=(lo,hi)=>lo+(hi-lo)*random();
  const {positions,indices,colors}=plants;
  function point(p,tint,value=1){
    positions.push(p.x/spread,p.y,p.z/spread);
    colors.push(tint.r*value,tint.g*value,tint.b*value);
    return positions.length/3-1;
  }
  function link(a,b){
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length;
      indices.push(a[i],a[j],b[i],b[i],a[j],b[j]);
    }
  }

  // 横截面跟随弯曲的茎轴旋转，折颈处不把圆管压成一张纸。
  function stalk(base,tip,lean,neck,broken){
    const side=vec(-lean.z,0,lean.x);
    const knee=base.clone().lerp(tip,range(.43,.76)).addScaledVector(lean,range(-.12,.14));
    const path=new T.CatmullRomCurve3([base,knee,tip.clone().addScaledVector(neck,-.086),tip]);
    const straw=new T.Color(0xa67b43).multiplyScalar(range(.64,1.1));
    let prev;
    for(let n=0;n<=7;n++){
      const t=n/7,p=path.getPoint(t),axis=path.getTangent(t);
      const across=vec().crossVectors(axis,side).normalize();
      const ring=[],r=.011-.004*t;
      const wet=.31+.69*T.MathUtils.smoothstep(p.y-waterY,-.02,.17);
      for(let j=0;j<5;j++){
        const a=turn*j/5;
        const q=p.clone().addScaledVector(side,r*cos(a)).addScaledVector(across,r*sin(a));
        if(broken && n===7)q.y+=j===2?.044:range(-.013,.008);
        ring.push(point(q,straw,wet*(.88+.12*sin(a+1.7))));
      }
      if(prev)link(prev,ring);
      prev=ring;
    }
  }

  // 莲房的盘面直接挖孔，再从孔沿向内收出暗穴，部分保留尚未脱落的莲子。
  function pod(tip,lean,axis){
    const r=range(.068,.096),u=vec(-lean.z,0,lean.x),v=vec().crossVectors(axis,u);
    const local=(x,y,z)=>tip.clone().addScaledVector(u,x*r).addScaledVector(v,y*r).addScaledVector(axis,z*r);
    const husk=new T.Color(0x966035),rim=new T.Color(0xbd904c),pit=new T.Color(0x36221a);
    const outline=[],holes=[],vertices=[];
    let prev;
    for(const [depth,width,light] of [[0,.08,.45],[.46,.59,.75],[1.02,1,1.07],[1.1,.94,1.38]]){
      const ring=[];
      for(let j=0;j<18;j++){
        const a=j*turn/18,w=width*(1+.035*sin(5*a));
        const x=w*cos(a),y=w*sin(a);
        ring.push(point(local(x,y,depth),husk,light*(j%2?.84:1.1)));
        if(depth===1.1)outline.push(new T.Vector2(x,y));
      }
      if(prev)link(prev,ring);
      prev=ring;
    }
    vertices.push(...prev);
    for(let i=0;i<=7;i++){
      const a=i*turn/7+.47,d=i===0?0:.59;
      const x=d*cos(a),y=d*sin(a),hole=[],edge=[],inside=[];
      const width=range(.137,.182),full=random()<.3;
      for(let j=0;j<6;j++){
        const b=-j*turn/6,dx=width*cos(b),dy=width*sin(b);
        hole.push(new T.Vector2(x+dx,y+dy));
        edge.push(point(local(x+dx,y+dy,1.1),rim));
        inside.push(point(local(x+.78*dx,y+.78*dy,1.01),pit));
      }
      holes.push(hole);
      vertices.push(...edge);
      link(inside,edge);
      const center=point(local(x,y,full?1.15:.93),full?husk:pit,full?1.8:.4);
      for(let j=0;j<6;j++)indices.push(center,inside[(j+1)%6],inside[j]);
    }
    for(const [a,b,c] of T.ShapeUtils.triangulateShape(outline,holes))indices.push(vertices[a],vertices[b],vertices[c]);
  }

  // 叶片不是圆盘：叶脐下陷，沿放射状叶脉起褶，枯边反卷、撕开，局部留穿孔。
  function blade(tip,angle,floating,size){
    const tint=new T.Color(floating?0x687446:0x926237).lerp(new T.Color(0xc39650),range(.03,.53));
    const edge=new T.Color(0x643a27),gold=new T.Color(0xe7bf71);
    const mid=point(tip,tint,.44),phase=range(0,turn);
    const count=floating?32:48,gap=floating?.04:range(.14,.49);
    const tilt=range(.3,.82),curl=range(.41,.93);
    const tears=[Math.floor(range(4,count*.43)),Math.floor(range(count*.64,count-3))];
    const hole=Math.floor(range(.45,.59)*count);
    const folds=floating?[.2,.52,.76,.92,1]:[.19,.46,.69,.84,.94,1];
    let prev;
    for(let j=0;j<=count;j++){
      const a=angle+(turn-gap)*j/count;
      const wave=sin(4*a+phase)+.51*sin(7*a-phase)+.31*cos(11*a);
      const rib=j%4===0,cut=tears.includes(j);
      const reach=1+.077*wave-(cut?range(.32,.57):0);
      // 枯荷受风的一侧萎缩，另一侧留下舒展的扇面。只在外沿收拢，叶心仍缚在茎顶。
      const dry=.5+.5*sin(2*a+phase+.57*cos(3*a));
      const rag=.085*sin(13*a+phase)+.041*cos(19*a-phase);
      const row=[];
      for(const f of folds){
        const t=f*(1+(reach-1)*f),r=t*size;
        const crease=(rib?.066:0)+.104*wave;
        const raised=tilt*cos(a-angle)*t+.22*t-curl*(.36+.91*dry)*t**3+crease*t;
        const h=floating?.014*t*(1+crease*3):size*(raised+rag*f**6);
        const bend=floating?1:1-(.1+.29*dry)*f**4-.16*tilt*Math.abs(cos(a-angle));
        const twist=floating?0:(.12*sin(a+phase)+.37*rag)*f**3;
        const q=tip.clone().add(vec(cos(a+twist)*r*bend,h,sin(a+twist)*r*bend));
        const color=tint.clone().lerp(edge,f**5*(floating?.42:.83)).lerp(gold,rib?.18:0);
        const k=point(q,color,(.91+.086*wave)*range(.9,1.09));
        if(prev){
          const i=row.length;
          if(!i)indices.push(mid,k,prev[0]);
          else if(floating || ((j!==hole || i!==2) && !(cut && i>=4)))indices.push(prev[i-1],row[i-1],k,prev[i-1],k,prev[i]);
        }
        row.push(k);
      }
      prev=row;
    }
  }

  // 各汀疏密错开。近岸只放少量折梗和莲蓬，正对枫树的中轴留作倒影。
  const occupied=[];
  for(const [angle,dist,count] of [[2.55,.65,14],[3.38,.6,10],[-1.64,.72,11],[.72,.48,9],[1.44,.76,7],[2.99,.83,5]]){
    for(let i=0;i<count;i++){
      const kind=i%7,floating=kind===0||kind===3||kind===5;
      const isPod=kind===1,broken=kind===4;
      const size=range(.23,.41),space=isPod||broken?.08:size;
      let x,z,fit=false;
      for(let attempt=0;attempt<16 && !fit;attempt++){
        const a=angle+range(-.21,.21),r=radius*(dist+range(-.105,.105));
        x=cos(a)*r;z=sin(a)*r;
        fit=occupied.every(p=>Math.hypot(p.x-x,p.z-z)>.92*(p.space+space));
      }
      if(!fit)continue;
      occupied.push({x,z,space});
      const heading=range(0,turn),lean=vec(cos(heading),0,sin(heading));
      const height=floating?.011:broken?range(.16,.5):range(.48,.95);
      const tip=vec(x,waterY+height,z);
      if(!floating){
        const base=vec(x,waterY-.082,z).addScaledVector(lean,-range(.07,.28));
        const tilt=isPod?range(.57,1.88):range(.12,.55);
        const axis=lean.clone().multiplyScalar(sin(tilt)).setY(cos(tilt));
        stalk(base,tip,lean,axis,broken);
        if(isPod)pod(tip,lean,axis);
      }
      if(!isPod && !broken)blade(tip,heading,floating,size);
    }
  }
}
