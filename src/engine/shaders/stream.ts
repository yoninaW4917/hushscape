/** Where the stream runs, shared by the shader and by whoever paints its banks. */
export const STREAM_TOP = 592;
export const STREAM_LEN = 470;
export function streamAt(y: number): { x: number; half: number; t: number } {
  const t = Math.max(0, (y - STREAM_TOP) / STREAM_LEN);
  return { t, x: 842 + 96 * Math.sin(t * 4.4) * Math.sqrt(t) - 190 * t, half: 7 + 205 * Math.pow(t, 1.45) };
}

export const STREAM = /* glsl */ `
uniform vec3 uSky, uDeep, uGlint; uniform float uFlow; uniform vec2 uSunPos;
void main(){
  float t = max(0.0, (vPos.y-${STREAM_TOP}.0)/${STREAM_LEN}.0);
  float cx = 842.0 + 96.0*sin(t*4.4)*sqrt(t) - 190.0*t;
  float w = 7.0 + 205.0*pow(t,1.45);
  float u = (vPos.x-cx)/w;
  float shore = (noise(vec2(vPos.y/(6.0+22.0*t), sign(u)*3.0))-0.5)*0.24;
  float in_ = 1.0+shore-abs(u);
  float a = smoothstep(0.0, 0.05+0.02/(t+0.1), in_);
  if(a < 0.004) discard;
  float z = 1.0/(t+0.13);
  float s = uTime*0.55;
  // The middle runs faster than the edges, as real water does.
  float run = s*(1.15-0.5*u*u);
  float broad = noise(vec2(u*2.6+0.6*noise(vec2(u*3.0,z*2.0)), z*2.6+run));
  float bend = 0.7*noise(vec2(u*2.0+3.0, z*3.1+run*1.2));
  float fine = noise(vec2(u*6.0+bend*3.0, z*9.0+run*2.4));
  float finer = noise(vec2(u*13.0+bend*6.0, z*21.0+run*4.3));
  float ripple = broad*0.5+fine*0.32+finer*0.18;
  vec3 c = mix(uDeep, uSky, smoothstep(0.25,1.0, 0.4*(1.0-t)+ripple*0.8));
  c *= 0.74+0.26*smoothstep(0.0,0.35,in_);
  // Threads of light, and small falls of foam where it quickens.
  float line = smoothstep(0.6,0.86,fine*0.55+finer*0.5);
  c += uGlint*line*(0.12+0.3*uFlow)*(1.0-0.35*t);
  float glitter = smoothstep(0.71,0.86,finer)*exp(-pow((vPos.x-uSunPos.x)/230.0,2.0));
  c += uGlint*glitter*0.7;
  float foam = smoothstep(0.17,0.0,in_)*smoothstep(0.35,0.75,fine+0.25*broad)
             + smoothstep(0.73,0.9,broad+0.3*finer*uFlow)*uFlow*0.7;
  c = mix(c, uSky*0.6+0.35*uGlint+0.12, clamp(foam,0.0,1.0)*0.65);
  c += uHover*0.09;
  a *= uAlpha*smoothstep(0.0,0.03,t);
  frag = vec4(c*a, a);
}`;
