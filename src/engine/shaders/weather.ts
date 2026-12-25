/** Falling rain. `uBox` is the volume it fills, in stage units. */
export const RAIN = /* glsl */ `
uniform vec4 uBox; uniform vec3 uColor; uniform float uSlant, uLength, uSpeed, uWidth;
void main(){
  float id = float(gl_InstanceID);
  float z = hash(id*1.7+3.0);
  float t = uTime*uSpeed*(0.75+0.5*z)/uBox.w + hash(id+1.0);
  float cyc = mod(floor(t), 97.0);
  float len = uLength*(0.45+0.85*z);
  float y = uBox.y + fract(t)*(uBox.w+len) - len;
  float x = uBox.x + (hash(id*3.1+cyc*0.37)*1.4-0.2)*uBox.z + uSlant*(y-uBox.y-uBox.w*0.5);
  vec2 dir = normalize(vec2(uSlant, 1.0));
  vec2 p = vec2(x,y) + dir*len*aCorner.y + vec2(dir.y,-dir.x)*(aCorner.x-0.5)*uWidth*(0.6+0.8*z);
  vUv = aCorner;
  vColor = vec4(uColor, (0.16+0.5*z*z)*present(id)*uAlpha);
  gl_Position = place(p);
}
//---
void main(){
  float a = vColor.a*(1.0-abs(vUv.x-0.5)*2.0)*smoothstep(0.0,0.85,vUv.y)*smoothstep(1.0,0.96,vUv.y);
  frag = vec4(vColor.rgb*a, a*0.6);
}`;

/** Rings where drops meet water, flattened by perspective. */
export const RIPPLES = /* glsl */ `
uniform vec4 uBox; uniform vec3 uColor; uniform float uFlat;
void main(){
  float id = float(gl_InstanceID);
  float t = uTime*(0.9+0.7*hash(id*2.3)) + hash(id)*9.0;
  float cyc = mod(floor(t), 89.0), p = fract(t);
  vec2 h = hash2(id*1.37 + cyc*0.61);
  float near = h.y*h.y;
  vec2 c = uBox.xy + vec2(h.x, near)*uBox.zw;
  float r = (3.0+13.0*near)*(0.25+p);
  vUv = aCorner*2.0-1.0;
  vColor = vec4(uColor, (1.0-p)*(1.0-p)*0.6*present(id)*uAlpha);
  gl_Position = place(c + vUv*vec2(r, r*uFlat));
}
//---
void main(){
  float d = length(vUv);
  float a = smoothstep(0.55,0.8,d)*smoothstep(1.0,0.84,d)*vColor.a;
  frag = vec4(vColor.rgb*a, a);
}`;

/** Snow. Drift is fixed per layer; gusts lean it without breaking the path. */
export const SNOW = /* glsl */ `
uniform vec4 uBox; uniform vec3 uColor; uniform float uFall, uDrift, uSize;
void main(){
  float id = float(gl_InstanceID);
  float z = hash(id*1.31+7.0);
  float near = z*z*z;
  float t = uTime*uFall*(0.35+0.9*z)/uBox.w + hash(id+0.5);
  float y = fract(t);
  float x = fract(hash(id*2.17+mod(floor(t),71.0)*0.43) + y*uDrift*(0.6+0.7*z)*uBox.w/uBox.z);
  vec2 p = uBox.xy + vec2(x*1.16-0.08, y*1.06-0.03)*uBox.zw;
  p.x += sin(uTime*(0.5+z)+id)*(5.0+14.0*z) + uGust*34.0*z;
  float r = uSize*(0.55+2.3*near);
  vUv = aCorner*2.0-1.0;
  vColor = vec4(uColor, mix(0.85, 0.4, near)*(0.4+0.6*z)*present(id)*uAlpha);
  // Fast flakes smear along their path.
  vec2 dir = normalize(vec2(uDrift, 1.0));
  float smear = 1.0+uDrift*0.9;
  gl_Position = place(p + (dir*vUv.y*smear + vec2(dir.y,-dir.x)*vUv.x)*r);
}
//---
void main(){
  float a = smoothstep(1.0, 0.15, length(vUv))*vColor.a;
  frag = vec4(vColor.rgb*a, a);
}`;

/**
 * A window with weather on it. Samples the outside view through a bent
 * surface: resting beads, runners that stick and slip down the pane leaving
 * clean trails, and mist everywhere they have not been.
 */
