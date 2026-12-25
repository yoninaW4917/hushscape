/** Deep sky: folded nebula, three depths of stars, and now and then a streak. */
export const NEBULA = /* glsl */ `
uniform vec3 uTop, uMid, uLow, uGasA, uGasB; uniform float uStars, uTwinkle, uGas; uniform vec2 uMoonPos;
float stars(vec2 p, float cell, float pw, float size){
  vec2 g = p/cell, id = floor(g);
  vec4 h = textureLod(uNoise, (id+0.5)/256.0, 0.0);
  vec2 o = (g-id-0.15-0.7*h.xy)*cell;
  float tw = 0.65+0.35*sin(uTime*(0.4+h.w*2.2)+h.x*50.0);
  return pow(h.z,pw)*tw*exp(-dot(o,o)/size);
}
void main(){
  float y = clamp((vPos.y+50.0)/780.0,0.0,1.0);
  vec3 c = mix(uTop,uMid,smoothstep(0.0,0.6,y));
  c = mix(c,uLow,smoothstep(0.45,1.0,y));
  vec2 q = vPos/330.0;
  q += 0.45*vec2(noise(q*1.1+uTime*0.012), noise(q*1.1+7.0-uTime*0.01));
  float a = fbm(q*1.15+vec2(uTime*0.004,0.0));
  float b = fbm(q*1.7+11.0-vec2(0.0,uTime*0.005));
  // A river of gas from corner to corner.
  float river = exp(-pow((vPos.y-360.0+(vPos.x-800.0)*0.34)/250.0,2.0));
  // Screened rather than added, so pale skies never burn out.
  vec3 gas = uGasA*smoothstep(0.42,0.85,a)*river*0.95 + uGasB*smoothstep(0.48,0.86,b)*(0.25+0.75*river)*0.7;
  c = 1.0-(1.0-c)*(1.0-min(gas*uGas,0.9));
  c *= 1.0-0.32*uGas*uGas*smoothstep(0.5,0.75,fbm3(q*2.4+31.0))*river;
  float s = stars(vPos,46.0,7.0,2.2)*1.2 + stars(vPos+13.0,21.0,9.0,1.0) + stars(vPos+5.0,10.0,16.0+6.0*(1.0-river),0.5)*0.9;
  c += s*uStars*(1.0+0.6*uTwinkle)*vec3(0.94,0.95,1.0)*(1.0-0.75*smoothstep(0.55,1.0,y));
  float n = floor(uTime/17.0), ft = fract(uTime/17.0)*17.0;
  if(ft < 1.3){
    vec2 from = vec2(200.0+1100.0*hash(n+3.0), 40.0+200.0*hash(n+8.0));
    vec2 dir = normalize(vec2(hash(n)>0.5?1.0:-1.0, 0.38));
    vec2 d = vPos-(from+dir*ft*460.0);
    float al = dot(d,-dir), ac = dot(d,vec2(-dir.y,dir.x));
    c += step(0.0,al)*exp(-al/85.0)*exp(-ac*ac/1.6)*sin(3.1416*ft/1.3)*uStars;
  }
  c += uHover*0.02;
  frag = vec4(c + dither(gl_FragCoord.xy)*2.0,1.0);
}`;

/** A sea of cloud seen from above, five banks deep, lit by the moon. */
export const CLOUDSEA = /* glsl */ `
uniform vec3 uLight, uShade, uHorizonCol; uniform vec2 uMoonPos; uniform float uFlow, uBank, uBoat;
void main(){
  // uBank 0 far .. 1 near: each pass draws a slab of the sea.
  vec4 sum = vec4(0.0);
  for(int i=0;i<3;i++){
    float k = (uBank*3.0+float(i))/5.0;
    float z = mix(3.3, 1.0, k);
    float line = mix(612.0, 905.0, pow(k,1.25));
    float x = (vPos.x-800.0)*z/560.0 + float(i)*3.7 + uBank*19.0 + uTime*(0.004+0.005*k);
    vec2 q = vec2(x, (vPos.y-line)*z/560.0);
    vec2 w = vec2(noise(q*3.0+uTime*0.016), noise(q*3.0+9.0))-0.5;
    float puff = textureLod(uPuff, q*0.36+w*0.045+k*0.37, 0.0).r;
    float roll = noise(vec2(x*1.25, k*9.0))-0.5;
    float s = (vPos.y-line)/(92.0/z*1.9) + roll*1.5 + (puff-0.55)*2.6 + (fbm3(q*9.0)-0.5)*0.5;
    float a = smoothstep(-0.05,0.65,s);
    // The near clouds part around the boat, or they would drift up and swallow it.
    float hollow = uBank*exp(-pow((vPos.x-uBoat)/165.0,4.0));
    a *= mix(1.0, smoothstep(738.0,790.0,vPos.y+(puff-0.55)*70.0), hollow);
    float up = textureLod(uPuff, q*0.36+w*0.045+k*0.37+normalize(uMoonPos-vPos)*0.014, 0.0).r;
    float lit = clamp(0.5+(puff-up)*3.4+0.55*exp(-max(s,0.0)*0.85)-0.1,0.0,1.0);
    float moonward = exp(-pow((vPos.x-uMoonPos.x)/430.0,2.0));
    vec3 c = mix(uShade,uLight,lit*(0.62+0.5*moonward));
    c = mix(uHorizonCol,c,0.35+0.65*k);
    c += uHover*0.05*exp(-max(s,0.0));
    sum.rgb = mix(sum.rgb,c,a); sum.a = mix(sum.a,1.0,a);
  }
  frag = sum*uAlpha;
}`;

