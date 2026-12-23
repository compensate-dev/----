// 天空、山谷和庭院从同一片云取光。沿斜阳投到积云中层，云影不随镜头转动。
export const duskLight=`
  uniform highp sampler3D weather;
  uniform vec3 sunDirection;
  uniform float skyTime;
  const vec3 cloudScale=vec3(.0038,.0064,.00193);
  vec3 cloudDrift(){return vec3(-.0014,.00016,.00089)*skyTime;}
  float cloudDensity(vec3 p){
    float body=textureLod(weather,p,0.).r;
    float fringe=textureLod(weather,p*3.87+cloudDrift()*.54,0.).r;
    return .76*body+.24*fringe;
  }
  float cloudLight(vec3 point){
    vec3 hit=point+sunDirection*((127.5-point.y)/sunDirection.y);
    float density=cloudDensity(hit*cloudScale+cloudDrift());
    return 1.-smoothstep(.421,.579,density);
  }
  vec3 duskHaze(vec3 ray,float light,float height){
    float facing=dot(ray,sunDirection);
    float rose=smoothstep(-.52,.82,facing);
    float gold=pow(max(0.,facing),5.);
    vec3 shade=mix(vec3(.168,.134,.191),vec3(.47,.18,.145),rose);
    vec3 lit=mix(vec3(.35,.235,.252),vec3(.83,.302,.176),rose);
    lit=mix(lit,vec3(1.58,.678,.19),gold);
    return mix(shade,lit,.15+.85*light)*(.82+.32*height);
  }
`;

// 三条山谷各有一层流雾。各自保留原来的光学厚度，在雾丝所在的高度取霞色。
export const mountainAir=`
  ${duskLight}
  vec4 mistBank(vec3 ray,float endRadius,float radius,float level,float width){
    float reach=smoothstep(radius-4.5,radius+3.5,endRadius);
    if(reach<=0.)return vec4(0.);
    vec2 face=normalize(ray.xz);
    float start=dot(cameraPosition.xz,face);
    float run=sqrt(radius*radius-dot(cameraPosition.xz,cameraPosition.xz)+start*start)-start;
    vec3 p=cameraPosition+ray*(run/length(ray.xz));
    float y=(p.y-level)/width;
    if(abs(y)>3.8)return vec4(0.);
    vec3 flow=p*vec3(.014,.071,.016)+skyTime*vec3(-.0021,.00017,.0013);
    float swell=texture(weather,flow).r-.5;
    float silk=texture(weather,flow*3.21+vec3(swell*.38)).r-.5;
    float strand=y+2.6*swell+.85*silk;
    float weight=.19+.76*smoothstep(-.11,.15,swell+.64*silk);
    float density=reach*weight*(.62*exp(-strand*strand)+.38*exp(-.33*y*y));
    float height=smoothstep(8.,21.,p.y);
    vec3 vapor=duskHaze(ray,cloudLight(p),height);
    return vec4(vapor,1.)*density;
  }
  vec3 valleyMist(vec3 color,vec3 ray,float radius){
    if(ray.y>.55||ray.y<.02)return color;
    vec4 mist=.58*mistBank(ray,radius,46.,10.45,1.44)
      +.78*mistBank(ray,radius,55.,15.05,1.57)
      +.57*mistBank(ray,radius,65.,18.95,1.32);
    return mix(color,mist.rgb/max(mist.a,.0001),1.-exp(-mist.a));
  }
  vec3 aerialPerspective(vec3 color,vec3 point,float light){
    vec3 path=point-cameraPosition;
    vec3 ray=normalize(path);
    float radius=length(point.xz);
    float depth=.0039*max(0.,length(path)-25.)+.0046*max(0.,radius-47.);
    vec3 air=.56*duskHaze(ray,light,.56);
    return valleyMist(mix(color,air,1.-exp(-depth)),ray,radius);
  }
`;