export const GLASS = /* glsl */ `
uniform float uWet, uFlash; uniform vec3 uSheen;
vec4 rnd(vec2 id){ return textureLod(uNoise, (id+0.5)/256.0, 0.0); }

// xy: surface slope, z: coverage
vec3 beads(vec2 p, float cell, float salt, float amount){
  vec2 id = floor(p/cell);
  vec4 h = rnd(id+salt);
  if(h.w > amount) return vec3(0.0);
  float life = fract(h.z*7.0 + uTime*(0.02+0.05*h.x));
  float r = cell*(0.1+0.25*h.z)*smoothstep(0.0,0.08,life)*smoothstep(1.0,0.8,life);
  vec2 d = p - (id+0.3+0.4*h.xy)*cell;
  d.y *= 0.86; d.x += d.y*(h.x-0.5)*0.4;
  float l = length(d)/max(r,0.01);
  return vec3(d/max(r,0.01), 1.0)*smoothstep(1.0,0.82,l);
}
vec4 runners(vec2 p, float width, float salt, float amount){
  float col = floor(p.x/width);
  vec4 h = rnd(vec2(col, salt));
  float period = 900.0+500.0*h.y;
  float t = uTime*(26.0+46.0*h.z) + h.x*4000.0;
  t += 46.0*sin(t*0.021+h.y*9.0) + 15.0*sin(t*0.057);     // stick, then slip
  float row = floor((p.y - t)/period);
  vec4 g = rnd(vec2(col*3.0+row, salt+19.0));
  if(g.x > amount) return vec4(0.0);
  float headY = t + (row+0.75)*period;
  float cx = (col+0.5+0.3*(g.y-0.5))*width + sin(p.y*0.035+g.z*20.0)*4.5 + sin(p.y*0.011+g.w*9.0)*5.0;
  float r = 5.5+4.5*g.w;
  vec2 d = vec2(p.x-cx, p.y-headY);
  d.y *= d.y < 0.0 ? 0.5 : 0.95;
  float head = smoothstep(1.0,0.8,length(d)/r);
  float up = headY-p.y;
  float trail = step(0.0,up)*smoothstep(330.0,0.0,up)*smoothstep(r*0.8, r*0.35, abs(p.x-cx));
  // Water left behind gathers into small beads.
  float bead = 0.0; vec2 bd = vec2(0.0);
  if(up > 8.0 && up < 420.0){
    float k = floor(p.y/15.0);
    float br = (1.3+2.4*rnd(vec2(k,col+salt)).x)*smoothstep(420.0,60.0,up);
    bd = vec2(p.x-cx-(rnd(vec2(k,col)).y-0.5)*3.0, p.y-(k+0.5)*15.0);
    bead = smoothstep(1.0,0.7,length(bd)/br); bd /= br;
  }
  return vec4(d/r*head + bd*bead*0.7, max(head,bead), trail);
}
vec3 view(vec2 uv){ return texture(uBack, uv).rgb; }
void main(){
  vec2 uv = gl_FragCoord.xy/uResolution;
  vec3 clear = view(uv);
  vec3 c = clear;
  if(uWet > 0.004){
    vec3 a = beads(vPos, 13.0, 3.0, uWet*0.8);
    vec3 b = beads(vPos+7.0, 27.0, 41.0, uWet*0.6);
    vec4 r = runners(vPos, 62.0, 5.0, uWet*0.95);
    vec4 q = runners(vPos+vec2(31.0,300.0), 97.0, 71.0, uWet*0.7);
    vec2 slope = a.xy*0.6; float cover = a.z*0.8;
    slope = mix(slope, b.xy, b.z); cover = max(cover, b.z);
    slope = mix(slope, r.xy, r.z); cover = max(cover, r.z);
    slope = mix(slope, q.xy, q.z); cover = max(cover, q.z);
    float wiped = max(max(r.w, q.w), cover);
    // Mist: the view softened and lifted.
    vec2 e = vec2(9.0,0.0)/uResolution;
    vec3 soft = (view(uv+e.xy)+view(uv-e.xy)+view(uv+e.yx*1.6)+view(uv-e.yx*1.6)+view(uv+e.xx*0.7)+view(uv-e.xx*0.7))/6.0;
    float mist = uWet*0.75*(0.55+0.45*noise(vPos/120.0))*(1.0-0.85*wiped);
    c = mix(clear, soft*0.92+uSheen*0.10, mist);
    // Each drop is a lens holding the world upside down.
    vec3 lens = view(uv + vec2(-slope.x, slope.y)*vec2(0.045,0.07));
    float shine = smoothstep(0.55,0.0,length(slope-vec2(-0.38,-0.45)));
    float rim = smoothstep(0.45,1.0,length(slope));
    lens = lens*(1.12-0.5*rim) + uSheen*(shine*0.75+0.05);
    c = mix(c, lens, cover*smoothstep(0.0,0.1,uWet));
  }
  // Two faint reflections so the pane exists even when it is dry.
  float band = smoothstep(0.03,0.0,abs(fract((vPos.x+vPos.y*0.62)/760.0)-0.42)-0.05);
  c += uSheen*(0.022+0.06*uHover)*band*(1.0-vUv.y*0.6);
  c += uHover*0.022*uSheen;
  frag = vec4(c, 1.0);
}`;
