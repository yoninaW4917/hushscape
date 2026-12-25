/** Small living things made of light. */

/** Motes hanging in warm or cold light. */
export const DUST = /* glsl */ `
uniform vec4 uBox; uniform vec3 uColor; uniform float uSize, uRise;
void main(){
  float id = float(gl_InstanceID);
  vec2 h = hash2(id+2.0);
  float z = hash(id*5.3);
  float y = fract(h.y - uTime*uRise*(0.4+z)/uBox.w);
  vec2 p = uBox.xy + vec2(h.x, y)*uBox.zw;
  p += vec2(sin(uTime*0.23*(0.6+z)+id), cos(uTime*0.19*(0.5+h.x)+id*2.0))*vec2(34.0,20.0);
  p.x += uGust*22.0*z;
  float r = uSize*(0.5+1.5*z*z);
  float tw = 0.45+0.55*sin(uTime*(0.4+z)+id*3.0);
  vUv = aCorner*2.0-1.0;
  vColor = vec4(uColor, tw*tw*sin(3.1416*y)*present(id)*uAlpha);
  gl_Position = place(p+vUv*r);
}
//---
void main(){ float a = pow(max(0.0,1.0-length(vUv)),1.6)*vColor.a; frag = vec4(vColor.rgb*a, 0.0); }`;

/** Fireflies: unhurried loops, each with its own private rhythm of light. */
export const FIREFLIES = /* glsl */ `
uniform vec4 uBox; uniform vec3 uColor; uniform float uSize;
void main(){
  float id = float(gl_InstanceID);
  vec2 h = hash2(id+11.0);
  float z = hash(id*3.7);
  vec2 p = uBox.xy + h*uBox.zw;
  float a = uTime*(0.16+0.16*z);
  p += vec2(sin(a*1.3+id*2.0)+0.5*sin(a*2.9+id), cos(a+id)*0.7+0.4*sin(a*2.3+id*5.0))*(42.0+50.0*z);
  float blink = pow(max(0.0, sin(uTime*(0.55+0.5*z)+id*4.1)), 3.0);
  vUv = aCorner*2.0-1.0;
  vColor = vec4(uColor, blink*present(id)*uAlpha);
  gl_Position = place(p+vUv*uSize*(0.6+0.8*z));
}
//---
void main(){
  float d = length(vUv);
  float a = (exp(-d*d*42.0)*1.25 + 0.3*pow(max(0.0,1.0-d),2.5))*vColor.a;
  frag = vec4(mix(vColor.rgb, vec3(1.0,1.0,0.85), exp(-d*d*60.0))*a, 0.0);
}`;

/** Sparks climbing out of a fire; `uBurst` throws more after a pop. */
export const EMBERS = /* glsl */ `
uniform vec2 uFrom; uniform vec3 uColor; uniform float uSpread, uHeight, uBurst;
void main(){
  float id = float(gl_InstanceID);
  float z = hash(id*2.9);
  float t = uTime*(0.22+0.22*z) + hash(id);
  float p = fract(t), cyc = mod(floor(t), 83.0);
  vec2 h = hash2(id*1.9+cyc*0.7);
  vec2 q = uFrom + vec2((h.x-0.5)*uSpread, 0.0);
  q.y -= uHeight*p*(0.45+0.75*h.y);
  q.x += sin(p*7.0+id*3.0)*16.0*p + (h.x-0.5)*uSpread*p;
  vUv = aCorner*2.0-1.0;
  vColor = vec4(mix(uColor, vec3(1.0,0.32,0.08), p), pow(1.0-p,1.5)*(0.35+uBurst)*present(id)*uAlpha);
  gl_Position = place(q+vUv*(1.8+2.6*z)*(1.0-0.5*p));
}
//---
void main(){ float d = length(vUv); float a = smoothstep(1.0,0.1,d)*vColor.a; frag = vec4(vColor.rgb*a*1.5, 0.0); }`;