/**
 * The noise worlds. Each planet's surface is literally its noise: white is
 * fine static, pink has every size of cloud, brown is slow and vast.
 */
export const ORB = /* glsl */ `
uniform vec3 uColor, uDark; uniform vec2 uCentre, uMoonPos; uniform float uRadius, uGrain, uOn, uRing;
void main(){
  vec2 p = (vPos-uCentre)/uRadius;
  float r = length(p);
  vec2 dir = normalize(uMoonPos-uCentre);
  vec4 o = vec4(0.0);
  float halo = pow(max(0.0,1.0-(r-1.0)/1.9),3.0)*step(1.0,r);
  float pulse = 0.85+0.15*sin(uTime*0.9+uGrain);
  o.rgb += uColor*halo*(0.07+0.5*uOn*pulse+0.16*uHover);
  // A ripple of rings while it sings.
  float wave = fract(uTime*0.16+uGrain);
  o.rgb += uColor*uOn*0.3*exp(-pow((r-1.05-wave*1.5)*13.0,2.0))*(1.0-wave)*step(1.0,r);
  if(uRing > 0.5){
    vec2 e = vec2(p.x*0.94+p.y*0.34, (p.y*0.94-p.x*0.34)*4.1);
    float q = length(e);
    float ring = smoothstep(1.38,1.44,q)*smoothstep(2.05,1.95,q)*(0.55+0.45*sin(q*46.0));
    float front = step(0.0,e.y);
    ring *= max(front, smoothstep(0.98,1.02,r));
    o = mix(o, vec4(uColor*0.75,1.0), ring*0.55);
    if(front > 0.5 && ring > 0.05){ frag = o*uAlpha; return; }
  }
  float a = smoothstep(1.0+1.2/uRadius,1.0-1.2/uRadius,r);
  if(a > 0.0){
    float h = sqrt(max(0.0,1.0-r*r));
    vec2 s = p/(0.55+0.45*h);
    s.x += uTime*0.02;
    float n;
    if(uGrain < 0.5) n = 0.55*noise(s*24.0+floor(uTime*9.0)*7.7)+0.45*noise(s*7.0);
    else if(uGrain < 1.5) n = fbm(s*3.4+0.6*fbm3(s*2.0+uTime*0.03));
    else n = fbm3(s*1.15+0.9*fbm3(s*0.9+uTime*0.018));
    float light = clamp(dot(vec3(p,h), normalize(vec3(dir,0.55)))*0.85+0.25,0.0,1.0);
    vec3 c = mix(uDark,uColor,smoothstep(0.25,0.75,n));
    c *= light*(0.95+0.2*uOn)+0.12+0.3*uOn;
    c += uColor*pow(1.0-h,2.6)*(0.25+0.6*uOn+0.3*uHover);
    o = mix(o,vec4(c,1.0),a);
  }
  frag = o*uAlpha;
}`;

/** A river of bright dust winding between the boat and the moon. */
export const RIBBON = /* glsl */ `
uniform vec2 uA, uB, uC; uniform vec3 uColorA, uColorB; uniform float uSpread, uOn;
void main(){
  float id = float(gl_InstanceID);
  float z = hash(id*3.1);
  float s = fract(hash(id)+uTime*(0.006+0.008*z));
  vec2 p = mix(mix(uA,uB,s),mix(uB,uC,s),s);
  float an = s*9.0+uTime*0.16+id*2.4;
  vec2 off = vec2(cos(an),sin(an)*0.72)*(uSpread*(0.25+0.95*hash(id*1.7))*(0.5+0.8*sin(3.1416*s)));
  p += off + vec2(sin(uTime*0.3+id),cos(uTime*0.27+id*1.3))*7.0;
  float tw = pow(0.5+0.5*sin(uTime*(0.6+1.3*z)+id*2.0),2.0);
  float r = 2.6+6.4*z*z*z;
  vUv = aCorner*2.0-1.0;
  vColor = vec4(mix(uColorA,uColorB,hash(id*5.1)), (0.2+0.8*tw)*sin(3.1416*s)*(0.8+0.9*uOn)*present(id)*uAlpha);
  gl_Position = place(p+vUv*r);
}
//---
void main(){ float d = length(vUv); float a = (exp(-d*d*9.0)+0.25*pow(max(0.0,1.0-d),2.0))*vColor.a; frag = vec4(vColor.rgb*a,0.0); }`;
