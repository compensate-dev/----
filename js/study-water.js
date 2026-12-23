// 江面与天空分层：静景只在尺寸变化时重画，水面取同一幅画的下半部折射。
(() => {
  const portrait = matchMedia('(max-width:760px) and (orientation:portrait), (max-width:610px)');
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const smooth = (a,b,x) => {
    const t=clamp((x-a)/(b-a),0,1);
    return t*t*(3-2*t);
  };
  const tau = Math.PI * 2;
  function pondEdges(x) {
    const cove=Math.exp(-((x-.56)/.12)**2);
    return {
      top:.548-.018*cove+.045*smooth(.88,.99,x)+.04*(1-smooth(.30,.47,x)),
      bottom:.825+.018*smooth(.40,.62,x)-.095*smooth(.88,.99,x),
      sides:smooth(.39,.42,x)*(1-smooth(.965,.99,x))
    };
  }
  function pondCoverage(x,y) {
    const edge=pondEdges(x);
    return edge.sides*smooth(edge.top,edge.top+.018,y)
      *(1-smooth(edge.bottom-.025,edge.bottom,y));
  }

  function paint(canvas, images, width, height) {
    const [courtyard] = images;
    const ctx = canvas.getContext('2d');
    const scale = Math.min(devicePixelRatio, 2, 2560 / width, 2000 / height);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.scale(canvas.width / width, canvas.height / height);
    const cover = Math.max(width/courtyard.width, height/courtyard.height);
    const imageWidth = courtyard.width * cover;
    const imageHeight = courtyard.height * cover;
    const left = (width-imageWidth)/2;
    const top = (height-imageHeight)/2;
    ctx.drawImage(courtyard,left,top,imageWidth,imageHeight);

    // Keep the rain courtyard distinct from the homepage while giving the study
    // title a quiet, ink-dark field to sit on.
    const side = ctx.createLinearGradient(0,0,width*.78,0);
    side.addColorStop(0,'rgba(4,20,25,.83)');
    side.addColorStop(.58,'rgba(5,24,29,.53)');
    side.addColorStop(1,'rgba(5,24,29,.08)');
    ctx.fillStyle = side;
    ctx.fillRect(0,0,width,height);
    const veil = ctx.createLinearGradient(0,0,0,height);
    veil.addColorStop(0,'rgba(4,17,22,.18)');
    veil.addColorStop(.45,'rgba(5,22,27,.02)');
    veil.addColorStop(1,'rgba(3,18,23,.43)');
    ctx.fillStyle = veil;
    ctx.fillRect(0,0,width,height);

    // The illustration's pond meets the stepping stones at roughly this line.
    // Keep its reflection in sync with the interactive water canvas below.
    return clamp(top + imageHeight*.47, height*.38, height*.58);
  }

  // 双缓冲高度场；横向波速比纵向快，模拟俯看江面的透视压缩。
  function waves(width, height) {
    const cols = clamp(Math.round(width/4),96,360);
    const rows = clamp(Math.round(height/2.55),72,210);
    let current = new Float32Array(cols*rows), previous = new Float32Array(cols*rows);
    const slope = new Uint8Array(cols*rows*2).fill(128);
    function drop(x,y,force) {
      const cx=x*cols, cy=y*rows;
      for(let j=Math.max(1,Math.floor(cy)-5);j<=Math.min(rows-2,cy+5);j++){
        for(let i=Math.max(1,Math.floor(cx)-5);i<=Math.min(cols-2,cx+5);i++){
          const d=(i-cx)**2+(j-cy)**2;
          current[j*cols+i]+=force*Math.exp(-d*.21);
        }
      }
    }
    function step() {
      for(let y=1;y<rows-1;y++){
        for(let i=y*cols+1,end=i+cols-2;i<end;i++){
          const dx=current[i+1]-current[i-1],dy=current[i+cols]-current[i-cols];
          slope[i*2]=clamp(128+dx*46,0,255);
          slope[i*2+1]=clamp(128+dy*46,0,255);
          const neighbours=current[i+1]+current[i-1]+current[i+cols]+current[i-cols];
          previous[i]=.985*(.46*neighbours+.16*current[i]-previous[i]);
        }
      }
      [current,previous]=[previous,current];
    }
    return {cols,rows,drop,step,slope};
  }

  function refract(canvas) {
    const gl=canvas.getContext('webgl',{alpha:true,antialias:false,depth:false,powerPreference:'low-power'});
    if(!gl)return null;
    gl.clearColor(0,0,0,0);
    const program=gl.createProgram();
    function attach(type,source) {
      const shader=gl.createShader(type);
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      gl.attachShader(program,shader);
      gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER,`
      attribute vec2 point;
      varying vec2 uv;
      void main(){
        uv=point*vec2(.5,-.5)+.5;
        gl_Position=vec4(point,0.,1.);
      }`);
    attach(gl.FRAGMENT_SHADER,`
      precision highp float;
      varying vec2 uv;
      uniform sampler2D scene, gradient;
      uniform vec2 texel;
      uniform float shore,time;
      void main(){
        vec2 p=vec2(uv.x,mix(shore,1.,uv.y));
        vec2 n=texture2D(gradient,uv).ra-128./255.;
        float breeze=sin(uv.y*137.+time+uv.x*14.)+.6*sin(uv.y*311.-time*1.4+uv.x*9.);
        float cove=exp(-pow((p.x-.56)/.12,2.));
        float waterTop=.548-.018*cove+.045*smoothstep(.88,.99,p.x)
          +.04*(1.-smoothstep(.30,.47,p.x));
        float waterBottom=.825+.018*smoothstep(.40,.62,p.x)-.095*smoothstep(.88,.99,p.x);
        float waterShape=smoothstep(.39,.42,p.x)*(1.-smoothstep(.965,.99,p.x))
          *smoothstep(waterTop,waterTop+.018,p.y)
          *(1.-smoothstep(waterBottom-.025,waterBottom,p.y));
        float mask=waterShape*smoothstep(0.,.07,uv.y);
        vec2 bend=vec2(breeze*.76,breeze*.51)+n*vec2(46.,32.);
        vec3 col=texture2D(scene,p+texel*bend*mask).rgb;
        float glint=(n.x*.38-n.y)*mask;
        col+=vec3(.81,.96,1.)*glint*.61+vec3(.97,.72,.34)*glint*glint;
        gl_FragColor=vec4(col,waterShape);
      }`);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))return null;
    gl.useProgram(program);
    const location=name=>gl.getUniformLocation(program,name);
    const clock=location('time');
    const point=gl.getAttribLocation(program,'point');
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    gl.vertexAttribPointer(point,2,gl.FLOAT,false,0,0);
    gl.enableVertexAttribArray(point);
    const type=gl.TEXTURE_2D;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
    for(const [index,name] of ['scene','gradient'].entries()){
      gl.activeTexture(gl.TEXTURE0+index);
      gl.bindTexture(type,gl.createTexture());
      gl.texParameteri(type,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(type,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texParameteri(type,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(type,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.uniform1i(location(name),index);
    }
    return (scene,field,width,height,shore)=>{
      canvas.width=scene.width;
      canvas.height=Math.round(scene.height*(1-shore/height));
      canvas.style.top=`${shore}px`;
      canvas.style.height=`${height-shore}px`;
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.uniform2f(location('texel'),1/width,1/height);
      gl.uniform1f(location('shore'),shore/height);
      gl.activeTexture(gl.TEXTURE0);
      gl.texImage2D(type,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,scene);
      gl.activeTexture(gl.TEXTURE1);
      const {cols,rows,slope}=field;
      gl.texImage2D(type,0,gl.LUMINANCE_ALPHA,cols,rows,0,gl.LUMINANCE_ALPHA,gl.UNSIGNED_BYTE,null);
      return time=>{
        gl.uniform1f(clock,time);
        gl.texSubImage2D(type,0,0,0,cols,rows,gl.LUMINANCE_ALPHA,gl.UNSIGNED_BYTE,slope);
        gl.drawArrays(gl.TRIANGLES,0,3);
      };
    };
  }

  // 无 WebGL（或本地文件不允许上传纹理）时分块移动原画，仍沿用同一片波场。
  function canvasWater(canvas) {
    const ctx=canvas.getContext('2d');
    return (scene,field,width,height,shore)=>{
      canvas.width=scene.width;
      canvas.height=Math.round(scene.height*(1-shore/height));
      canvas.style.top=`${shore}px`;
      canvas.style.height=`${height-shore}px`;
      const {cols,rows,slope}=field;
      const dx=canvas.width/cols,dy=canvas.height/rows;
      const shoreY=Math.round(scene.height*shore/height);
      return ()=>{
        ctx.clearRect(0,0,canvas.width,canvas.height);
        ctx.save();
        ctx.beginPath();
        const left=[],right=[];
        for(let i=0;i<=80;i++){
          const x=i/80,edge=pondEdges(x);
          left.push([x*canvas.width,(edge.top-shore/height)/(1-shore/height)*canvas.height]);
          right.push([x*canvas.width,(edge.bottom-shore/height)/(1-shore/height)*canvas.height]);
        }
        ctx.moveTo(...left[0]);
        for(let i=1;i<left.length;i++)ctx.lineTo(...left[i]);
        for(let i=right.length-1;i>=0;i--)ctx.lineTo(...right[i]);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(scene,0,shoreY,scene.width,scene.height-shoreY,0,0,canvas.width,canvas.height);
        for(let j=1;j<rows-1;j++){
          const sceneY=shore/height+(1-shore/height)*j/(rows-1);
          for(let i=1;i<cols-1;i++){
            const sceneX=i/(cols-1);
            const shape=pondCoverage(sceneX,sceneY);
            if(shape<.08)continue;
            const index=(j*cols+i)*2;
            const sx=(slope[index]-128)/12,sy=(slope[index+1]-128)/18;
            if(Math.abs(sx)+Math.abs(sy)<.35)continue;
            const x=Math.floor(i*dx),y=Math.floor(j*dy);
            ctx.drawImage(scene,x+sx,shoreY+y+sy,dx+1,dy+1,x,y,dx+1,dy+1);
          }
        }
        ctx.restore();
      };
    };
  }

  window.createStudyRiver=home=>{
    const scene=home.querySelector('.study-landscape');
    const hint=home.querySelector('.study-ripple-hint');
    let surface=home.querySelector('.study-current');
    let active=false,images,loading,renderer,field,draw,width,height,shore;
    let lastPoint,frame=0,lastTime=0,elapsed=0,nextDrop=1.2;
    function tick(now) {
      frame=requestAnimationFrame(tick);
      if(now-lastTime<1000/32)return;
      elapsed+=Math.min(.08,(now-lastTime)/1000);
      lastTime=now;
      if(elapsed>=nextDrop){
        field.drop(.47+Math.random()*.47,.19+Math.random()*.54,1.5);
        nextDrop=elapsed+2.4+Math.random()*2;
      }
      field.step();
      field.step();
      draw(elapsed);
    }
    function fallback(){
      const plain=surface.cloneNode(false);
      surface.replaceWith(plain);
      surface=plain;
      renderer=canvasWater(surface);
    }
    function resize() {
      if(!active||!images||document.hidden)return;
      width=home.clientWidth;
      height=home.clientHeight;
      if(!width||!height)return;
      shore=paint(scene,images,width,height);
      home.style.setProperty('--water-height',`${height-shore}px`);
      if(reduced.matches)return;
      if(!renderer){
        if(location.protocol!=='file:')renderer=refract(surface);
        if(!renderer)fallback();
        else surface.addEventListener('webglcontextlost',()=>{fallback();sync();},{once:true});
      }
      field=waves(width,height-shore);
      draw=renderer(scene,field,width,height,shore);
      draw(elapsed);
      if(!frame)frame=requestAnimationFrame(tick);
    }
    function sync(){
      cancelAnimationFrame(frame);
      frame=0;
      lastPoint=null;
      surface.hidden=hint.hidden=!active||reduced.matches||!images;
      if(!active||document.hidden)return;
      if(!images){
        if(loading)return;
        loading=true;
        Promise.all(['recite-rain-courtyard'].map(async name=>{
          const image=new Image();
          image.src=`../assets/image/${name}.jpg`;
          await image.decode();
          return image;
        })).then(loaded=>{images=loaded;sync();}).catch(()=>{loading=false;});
        return;
      }
      lastTime=performance.now();
      resize();
    }
    function disturb(event) {
      if(!frame||event.target.closest('a')){lastPoint=null;return;}
      const box=home.getBoundingClientRect();
      const x=(event.clientX-box.left)/width,y=(event.clientY-box.top-shore)/(height-shore);
      if(y<=0||y>=1){lastPoint=null;return;}
      const sceneY=shore/height+y*(1-shore/height);
      if(pondCoverage(x,sceneY)<.1){lastPoint=null;return;}
      const press=event.type==='pointerdown';
      const from=press||!lastPoint ? {x,y} : lastPoint;
      const distance=Math.hypot((x-from.x)*width,(y-from.y)*(height-shore));
      if(!press&&lastPoint&&distance<4)return;
      const count=clamp(Math.ceil(distance/10),1,12);
      for(let i=1;i<=count;i++){
        field.drop(from.x+(x-from.x)*i/count,from.y+(y-from.y)*i/count,press?6.2:1.7);
      }
      lastPoint={x,y};
      hint.classList.add('is-known');
    }
    for(const name of ['pointerdown','pointermove'])home.addEventListener(name,disturb,{passive:true});
    for(const name of ['pointerleave','pointercancel','pointerup'])home.addEventListener(name,()=>{lastPoint=null;});
    new ResizeObserver(()=>{
      if(width!==home.clientWidth||height!==home.clientHeight)resize();
    }).observe(home);
    reduced.addEventListener('change',sync);
    document.addEventListener('visibilitychange',sync);
    return visible=>{active=visible;sync();};
  };
})();