/** Leaves letting go, one at a time. */
export const LEAVES = /* glsl */ `
uniform vec4 uBox; uniform vec3 uColorA, uColorB;
void main(){
  float id = float(gl_InstanceID);
  float z = hash(id*1.9);
  float t = uTime*(0.035+0.035*z) + hash(id+4.0);
  float p = fract(t), cyc = mod(floor(t), 61.0);
  vec2 h = hash2(id*2.3+cyc);
  vec2 q = uBox.xy + vec2(h.x, p)*uBox.zw;
  float sw = uTime*(0.9+z)+id*2.0;
  q.x += sin(sw)*30.0 + p*120.0*(0.5+uGust);
  float an = sin(sw+1.0)*1.1+id;
  vec2 c = aCorner*2.0-1.0;
  c.y *= 0.42*(0.35+0.65*abs(cos(sw*0.8)));
  float s = 5.0+7.0*z;
  vUv = aCorner*2.0-1.0;
  vColor = vec4(mix(uColorA,uColorB,h.y), smoothstep(0.0,0.06,p)*smoothstep(1.0,0.86,p)*present(id)*uAlpha);
  gl_Position = place(q + mat2(cos(an),sin(an),-sin(an),cos(an))*c*s);
}
//---
void main(){
  float w = 1.0-vUv.x*vUv.x;
  float a = smoothstep(0.0,0.25,w-abs(vUv.y))*vColor.a;
  frag = vec4(vColor.rgb*(0.8+0.3*step(0.0,vUv.y))*a, a);
}`;

/** Birds on the wing, drawn as two beating strokes. */
export const GULLS = /* glsl */ `
uniform vec4 uBox; uniform vec3 uColor; uniform float uSize, uSpeed, uNear;
void main(){
  float id = float(gl_InstanceID);
  float z = hash(id*4.3+uNear);
  float dir = hash(id*7.7) > 0.5 ? 1.0 : -1.0;
  float t = uTime*uSpeed*(0.7+0.6*z) + hash(id+3.0)*7.0;
  float x = fract(t);
  if(dir < 0.0) x = 1.0-x;
  vec2 p = uBox.xy + vec2(x*1.3-0.15, 0.15+0.7*hash(id*2.1))*uBox.zw;
  p.y += sin(t*17.0+id)*24.0 + sin(t*41.0)*7.0;
  float glide = smoothstep(-0.2, 0.7, sin(uTime*0.42+id*2.7));
  vUv = aCorner*2.0-1.0;
  float flap = mix(sin(uTime*(5.4+1.6*z)+id)*0.42, 0.16, glide);
  vColor = vec4(uColor, flap);
  float tilt = dir*(-0.1)+cos(t*17.0+id)*0.14*dir;
  vec2 c = vec2(vUv.x, vUv.y)*uSize*(0.55+0.65*z)*step(id/uCount, uAmount);
  gl_Position = place(p + mat2(cos(tilt),sin(tilt),-sin(tilt),cos(tilt))*c);
}
//---
void main(){
  float x = abs(vUv.x), f = vColor.a;
  // Each wing lifts to the wrist, then droops to the tip.
  float wing = -f*(1.25*sin(min(x,1.0)*2.2)) + 0.62*x*x*(0.4+f*0.5) + 0.05;
  float thick = 0.095*(1.0-x*x)*(1.0+0.5*exp(-x*18.0)) + 0.075*exp(-x*x*140.0);
  float a = smoothstep(0.045, 0.0, abs(vUv.y-wing)-thick)*step(x,0.98);
  vec3 c = vColor.rgb*(1.0-0.35*smoothstep(0.7,0.95,x)) + 0.12*step(vUv.y,wing);
  frag = vec4(c*a, a);
}`;

