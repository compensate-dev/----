// 以米为单位，沿风为 p、横风为 q。阵风先扫过池面，水波传播得慢，彼此交错。
// GLSL 供水面和浮萍共用；荷梗、浮叶在 CPU 上按株采样，倒影和投影也随之更新。
const windGain=1.34;
export const pondMotionGLSL=`
  vec4 pondMotion(vec2 worldXZ,vec4 air){
    vec2 wind=air.zw,side=vec2(-wind.y,wind.x);
    float p=dot(worldXZ,wind),q=dot(worldXZ,side),t=air.x;
    float local=t-.19*p;
    float front=.5+.5*sin(.73*local+1.28+.27*sin(.39*local));
    float band=.5+.5*sin(1.62*local+.68*sin(.93*q-.44*t)-.52*p);
    float pressure=${windGain}*(.12+.30*air.y+.73*front*front+.47*band*band);
    float curve=1.67*q-.41*t;
    vec2 phase=vec2(4.6*p+.81*sin(curve)-4.05*t,8.3*p-2.47*q-6.12*t);
    vec2 amplitude=pressure*vec2(.0055,.0027);
    float height=dot(amplitude,sin(phase));
    vec2 gradient=-amplitude*cos(phase);
    vec2 slope=wind*dot(gradient,vec2(4.6,8.3))
              +side*dot(gradient,vec2(1.3527*cos(curve),-2.47));
    return vec4(pressure,height,slope);
  }`;

export function samplePond(p,q,t,gust,out){
  const local=t-.19*p;
  const front=.5+.5*Math.sin(.73*local+1.28+.27*Math.sin(.39*local));
  const band=.5+.5*Math.sin(1.62*local+.68*Math.sin(.93*q-.44*t)-.52*p);
  out.pressure=windGain*(.12+.30*gust+.73*front*front+.47*band*band);
  const curve=1.67*q-.41*t;
  const a=4.6*p+.81*Math.sin(curve)-4.05*t,b=8.3*p-2.47*q-6.12*t;
  out.height=out.pressure*(.0055*Math.sin(a)+.0027*Math.sin(b));
  out.pitch=out.pressure*(.0253*Math.cos(a)+.02241*Math.cos(b));
  out.roll=out.pressure*(.00744*Math.cos(a)*Math.cos(curve)-.00667*Math.cos(b));
}
