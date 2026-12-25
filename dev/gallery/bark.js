import * as T from 'three';

// 枫皮的纵裂、鳞片与孔隙来自同一高度场。色层和高低层按整数格平铺。
export function mapleBark(){
  const w=384,h=640;
  let seed=937;
  const grid=Float32Array.from({length:256*256},()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296-.5;
  });
  function noise(u,v,n,m){
    const x=u*n,y=v*m,i=Math.floor(x),j=Math.floor(y);
    const a=x-i,b=y-j,s=a*a*(3-2*a),t=b*b*(3-2*b);
    const p=i&(n-1),q=(i+1)&(n-1),r=(j&(m-1))*256,k=((j+1)&(m-1))*256;
    return (grid[r+p]*(1-s)+grid[r+q]*s)*(1-t)+(grid[k+p]*(1-s)+grid[k+q]*s)*t;
  }
  const rgba=new Uint8ClampedArray(w*h*4),rg=new Uint8ClampedArray(w*h*2);
  for(let i=0;i<w*h;i++){
    const u=i%w/w,v=Math.floor(i/w)/h;
    const broad=noise(u,v,8,4),chips=noise(u,v,64,32),grit=noise(u,v,256,256);
    const x=u+.062*broad+.014*noise(u,v,16,16)+.005*chips;
    const ridge=noise(x,v,32,8),grain=noise(x,v,128,32);
    const crack=Math.max(0,1-8*Math.abs(ridge+.24*grain+.09*grit))**2;
    const lichen=T.MathUtils.smoothstep(broad+.45*chips+.19*grit,.27,.53);
    const l=137+53*broad+66*ridge+46*grain+34*chips+32*grit-78*crack;
    rgba[i*4]=l+16-24*lichen;rgba[i*4+1]=l+16*lichen;rgba[i*4+2]=l-9;rgba[i*4+3]=255;
    rg[2*i]=l-20*crack;rg[2*i+1]=205+37*crack+24*grit+18*lichen;
  }
  function wrap(bytes,format){
    const tex=new T.DataTexture(new Uint8Array(bytes.buffer),w,h,format);
    tex.wrapS=tex.wrapT=T.RepeatWrapping;
    tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
    tex.anisotropy=4;tex.generateMipmaps=tex.needsUpdate=true;
    return tex;
  }
  const map=wrap(rgba,T.RGBAFormat),relief=wrap(rg,T.RGFormat);
  map.colorSpace=T.SRGBColorSpace;
  return new T.MeshStandardMaterial({vertexColors:true,map,bumpMap:relief,bumpScale:.006,roughnessMap:relief});
}
