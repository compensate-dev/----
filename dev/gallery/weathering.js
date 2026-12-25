import * as T from 'three';

// 灰泥裂缝、毛细水渍随开间变化；统一高度场生成切线法线和粗糙度。
export function limewash(seed){
  const w=1024,h=640;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  const c=canvas.getContext('2d');
  function fault(x,y,a,len,depth){
    c.beginPath();c.moveTo(x,y);
    const branches=[];
    for(let i=0;i<len;i++){
      const angle=a+(rand()-.5)*1.65;
      x+=Math.cos(angle)*3;y+=Math.sin(angle)*3;
      c.lineTo(x,y);
      if(depth && rand()<.08)branches.push([x,y,a+(rand()<.5?-.89:.89),len*.32,depth-1]);
    }
    c.strokeStyle='#000';c.lineWidth=.44+depth*.31;c.stroke();
    branches.forEach(args=>fault(...args));
  }
  for(let i=0;i<12;i++){
    const left=i%2===0;
    fault(left?rand()*192:w-rand()*192,88+rand()*460,(left?0:Math.PI)+(rand()-.5)*2.6,14+rand()*44,2);
  }
  const cracks=c.getImageData(0,0,w,h).data;
  c.clearRect(0,0,w,h);
  for(let k=0;k<26;k++){
    const x=rand()*w,y=45+rand()*55,len=40+rand()*rand()*360;
    const g=c.createLinearGradient(x,y,x,y+len);
    g.addColorStop(0,'#0008');g.addColorStop(1,'#0000');
    c.fillStyle=g;
    for(let j=0;j<8;j++)c.fillRect(x+rand()*19,y,1+rand()*5,len*(.4+rand()*.6));
  }
  const rain=c.getImageData(0,0,w,h).data;
  const height=new Float32Array(w*h),albedo=new Uint8ClampedArray(w*h*4);
  const relief=new Uint8ClampedArray(w*h*4);
  const grid=Float32Array.from({length:65536},()=>rand()-.5);
  function noise(x,y,s){
    x/=s;y/=s;
    const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j;
    const a=(i+j*257)&65535;
    return (grid[a]*(1-u)+grid[(a+1)&65535]*u)*(1-v)
      +(grid[(a+257)&65535]*(1-u)+grid[(a+258)&65535]*u)*v;
  }
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=x+y*w,k=i*4;
    const patch=noise(x,y,64)+.55*noise(x,y,21)+.32*noise(x,y,7);
    const sand=rand()-.5+noise(x,y,2)*.64;
    const crack=cracks[k+3]/255;
    const damp=Math.max(0,(y-446)/112+patch*.46)+rain[k+3]/255*.49;
    const occlusion=Math.exp(-Math.min(x,w-x)/58)*.41+Math.exp(-y/89)*.65;
    const white=(202+patch*23+sand*14-damp*41-crack*82)*(1-occlusion);
    const row=Math.floor(y/14),col=Math.floor((x+row%2*27)/54);
    const loss=patch+.26*noise(x,y,122)+.11*sand+(y-437)/126+Math.abs(x/w-.5)*.29;
    const exposed=y>357 && loss>.99;
    const joint=y%14<1.4 || (x+row%2*27)%54<1.6;
    const brick=(joint?63:106+Math.sin(col*31+row*71)*15)+sand*16-damp*16;
    if(exposed)albedo.set([brick-4,brick,brick+1,255],k);
    else albedo.set([white+7,white-1-damp*4,white-16-damp*8,255],k);
    height[i]=sand*6+patch*18-crack*31-damp*5-(exposed?(joint?86:46):0);
    relief[k+3]=255;
  }
  for(let i=0;i<height.length;i++){
    const a=(height[i-1]??height[i])-(height[i+1]??height[i]);
    const b=(height[i+w]??height[i])-(height[i-w]??height[i]);
    const inv=127/Math.hypot(a,b,38);
    relief.set([128+a*inv,128+b*inv,128+38*inv],i*4);
  }
  function texture(pixels){
    const t=new T.DataTexture(new Uint8Array(pixels.buffer),w,h);
    t.flipY=true;t.generateMipmaps=true;t.anisotropy=4;
    t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.needsUpdate=true;
    return t;
  }
  const map=texture(albedo);
  map.colorSpace=T.SRGBColorSpace;
  return new T.MeshStandardMaterial({map,normalMap:texture(relief),normalScale:new T.Vector2(.55,.55),
    roughness:.91,side:T.DoubleSide});
}

export function motes(bay=0){
  const xyz=[],seeds=[];
  const f=n=>n-Math.floor(n);
  for(let i=0;i<76;i++){
    const n=i+bay*89;
    xyz.push((f(n*.618034)-.5)*4.3,.3+f(n*.754878)*2.64,(f(n*.414214)-.5)*4);
    seeds.push(f(n*.34197),f(n*.23173));
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geometry.setAttribute('seed',new T.Float32BufferAttribute(seeds,2));
  geometry.boundingSphere=new T.Sphere(new T.Vector3(0,1.62,0),3.5);
  // 每间一批微尘。到边界先淡出再绕回，全程只更新风程和时间。
  const dust=new T.Points(geometry,new T.ShaderMaterial({
    uniforms:{flow:{value:new T.Vector3()}},
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      uniform vec3 flow;
      attribute vec2 seed;
      varying float alpha;
      void main(){
        float t=flow.z, phase=seed.x*6.28318;
        vec3 p=position;
        p.xz+=flow.xy*(.68+seed.y*.6)+.095*vec2(sin(.93*t+phase),cos(1.22*t+phase));
        p.y+=.15*sin(.76*t+phase)+.04*cos(1.58*t+seed.y*14.);
        vec2 box=vec2(4.3,4.);
        vec2 uv=fract(p.xz/box+.5)-.5;
        p.xz=uv*box;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        float depth=max(.01,-mv.z);
        float fade=1.-smoothstep(.38,.5,max(abs(uv.x),abs(uv.y)));
        fade*=smoothstep(.24,.85,depth)*(1.-smoothstep(5.,10.,depth));
        alpha=fade*(.18+.24*seed.x)*(.78+.22*sin(1.43*t+phase));
        gl_PointSize=clamp((5.+7.*seed.y)/depth,1.5,7.);
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`
      varying float alpha;
      void main(){
        vec2 d=gl_PointCoord*2.-1.;
        gl_FragColor=vec4(1.,.86,.63,alpha*max(0.,1.-dot(d,d)));
      }`
  }));
  dust.name='斜阳浮尘';
  dust.layers.set(1);
  return dust;
}

export function createDustMotion(points){
  const flow=points.material.uniforms.flow.value;
  return (time,gust,dx,dz)=>{
    const distance=Math.max(0,Math.min(.15,time-flow.z))*(.052+.21*gust);
    flow.set(flow.x+dx*distance,flow.y+dz*distance,time);
  };
}
