// 主相机的深度已包含石面起伏、立柱和活动物件。只补近处的接触遮蔽，
// 大尺度檐影与间接光仍由场景负责。每像素最多读取 15 次深度。
export const contactShadow=`
  vec3 contactPosition(vec2 at){
    float d=texture2D(sceneDepth,at).r;
    float z=clipPlanes.x*clipPlanes.y/mix(clipPlanes.y,clipPlanes.x,d);
    return vec3((2.*at-1.)*z/projectionScale,-z);
  }
  float contactVisibility(vec2 uv){
    vec2 at=(floor(uv/pixelSize)+.5)*pixelSize;
    vec3 p=contactPosition(at);
    float z=-p.z;
    if(z>=18. || z>=clipPlanes.y*.999)return 1.;

    // 轮廓两侧取深度跳变较小的差分，避免把柱后远墙当成柱脚的切面。
    vec2 dx=vec2(pixelSize.x,0.),dy=vec2(0.,pixelSize.y);
    vec3 l=p-contactPosition(at-dx),r=contactPosition(at+dx)-p;
    vec3 b=p-contactPosition(at-dy),t=contactPosition(at+dy)-p;
    vec3 n=cross(abs(l.z)<abs(r.z)?l:r,abs(b.z)<abs(t.z)?b:t);
    n*=inversesqrt(max(dot(n,n),1.e-18));

    // 两圈交错的五边形固定在屏幕上。贴齐深度纹素中心，让斜面上的
    // 采样也落在同一个切平面内，不需要逐帧随机抖动来消除条纹。
    vec2 radiusPx=clamp(.095*projectionScale/(z*pixelSize),3.,54.);
    vec2 axis=vec2(.966,.259);
    const mat2 turn=mat2(.809017,.587785,-.587785,.809017);
    float occlusion=0.;
    for(int i=0;i<10;i++){
      vec2 offset=round(axis*radiusPx*((i%2==0)?.28:1.));
      vec2 sampleUv=at+offset*pixelSize;
      axis=turn*axis;
      if(any(lessThanEqual(sampleUv,vec2(0.))) || any(greaterThanEqual(sampleUv,vec2(1.))))continue;
      vec3 delta=contactPosition(sampleUv)-p;
      float d2=max(dot(delta,delta),1.e-7);
      float angle=(dot(n,delta)-.0025)*inversesqrt(d2);
      occlusion+=max(0.,angle-.075)*(1.-smoothstep(.0036,.1156,d2));
    }
    float fade=1.-smoothstep(8.,18.,z);
    return 1.-min(.35,.115*occlusion)*fade;
  }
`;