/** Fire in three tones, shaped by rising noise: closer to ink than to video. */
export const FLAME = /* glsl */ `
uniform float uPower, uSeed; uniform vec3 uCore, uBody, uEdge;
void main(){
  vec2 p = vec2((vUv.x-0.5)*2.0, 1.0-vUv.y);
  float h = 0.42+0.55*uPower;
  float y = p.y/h;
  float lean = (noise(vec2(uTime*0.9+uSeed, p.y*1.6))-0.5)*0.75*p.y;
  float x = p.x + lean;
  // Several tongues side by side, each stretching at its own pace.
  float tongues = 0.6+0.4*noise(vec2(x*4.2+uSeed*3.0, uTime*1.5));
  float n = fbm3(vec2(x*3.0+uSeed, p.y*2.6-uTime*1.95)) - 0.5;
  float fine = noise(vec2(x*9.0, p.y*6.0-uTime*4.1)) - 0.5;
  float width = 0.86*sqrt(max(0.0,1.0-y*0.94))*(0.6+0.4*tongues);
  float f = (width-abs(x))*1.35 + n*(0.55+0.9*y) + fine*0.22*y - y*y*(1.5-tongues);
  f *= smoothstep(0.0, 0.05, p.y);
  float edge = smoothstep(0.02, 0.16, f), body = smoothstep(0.2, 0.4, f), core = smoothstep(0.52, 0.86, f-y*0.32);
  vec3 c = uEdge*edge;
  c = mix(c, uBody, body);
  c = mix(c, uCore, core);
  float a = edge*uAlpha*smoothstep(0.0,0.12,uPower);
  frag = vec4(c*a, a*0.82);
}`;

/** A single candle flame: a leaning teardrop with a cool root. */
export const CANDLE = /* glsl */ `
uniform float uPower, uSeed;
void main(){
  vec2 p = vec2((vUv.x-0.5)*2.0, 1.0-vUv.y);
  float f = noise(vec2(uTime*2.6+uSeed*9.0, 1.0)), g = noise(vec2(uTime*7.0+uSeed*5.0, 3.0));
  float h = (0.5+0.12*f+0.05*g)*uPower;
  float y = (p.y-0.16)/max(h,0.01);
  float x = p.x + (noise(vec2(uTime*1.7+uSeed, p.y*2.0))-0.5)*0.3*max(y,0.0) + 0.02*sin(uTime*11.0+p.y*9.0)*y;
  float w = 0.17*pow(clamp(y,0.0,1.0),0.42)*pow(clamp(1.0-y,0.0,1.0),0.75)*2.0;
  float d = (w-abs(x))/0.17;
  float in_ = step(0.0,y)*step(y,1.0);
  float a = smoothstep(0.0,0.35,d)*in_;
  vec3 c = mix(vec3(1.0,0.52,0.14), vec3(1.0,0.93,0.72), smoothstep(0.15,0.85,d));
  c = mix(vec3(0.25,0.35,0.9), c, smoothstep(0.02,0.24,y));
  float r = length(vec2(p.x, (p.y-0.16-h*0.45)*1.05));
  float halo = pow(max(0.0,1.0-r/0.95),2.4)*0.42*uPower*(0.85+0.3*f);
  frag = vec4((c*a*1.1 + vec3(1.0,0.55,0.2)*halo)*uAlpha, a*0.75*uAlpha);
}`;

/** Steam or chimney smoke. */
export const STEAM = /* glsl */ `
uniform vec3 uColor; uniform float uSpeed;
void main(){
  float y = 1.0-vUv.y;
  float bend = (noise(vec2(y*2.2-uTime*uSpeed*1.4, 4.0))-0.5)*0.75*y;
  float x = (vUv.x-0.5)*2.0 + bend;
  float n = fbm3(vec2(x*2.0, y*3.0-uTime*uSpeed*2.4));
  float a = smoothstep(0.3,0.75,n)*smoothstep(0.2+0.6*y,0.0,abs(x)-0.05)*smoothstep(0.0,0.12,y)*pow(1.0-y,1.3)*uAlpha;
  frag = vec4(uColor*a, a*0.5);
}`;
