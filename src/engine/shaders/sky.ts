/** Gradient sky with sun or moon, halo and twinkling stars. */
export const SKY = /* glsl */ `
uniform vec3 uTop, uMid, uLow, uSunColor, uHaze;
uniform vec2 uSunPos;
uniform float uStars, uMoon, uSunSize, uHorizon, uFlash, uDisc;
void main(){
  float y = clamp((vPos.y+50.0)/(uHorizon+50.0), 0.0, 1.0);
  vec3 c = mix(uTop, uMid, smoothstep(0.0, 0.66, y));
  c = mix(c, uLow, smoothstep(0.48, 1.0, y));
  float d = distance(vPos, uSunPos);
  c += uSunColor*(0.24*exp(-d/(uSunSize*5.5)) + 0.34*exp(-d/(uSunSize*1.7)))*uDisc;
  if(uStars > 0.01){
    vec3 s = vec3(0.0);
    for(int k=0;k<2;k++){
      float cell = k==0 ? 34.0 : 15.0;
      vec2 g = vPos/cell, id = floor(g);
      vec4 h = textureLod(uNoise, (id+0.5+float(k)*61.0)/256.0, 0.0);
      vec2 o = (g-id-0.2-0.6*h.xy)*cell;
      float b = pow(h.z, k==0 ? 9.0 : 14.0);
      float tw = 0.72+0.28*sin(uTime*(0.5+h.w*2.0)+h.x*40.0);
      s += b*tw*exp(-dot(o,o)/(k==0 ? 1.5 : 0.7))*mix(vec3(0.72,0.82,1.0), vec3(1.0,0.88,0.72), h.w);
    }
    c += s*uStars*(1.0-smoothstep(0.45, 0.95, y))*smoothstep(0.0, uSunSize*3.0, d);
  }
  float edge = mix(3.0, 1.6, uMoon);
  float disc = smoothstep(uSunSize+edge, uSunSize-edge, d)*uDisc;
  if(disc > 0.0){
    vec2 q = (vPos-uSunPos)/uSunSize;
    float seas = smoothstep(0.46, 0.68, fbm3(q*1.9+7.0));
    float limb = sqrt(max(0.0, 1.0-dot(q,q)));
    vec3 moon = uSunColor*(1.05-0.3*seas)*(0.62+0.42*limb);
    vec3 sun = min(vec3(1.0), uSunColor*1.25+0.12);
    c = mix(c, mix(sun, moon, uMoon), disc);
  }
  c += uFlash*vec3(0.42,0.46,0.62)*(0.4+0.6*(1.0-y));
  frag = vec4(c + dither(gl_FragCoord.xy)*2.0, 1.0);
}`;

/** One cloud: noise poured into a flat-bottomed mound and lit from a side. */
export const CLOUD = /* glsl */ `
uniform vec3 uLight, uShade;
uniform vec2 uDir;      // towards the light, stage space
uniform float uSeed, uHeavy, uFlash, uScale, uSoft;
float shape(vec2 q){
  vec2 p = (q-uRect.xy)/uRect.zw*2.0-1.0;
  float below = p.y > 0.18 ? 2.3 : 1.0;
  float m = 1.0 - length(vec2(p.x*(1.05+0.15*sin(uSeed)), (p.y-0.18)*below*0.92));
  // Lobes along the top make it billow instead of blur.
  m += 0.2*sin(p.x*5.0+uSeed*3.0)*(0.6-abs(p.x))*step(p.y,0.3);
  vec2 n = q/uScale + uSeed*7.31 + vec2(uTime*0.012, 0.0);
  vec2 warp = vec2(noise(n*1.4+uTime*0.02), noise(n*1.4+9.0)) - 0.5;
  float puff = textureLod(uPuff, n*0.17 + warp*0.05, 0.0).r;
  return m*1.3 + (puff-0.6)*1.5 + (fbm3(n*2.6)-0.5)*0.42 - 0.12
    - 2.2*pow(max(abs(p.x), abs(p.y)), 7.0);   // always gone before the edge of its canvas
}
void main(){
  float s = shape(vPos);
  float a = smoothstep(0.0, uSoft, s);
  if(a <= 0.004) discard;
  float toLight = shape(vPos + uDir*30.0);
  float lit = clamp(0.56 + (s-toLight)*0.68, 0.0, 1.0);
  float low = smoothstep(-0.25, 0.75, (vPos.y-uRect.y)/uRect.w*2.0-1.0);
  lit *= 1.0-0.55*low;
  lit *= 1.0-0.5*uHeavy;
  vec3 c = mix(uShade, uLight, lit*lit*(3.0-2.0*lit));
  c *= 1.0-0.26*uHeavy;
  c += (1.0-a)*uLight*0.18;                         // light bleeding through thin edges
  float core = noise(vPos/90.0 + floor(uTime*3.0));
  c += uFlash*vec3(0.75,0.78,1.0)*(0.35+1.1*smoothstep(0.35,0.8,core)*s);
  c += uHover*(0.06+0.14*a*(1.0-a)*4.0)*vec3(1.0,0.95,0.86);
  a *= uAlpha;
  frag = vec4(c*a, a);
}`;

/** Slow banks of mist lying across the land. */
export const MIST = /* glsl */ `
uniform vec3 uColor; uniform float uDensity, uSpeed, uSeed;
void main(){
  vec2 q = vec2(vPos.x/360.0 + uTime*uSpeed + uSeed, vPos.y/105.0 + uSeed);
  float n = fbm3(q + 0.5*fbm3(q*0.7 - uTime*uSpeed*0.6));
  float band = sin(3.14159*clamp(vUv.y,0.0,1.0));
  float a = smoothstep(0.3, 0.85, n)*band*band*uDensity*uAlpha;
  frag = vec4(uColor*a, a);
}`;

/** Light falling through a canopy. */
export const SHAFTS = /* glsl */ `
uniform vec3 uColor; uniform vec2 uFrom; uniform float uPower;
void main(){
  vec2 d = vPos-uFrom;
  float ang = atan(d.x, d.y);
  float r = length(d);
  float n = noise(vec2(ang*15.0, uTime*0.05)) * 0.65 + noise(vec2(ang*37.0+5.0, uTime*0.085))*0.35;
  float beams = smoothstep(0.42, 0.82, n);
  float fadeR = smoothstep(60.0, 260.0, r)*(1.0-smoothstep(420.0, 1050.0, r));
  float side = 1.0-smoothstep(0.55, 1.15, abs(ang+0.1));
  float a = beams*fadeR*side*uPower*uAlpha;
  a *= 0.75+0.5*noise(vPos/70.0+uTime*0.06);
  frag = vec4(uColor*a, 0.0);
}`;
