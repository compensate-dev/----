import * as T from 'three';

// 叶脉画在展开的叶面上，跟着几何褶皱一起翻卷。其余水草、莲房和茎不采样这张图。
export function lotusVeins(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=512;
  const ctx=canvas.getContext('2d');
  let seed=815;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  ctx.fillStyle='#eee7dc';
  ctx.fillRect(0,0,512,512);
  ctx.translate(256,256);
  for(let i=0;i<1250;i++){
    const x=rand()*512-256,y=rand()*512-256;
    const r=1+17*rand()**4;
    const wash=ctx.createRadialGradient(x,y,0,x,y,r);
    wash.addColorStop(0,`rgba(92,46,21,${.08+.35*rand()})`);
    wash.addColorStop(1,'rgba(92,46,21,0)');
    ctx.fillStyle=wash;
    ctx.fillRect(x-r,y-r,2*r,2*r);
  }
  ctx.lineCap='round';
  for(let i=0;i<12;i++){
    ctx.rotate(Math.PI/6);
    const drift=rand()*10-5;
    // 一级脉两侧分叉，末端渐细、渐淡，叶缘附近不连成整圈。
    for(let j=0;j<20;j++){
      const x=32+9*j+rand()*5,side=j%2?1:-1;
      const y=side*Math.min(235-x,x*.31)*(.68+.45*rand());
      ctx.beginPath();
      ctx.moveTo(x,drift*x/240);
      ctx.quadraticCurveTo(x+13,y*.3,x+Math.abs(y)*.65,y);
      ctx.lineWidth=.65+rand()*.95;
      ctx.strokeStyle='rgba(113,77,42,.34)';
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(0,0);
    ctx.quadraticCurveTo(130,drift,241,0);
    ctx.lineWidth=4;
    ctx.strokeStyle='rgba(111,68,30,.42)';
    ctx.stroke();
    ctx.lineWidth=1.9;
    ctx.strokeStyle='#fff4c5';
    ctx.stroke();
  }
  ctx.fillStyle='#fff';
  ctx.fillRect(-256,240,16,16);
  const tex=new T.CanvasTexture(canvas);
  tex.colorSpace=T.SRGBColorSpace;
  tex.anisotropy=4;
  return tex;
}
