import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const span = 4.6;
const end = -span / 2;
const lampX = 1.39;
const chestnut = 0x794032, walnut = 0x512b21;
const bronze = 0xc18b51, celadon = 0x427670, brass = 0xf4ca89;

// 可平铺的纹理只在创建开间模板时计算一次，颜色、凹凸和粗糙度共用采样源。
function surface(size, shade) {
  const pixels = new Uint8Array(size * size * 4);
  let seed = 243;
  const rand = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296 - 0.5);
  const noise = Float32Array.from({length:256 * 256}, rand);
  function sample(u, v, w, h) {
    const x = u * w, y = v * h, i = Math.floor(x), j = Math.floor(y);
    const a = x - i, b = y - j;
    const row = (j & (h - 1)) * 256, next = ((j + 1) & (h - 1)) * 256;
    const left = i & (w - 1), right = (i + 1) & (w - 1);
    return (noise[row + left] * (1 - a) + noise[row + right] * a) * (1 - b)
      + (noise[next + left] * (1 - a) + noise[next + right] * a) * b;
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const offset = (y * size + x) * 4;
      const value = shade(x / size, y / size, sample, rand());
      if (typeof value === 'number') {
        pixels[offset] = pixels[offset + 1] = pixels[offset + 2] = THREE.MathUtils.clamp(value, 0, 255);
      } else {
        for (let c = 0; c < 3; c++) pixels[offset + c] = THREE.MathUtils.clamp(value[c], 0, 255);
      }
      pixels[offset + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.anisotropy = 4;
  texture.generateMipmaps = texture.needsUpdate = true;
  return texture;
}

// 蜡层在木孔处较薄。粗糙度与凹凸分别放在 G、R 通道，木色不直接控制反射。
let woodFinish;
function grainMaps() {
  const relief = surface(512, (u, v, noise, speck) => {
    const flow = u + .055 * noise(u, v, 4, 4) + .012 * noise(u, v, 16, 8);
    const ring = 21 * flow + 2.1 * noise(flow, v, 8, 2);
    const pore = (0.5 + 0.5 * Math.cos(ring * Math.PI * 2)) ** 7;
    const fibre = noise(flow, v, 128, 8) + .45 * noise(flow, v, 256, 32);
    const depth = 129 + 71 * fibre + 18 * speck - 52 * pore;
    const wax = 149 + 59 * noise(u, v, 8, 4) - 44 * fibre + 54 * pore;
    return [depth, wax, 0];
  });
  const {data, width} = relief.image;
  const map = surface(width, (u, v, noise) => {
    const depth = data[(v * width + u) * width * 4];
    const luma = 211 + .55 * (depth - 128) + 53 * noise(u, v, 16, 4);
    return [luma + 7, luma, luma - 8];
  });
  map.addEventListener('dispose', () => { woodFinish = undefined; });
  return {map, roughnessMap:relief, bumpMap:relief};
}

export function railingMaterial() {
  woodFinish ??= grainMaps();
  return new THREE.MeshStandardMaterial({
    ...woodFinish, vertexColors:true, roughness:.64, bumpScale:.00125
  });
}

// 青绿地沥粉勾金，卷草两侧相向，横枋中间收成一朵团花。
// 下边留出素色供斗栱、灯穗采样，彩绘与旧漆共用一次绘制。
function beamPainting() {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#e9e5dd';
  ctx.fillRect(0, 0, 2048, 128);
  const glaze = ctx.createLinearGradient(0, 0, 0, 98);
  glaze.addColorStop(0, '#1f3636');
  glaze.addColorStop(.47, '#3d726a');
  glaze.addColorStop(1, '#294948');
  ctx.fillStyle = glaze;
  ctx.fillRect(0, 0, 2048, 100);
  ctx.translate(1024, 50);
  ctx.lineCap = 'round';
  function blossom(x, r) {
    ctx.save();
    ctx.translate(x, 0);
    ctx.scale(r, r);
    ctx.fillStyle = '#a55336';
    ctx.strokeStyle = '#e0b373';
    ctx.lineWidth = .073;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      ctx.moveTo(.25, -.08);
      ctx.bezierCurveTo(.36, -.55, .8, -.3, 1, 0);
      ctx.bezierCurveTo(.8, .3, .36, .55, .25, .08);
      ctx.rotate(Math.PI / 4);
    }
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e1b473';
    ctx.beginPath(); ctx.arc(0, 0, .24, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  for (const sign of [-1, 1]) {
    ctx.save();
    ctx.scale(sign, 1);
    ctx.strokeStyle = '#b18a5c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (const y of [-39, 39]) {
      ctx.moveTo(0, y);
      ctx.lineTo(97, y);
      ctx.lineTo(125, y * .49);
      ctx.lineTo(155, y);
      ctx.lineTo(1010, y);
    }
    ctx.stroke();
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.translate(66 + i * 150, 0);
      ctx.scale(1, i % 2 ? -1 : 1);
      ctx.strokeStyle = '#d8ac6c';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(53, -42, 103, 40, 150, 0);
      ctx.moveTo(69, 0);
      ctx.bezierCurveTo(91, -44, 139, -19, 109, -9);
      ctx.stroke();
      ctx.fillStyle = '#7aa496';
      ctx.beginPath();
      ctx.moveTo(31, -5);
      ctx.quadraticCurveTo(49, 27, 88, 23);
      ctx.quadraticCurveTo(73, 7, 31, -5);
      ctx.fill();
      ctx.restore();
    }
    blossom(969, 26);
    ctx.restore();
  }
  blossom(0, 37);
  // 在颜料层做细小斑驳，擦蚀只露底漆，避免纹样边缘发光。
  ctx.resetTransform();
  ctx.fillStyle = '#59362773';
  for (let i = 0; i < 4800; i++) {
    ctx.fillRect(i * 127.31 % 2048, i * 31.17 % 99, 1 + i % 7, 1 + i % 2);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

// 一间一组，端柱只做一排；相邻间共用同一处梁架。整组可直接 clone()。
export function buildBay() {
  const group = new THREE.Group();
  group.name = '画廊 · 梁架';
  const timber = [], corbels = [], shafts = [], bases = [], paint = [], metal = [], silk = [];
  // 柱脚到柱头是刚体，环形平面只收斜开间，不能压扁柱身和覆盆。
  let post;
  const color = new THREE.Color();
  function add(batch, geometry, tint, x, y, z, painted = false) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    const {position, uv} = g.attributes;
    const rgb = new Float32Array(position.count * 3);
    color.set(tint);
    const offset = x * 0.37 + y * 0.81 + z * 0.25;
    for (let i = 0; i < position.count; i++) {
      const px = Math.abs(position.getX(i) + x), py = position.getY(i) + y;
      const dz = Math.abs(Math.abs(position.getZ(i) + z) + end);
      if (batch === silk) {
        color.toArray(rgb, i * 3);
        continue;
      }
      // 圆周恰好跨两个镜像区间，整根柱子纵向只取一幅木纹。
      if (batch === paint) uv.setY(i, painted ? (33 + uv.getY(i)*90)/128 : .095);
      else if (batch === shafts) uv.setXY(i, uv.getX(i) * 2 + (x > 0 ? .23 : .69), .02 + .96 * uv.getY(i));
      else uv.setXY(i, uv.getX(i) + offset, uv.getY(i) + offset * 0.33);
      // 柱根、梁下、斗栱深处的遮蔽，以及宫灯向相邻木作反射的微暖色。
      const contact = 0.48 * Math.exp(-py * 6) + 0.12 * Math.exp(-Math.abs(py - 3.78) * 10)
        + 0.24 * Math.exp(-Math.abs(px - 2.32) * 5 - dz * 3);
      const warmth = 0.7 * Math.exp(-((px - lampX) ** 2 + (py - 2.69) ** 2 + dz ** 2) * 2);
      rgb[3 * i] = color.r * (1 - contact + warmth);
      rgb[3 * i + 1] = color.g * (1 - contact + warmth * 0.52);
      rgb[3 * i + 2] = color.b * (1 - contact + warmth * 0.2);
    }
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    g.translate(x, y, z);
    if(post!==undefined)g.userData.post=post;
    batch.push(g);
  }

  function block(batch, tint, x, y, z, w, h, d, angle = 0) {
    const large = Math.max(w, h, d) > 0.45 && Math.min(w, h, d) > 0.07;
    const g = large ? new RoundedBoxGeometry(w, h, d, 1, 0.009)
      : new THREE.BoxGeometry(w, h, d, w > 4 ? 12 : 1, 1, d > 4 ? 12 : 1);
    if (batch === timber) {
      const {uv, position, normal} = g.attributes;
      // 按实际长度展开纹理，细枋与宽梁具有相同的木纹密度。
      for (let i = 0; i < uv.count; i++) {
        const px = position.getX(i), py = position.getY(i), pz = position.getZ(i);
        const top = Math.abs(normal.getY(i)) > .7;
        const vertical=h>Math.max(w,d);
        const cross=vertical?(Math.abs(normal.getX(i))>.7?pz:px):top?(w>d?pz:px):py;
        uv.setXY(i, cross*1.6, (vertical?py:w>d?px:pz)*.42);
      }
    }
    if (angle) g.rotateZ(angle);
    add(batch, g, tint, x, y, z);
  }

  function round(batch, tint, x, y, z, top, bottom, h, sides = 16) {
    const g = new THREE.CylinderGeometry(top, bottom, h, sides, h > 2 ? 10 : 1);
    if (batch === timber) {
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * h * 0.42);
    }
    add(batch, g, tint, x, y, z);
  }

  // 月梁：整根梁从剖面放样，梁背平承平棊，梁腹起拱，梁肩与灯座处留平。
  function moonBeam(){
    const halfLength=2.165,steps=48,flatStart=halfLength*7/12;
    const side=[[.162,3.701],[.17,3.693],[.17,3.289],[.18,3.283],
      [.185,3.275],[.185,3.261],[.178,3.254],[.178,3.225],[.173,3.217],[.166,3.213],[.155,3.211]];
    const section=[...side,...side.slice().reverse().map(([z,y])=>[-z,y])];
    const profile=new THREE.Shape(section.map(([z,y])=>new THREE.Vector2(-z,y)));
    const g=new THREE.ExtrudeGeometry(profile,{depth:halfLength*2,steps,bevelEnabled:false});
    g.translate(0,0,-halfLength).rotateY(Math.PI/2);
    const {position:p,uv,normal:n}=g.attributes;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      // 只削出梁腹下缘。纹理按原木料投影，不随弓形轮廓一同弯曲。
      const rise=.077*Math.max(0,1-(x/flatStart)**2)**2;
      // 长边沿纹理有极轻的磨圆和碰伤，相接的三角面在同一处退让。
      const scar=Math.max(0,Math.sin(x*21+Math.sign(z)*3)+.62*Math.cos(x*39)-.98);
      const edge=scar*THREE.MathUtils.smoothstep(Math.abs(z),.149,.177)*(1-THREE.MathUtils.smoothstep(y,3.218,3.264));
      const h=y+(y<3.3?rise:0)+edge*.005;
      p.setZ(i,z-Math.sign(z)*edge*.006);
      p.setY(i,h);
      const face=Math.abs(n.getZ(i))>.7;
      uv.setXY(i,(face?y-3.45:z)*1.6,(Math.abs(n.getX(i))>.7?h-3.45:x)*.42);
    }
    g.computeVertexNormals();
    add(timber,g,0x7e4631,0,0,end);
  }

  // 平棊下沿纵枋铺板。两块板合一格，收边处留窄缝，背板封住缝底。
  function ceiling(){
    block(timber,0x321c15,0,3.829,0,5,.042,span);
    const tones=[0x805037,0x76442e,0x855039,0x784930,0x734231,0x7d4b37];
    for(let i=0;i<18;i++){
      const x=(i-8.5)*.265;
      const y=3.786+.0017*Math.sin(17.1*i);
      const profile=[[-.131,.023,.26],[-.131,.005,.57],[-.126,0,.92],
        [0,-.0015,1],[.126,0,.94],[.131,.005,.63],[.131,.023,.26]];
      const p=[],uv=[],faces=[],shades=[],cols=profile.length;
      const phase=i*2.39996;
      for(let row=0;row<=24;row++){
        const z=end+(Math.floor(row/3)+[0,.155,.845][row%3])*span/8;
        for(let col=0;col<cols;col++){
          const [a,b,shade]=profile[col],k=p.length/3;
          const cup=.0015*Math.sin(z*3.1+phase)*(1-Math.abs(a)*6);
          p.push(a,b+cup,z);
          uv.push(a*1.59+.61*i,z*.34+.397*i);
          // 横枋根部的环境遮蔽和木板两端的旧色。
          shades.push(shade*(row%3===0?.51:1)*(.96+.042*Math.cos(phase+z*2)));
          if(row&&col)faces.push(k-cols-1,k-cols,k-1,k-1,k-cols,k);
        }
      }
      const g=new THREE.BufferGeometry();
      g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
      g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
      g.setIndex(faces);
      g.computeVertexNormals();
      const board=g.toNonIndexed();
      add(timber,board,tones[(i*5+Math.floor(i/4))%tones.length],x,y,0);
      const c=board.attributes.color;
      for(let k=0;k<faces.length;k++){
        const shade=shades[faces[k]];
        c.setXYZ(k,c.getX(k)*shade,c.getY(k)*shade,c.getZ(k)*shade);
      }
    }
  }

  // 牛腿状云头雀替。出挑止于吊盘之外，铜线与两层木雕分别归入金属、细木作批次。
  function corbel(side) {
    const x = side * 2.32;
    const reach = .72;
    const profile = new THREE.Shape();
    profile.moveTo(0, 0);
    profile.lineTo(1.18, 0);
    profile.lineTo(1.18, -0.048);
    profile.bezierCurveTo(1.1, -0.2, 0.99, -0.03, 0.87, -0.18);
    profile.bezierCurveTo(0.77, -0.32, 0.68, -0.15, 0.54, -0.29);
    profile.bezierCurveTo(0.44, -0.4, 0.51, -0.48, 0.34, -0.51);
    profile.lineTo(0.24, -0.5);
    profile.quadraticCurveTo(0.24, -0.66, 0, -0.69);
    profile.closePath();
    for (const [depth, scale, tint, batch] of [
      [0.15, 1, walnut, corbels], [0.158, 0.93, bronze, metal], [0.166, 0.87, chestnut, corbels]
    ]) {
      const g = new THREE.ExtrudeGeometry(profile, {depth:depth-.004, bevelSize:.002,bevelThickness:.002,bevelSegments:1,curveSegments:5});
      g.translate(0,0,.002);
      g.scale(scale*reach, scale*.76, 1);
      const {position:p,uv,normal:n}=g.attributes;
      for(let i=0;i<p.count;i++){
        // 立面取木高、底面取进深，消除弧底沿挤出方向拉成色带的问题。
        const cross=Math.abs(n.getZ(i))>.7?p.getY(i):p.getZ(i)-depth/2;
        uv.setXY(i,cross*1.6,(Math.abs(n.getX(i))>.76?p.getY(i):p.getX(i))*.42);
      }
      if (side > 0) g.rotateY(Math.PI);
      add(batch, g, tint, x, 3.211, end + side * depth / 2);
    }
    const rosette = x - side * 0.48 * reach;
    for (const face of [-1, 1]) {
      block(metal, bronze, rosette, 3.109, end + face * 0.085, .109,.109,.012,Math.PI/4);
      block(paint, celadon, rosette, 3.109, end + face * 0.093, .082,.082,.01,Math.PI/4);
      block(metal, brass, rosette, 3.109, end + face * 0.101, .038,.038,.01,Math.PI/4);
    }
  }

  // 一攒柱头铺作：栌斗底座、斗耳、顺檐栱、两端散斗。单位均为米。
  // 斗耳分开留出卯口；栱身坐在槽底，中心留肩承接横向的梁头。
  function bracket(x) {
    function seat(z,y,width,height,slot,tint){
      const core=height*.72;
      const g=new THREE.CylinderGeometry(width/Math.SQRT2,width*.69/Math.SQRT2,core,4,1,false,Math.PI/4);
      const {position:p,uv}=g.attributes;
      for(let i=0;i<p.count;i++)uv.setXY(i,(p.getY(i)+.11)*1.6,(p.getX(i)+p.getZ(i))*.42);
      add(timber,g,tint,x,y+core/2,z);
      const ear=(width-slot)/2;
      for(const s of [-1,1])block(timber,tint,x+s*(slot+ear)/2,y+(height+core)/2,z,ear,height-core,width);
      return y+core;
    }
    const bottom=seat(end,2.948,.352,.15,.154,walnut);
    const top=3.19;
    const profile=new THREE.Shape();
    profile.moveTo(-.547,top);
    profile.lineTo(-.547,top-.041);
    profile.lineTo(-.49,top-.047);
    profile.bezierCurveTo(-.423,top-.048,-.417,bottom+.028,-.309,bottom+.025);
    profile.lineTo(-.231,bottom+.025); profile.lineTo(-.201,bottom);
    profile.lineTo(.201,bottom);profile.lineTo(.231,bottom+.025);profile.lineTo(.309,bottom+.025);
    profile.bezierCurveTo(.417,bottom+.028,.423,top-.048,.49,top-.047);
    profile.lineTo(.547,top-.041);profile.lineTo(.547,top);profile.closePath();
    const arm=new THREE.ExtrudeGeometry(profile,{depth:.145,curveSegments:5,bevelSegments:1,bevelThickness:.004,bevelSize:.003});
    const {position:p,uv}=arm.attributes;
    for(let i=0;i<p.count;i++)uv.setXY(i,(p.getY(i)-3)*1.6,p.getX(i)*.42);
    arm.translate(0,0,-.0725).rotateY(Math.PI/2);
    add(timber,arm,chestnut,x,0,end);
    for(const dir of [-1,1]){
      const z=end+dir*.429;
      seat(z,3.193,.211,.1417,.142,walnut);
      block(timber,chestnut,x,3.319,z,.142,.048,.192);
    }
    // 中间的短枕木与散斗齐平，柱顶的荷载不落在两侧悬臂上。
    block(timber,walnut,x,3.268,end,.298,.15,.299);
    for(const s of [-1,1]){
      const pin=new THREE.CylinderGeometry(.017,.017,.013,8).rotateZ(Math.PI/2);
      add(timber,pin,0x986342,x+s*.077,3.122,end);
    }
  }

  function column(side) {
    const x = side * 2.32;
    post=x;
    // 用一条石工剖面转出压边、阴线与覆盆，避免各层柱础间的穿插。
    const foot=new RoundedBoxGeometry(.514,.09,.514,1,.012);
    const fp=foot.attributes.position;
    for(let i=0;i<fp.count;i++){
      const a=fp.getX(i),b=fp.getY(i),c=fp.getZ(i);
      const chip=Math.max(0,1-Math.hypot(a+side*.245,c-.242,b-.04)/.08);
      fp.setXYZ(i,a+side*chip*.009,b-chip*.005,c-chip*.004);
      foot.attributes.uv.setXY(i,(a+c)*1.2,(Math.abs(foot.attributes.normal.getY(i))>.7?c:b)*1.2);
    }
    foot.computeVertexNormals();
    add(bases,foot,0x928e84,x,.045,end);
    const base = new THREE.LatheGeometry([
      [.239,.09], [.24,.099], [.237,.108], [.217,.113], [.212,.12],
      [.225,.128], [.223,.14], [.215,.153], [.193,.169], [.17,.18],
      [.165,.19], [.172,.196], [.183,.198], [.185,.208], [.181,.221],
      [.173,.23], [.16,.23]
    ].map(([r,h]) => new THREE.Vector2(r,h)), 56);
    // 石础的覆盆按弧长展开，细小凹槽沿真实高度取样。
    const {position,uv}=base.attributes;
    for(let i=0;i<uv.count;i++){
      const u=uv.getX(i),a=u*Math.PI*2,y=position.getY(i);
      // 覆盆外沿局部缺角，石工阴线与压边仍沿同一圆心闭合。
      const rim=Math.exp(-((y-.099)**2)*5800)+Math.exp(-((y-.202)**2)*4700);
      const nick=Math.max(0,Math.sin(9*a+side)+.67*Math.sin(17*a+23*y)-1.06);
      const loss=rim*nick;
      position.setXYZ(i,position.getX(i)*(1-.037*loss),y-.0035*loss,position.getZ(i)*(1-.037*loss));
      uv.setXY(i,u*2,y*1.85);
    }
    base.computeVertexNormals();
    add(bases, base, 0xaaa394, x, 0, end);
    const shaft=new THREE.LatheGeometry([[.164,.23],[.166,.237],[.166,.36],[.165,.82],
      [.162,1.37],[.158,1.94],[.151,2.54],[.147,2.85],[.146,2.948],[0,2.948]]
      .map(([r,h])=>new THREE.Vector2(r,h)),48);
    const sp=shaft.attributes.position;
    for(let i=0;i<sp.count;i++)shaft.attributes.uv.setY(i,(sp.getY(i)-.23)/2.718);
    add(shafts,shaft,0xffffff,x,0,end);
    for (const [y, radius] of [[0.295, 0.17], [2.886, 0.151]]) {
      round(timber, walnut, x, y, end, radius, radius, 0.09, 24);
      for (const dy of [-0.042, 0.042]) {
        round(metal, bronze, x, y + dy, end, radius + 0.003, radius + 0.003, 0.012, 24);
      }
    }
    post=undefined;
    corbel(side);
    bracket(x);
    const rail = x;
    block(timber, walnut, rail, 3.522, 0, .31, .358, span);
    const band = new THREE.PlaneGeometry(3.91, .174, 12, 1).rotateY(-side * Math.PI / 2);
    add(paint, band, 0xcfc4ac, side * 2.163, 3.52, 0, true);
    block(timber, chestnut, rail, 3.102, 0, .136, .09, span-1.094);
    block(timber, walnut, rail, 3.316, 0, .142, .054, span-1.094);
    for (let i = -4; i <= 4; i++) {
      const z=i*.35;
      for(const s of [-1,1]){
        const strut=new THREE.BoxGeometry(.048,.026,.183).rotateX(s*.88);
        add(timber,strut,chestnut,rail,3.218,z+s*.06);
      }
      block(timber, walnut, rail, 3.218, z+.175,.074,.142,.032);
    }
  }

  function lantern() {
    const x = lampX, z = end, y = 2.69;
    const ring = (batch, tint, offset, a, b, h) => round(batch, tint, x, y + offset, z, a, b, h, 8);
    // 吊盘嵌入梁底，两道穿环以赭色绳索相连。
    ring(paint, 0x743225, .402, .006, .006, .176);
    for (const offset of [.3, .495]) {
      add(metal, new THREE.TorusGeometry(.018, .004, 5, 10), brass, x, y + offset, z);
    }
    ring(metal, bronze, .279, .015, .039, .018);
    ring(timber, walnut, 0.242, 0.046, 0.172, 0.071);
    ring(metal, brass, 0.205, 0.189, 0.189, 0.015);
    ring(timber, walnut, 0.18, 0.176, 0.151, 0.038);
    // 八片绢面绷在木骨之间，灯腹微鼓，肩部折回上下灯口，转角各有自己的法线。
    const levels = [.162, .116, .086, .043, 0, -.043, -.086, -.116, -.162];
    for (let j = 0; j < 8; j++) {
      const panel = new THREE.PlaneGeometry(1, 1, 4, levels.length - 1);
      const {position, uv} = panel.attributes;
      const a = j * Math.PI / 4, b = a + Math.PI / 4;
      for (let i = 0; i < position.count; i++) {
        const u = uv.getX(i), dy = levels[Math.floor(i / 5)];
        const r = Math.abs(dy) > .12 ? .149 : .179;
        const bow = .004 * Math.sin(Math.PI * u) * (1 - (dy / .162) ** 2);
        position.setXYZ(i,
          r * ((1 - u) * Math.sin(a) + u * Math.sin(b)) + bow * Math.sin((a + b) / 2),
          dy,
          r * ((1 - u) * Math.cos(a) + u * Math.cos(b)) + bow * Math.cos((a + b) / 2));
        uv.setY(i, .5 + dy / .324);
      }
      panel.computeVertexNormals();
      add(silk, panel, 0xffffff, x, y, z);
    }
    for (const sign of [-1, 1]) {
      ring(metal, bronze, 0.116 * sign, 0.184, 0.184, 0.01);
      ring(metal, bronze, 0.086 * sign, 0.181, 0.181, 0.005);
      ring(timber, walnut, 0.16 * sign, 0.161, 0.161, 0.018);
    }
    for (let j = 0; j < 8; j++) {
      const angle = j * Math.PI / 4;
      const dx = Math.sin(angle), dz = Math.cos(angle);
      const rib = new THREE.BoxGeometry(.012, .235, .014).rotateY(angle);
      add(timber, rib, walnut, x + dx * .178, y, z + dz * .178);
      for (const s of [-1, 1]) {
        const bevel = new THREE.BoxGeometry(.011, .055, .013).rotateX(-s * .578).rotateY(angle);
        add(timber, bevel, chestnut, x + dx * .164, y + s * .139, z + dz * .164);
      }
      for (const dy of [-0.107, 0.107]) {
        round(metal, brass, x + dx * 0.18, y + dy, z + dz * 0.18, 0.012, 0.012, 0.024, 6);
      }
      if (j % 2 === 0) fringe(x + dx * .149, z + dz * .149, y - .165, .064, .11, .012, 5);
    }
    ring(timber, walnut, -0.19, 0.166, 0.086, 0.05);
    ring(metal, brass, -0.219, 0.094, 0.094, 0.014);
    ring(paint, celadon, -0.256, 0.031, 0.026, 0.064);
    ring(metal, bronze, -0.29, 0.023, 0.023, 0.034);
    fringe(x, z, y - .301, .027, .172, .029, 11);
  }

  // 丝束从同一枚箍下散开，各股保留不同长度，远处由深色穗芯承接轮廓。
  function fringe(x, z, top, cord, len, width, count) {
    const first = paint.length, band = metal.length;
    const knot = top - cord;
    round(paint, 0x73241a, x, top - cord / 2, z, .003, .003, cord, 5);
    round(metal, brass, x, knot, z, width * .42, width * .55, width, 8);
    round(paint, 0x841e11, x, knot - len * .47, z, width * .39, width * .79, len * .94, 7);
    for (let i = 0; i < count; i++) {
      const angle = i * Math.PI * 2 / count;
      const h = len * (.94 + .11 * Math.sin(17 * i + x));
      const strand = new THREE.CylinderGeometry(width * .13, width * .22, h, 4, 4, true);
      strand.translate(width * .33, -h / 2, 0).rotateZ(width * .67 / h).rotateY(angle);
      add(paint, strand, i % 3 ? 0xb8371e : 0xe25a2d, x, knot, z);
    }
    for (const g of [...paint.slice(first), ...metal.slice(band)]) g.userData.fringe = {top, x, z};
  }

  // 井格式平棊与横梁；细饰略出木面，使斜看时仍有层次。
  ceiling();
  for (let i = -4; i <= 4; i++) {
    const x = i * 0.53;
    block(timber, chestnut, x, 3.743, 0, 0.069, 0.098, span);
    block(metal, bronze, x, 3.69, 0, 0.012, 0.009, span);
  }
  for (let i = -3; i <= 3; i++) {
    block(timber, 0x77412e, 0, 3.746, i * span / 8, 4.58, 0.086, 0.074);
  }
  moonBeam();
  for(const s of [-1,1]){
    // 梁肩抵住纵枋的内皮；端部缩成短榫，明榫头仅露出一厘米。
    block(timber,chestnut,s*2.32,3.316,end,.31,.054,.285);
    block(timber,walnut,s*2.481,3.512,end,.012,.132,.094);
    block(timber,walnut,s*2.108,3.249,end,.116,.084,.387);
  }
  for (const face of [-1, 1]) {
    const fascia = new THREE.PlaneGeometry(3.92, .175, 16, 1);
    if (face < 0) fascia.rotateY(Math.PI);
    add(paint, fascia, 0xffffff, 0, 3.48, end + face * .171, true);
    for (const dy of [-0.101, 0.101]) {
      block(metal, bronze, 0, 3.48 + dy, end + face * 0.177, 3.94, 0.015, 0.016);
    }
  }
  for (const side of [-1, 1]) {
    column(side);
    round(metal, bronze, side * lampX, 3.211, end, .038, .024, .021, 8);
  }

  function merge(name, parts, material, parent = group) {
    const mesh = new THREE.Mesh(mergeGeometries(parts, false), material);
    let start=0;
    const posts=[];
    for(const part of parts){
      const stop=start+part.attributes.position.count;
      if(part.userData.post!==undefined)posts.push({start,stop,x:part.userData.post});
      start=stop;
    }
    if(posts.length)mesh.geometry.userData.posts=posts;
    mesh.name = name;
    parent.add(mesh);
    return mesh;
  }
  const patina = surface(256, (u, v, noise, speck) =>
    214 + 39 * noise(u, v, 8, 8) + 44 * noise(u, v, 32, 32) + 48 * speck);
  const wear = surface(256, (u, v, noise, speck) => {
    const tarnish = .5 + .6 * noise(u, v, 8, 8) + .3 * noise(u, v, 32, 32) + .1 * speck;
    return [202 + 36 * speck, 82 + 143 * tarnish, 249 - 116 * tarnish];
  });
  merge('栗色木构', timber, railingMaterial());
  merge('牛腿与雀替', corbels, new THREE.MeshStandardMaterial({vertexColors:true,roughness:.86,color:0xc2b5a7}));
  merge('青石柱础', bases, new THREE.MeshStandardMaterial({vertexColors:true,roughness:.87}));
  merge('木纹圆柱', shafts, new THREE.MeshStandardMaterial({
    color:0x713929, vertexColors:true, roughness:.74, metalness:0, bumpScale:.0014
  }));
  merge('石础与彩画', paint, new THREE.MeshStandardMaterial({
    vertexColors:true, map:beamPainting(), bumpMap:patina, bumpScale:.0005, roughness:.82
  }));
  merge('鎏金镶边', metal, new THREE.MeshStandardMaterial({
    vertexColors:true, map:patina, metalness:.85, metalnessMap:wear,
    roughness:.65, roughnessMap:wear, bumpMap:wear, bumpScale:.00045
  }));
  // 灯盘留在梁上。只建一盏灯的局部模型，所有开间共用几何和材质。
  const lamp = new THREE.Group();
  lamp.name = '宫灯';
  lamp.position.set(lampX, 3.185, end);
  timber.length = paint.length = metal.length = 0;
  lantern();
  merge('灯骨', timber, group.getObjectByName('栗色木构').material, lamp);
  merge('八角灯纱', silk, new THREE.MeshBasicMaterial({color:0xffdb96}), lamp);
  for (const [parts, name] of [[paint, '石础与彩画'], [metal, '鎏金镶边']]) {
    const mesh = merge('灯饰', parts, group.getObjectByName(name).material, lamp);
    // 根部不移，穗尖受风更深。第三组相对位移使侧穗和散丝略有相位差。
    const count = mesh.geometry.attributes.position.count;
    const bend = [0,1,2].map(() => new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    let offset = 0;
    for (const g of parts) {
      const p = g.attributes.position, fringe = g.userData.fringe;
      if (fringe) {
        const {top, x, z} = fringe;
        for (let i = 0; i < p.count; i++) {
          const d = Math.max(0, top - p.getY(i));
          const flex = d * (.4 + 3 * d);
          const spread = Math.sin(17*x + 23*z) + (p.getX(i)-x) * 13;
          bend[0].setX(offset+i, flex);
          bend[1].setZ(offset+i, flex);
          bend[2].setXYZ(offset+i, flex*spread, d*d*1.2, -flex*spread*.5);
        }
      }
      offset += p.count;
    }
    mesh.geometry.morphTargetsRelative = true;
    mesh.geometry.morphAttributes.position = bend;
    mesh.updateMorphTargets();
  }
  for (const child of lamp.children) child.geometry.translate(-lampX, -3.185, -end);
  group.add(lamp);
  return group;
}
