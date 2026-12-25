/** Shared by every shader: precision, noise, and the frame-wide uniforms. */
export const HEADER = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D uNoise;
uniform sampler2D uPuff;
uniform float uTime;
uniform float uGust;

float hash(float n){ return fract(sin(n*127.1)*43758.5453); }
vec2 hash2(float n){ return fract(sin(vec2(n*127.1, n*311.7))*43758.5453); }

// Smooth value noise. One texture fetch, so octaves are cheap.
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.0-2.0*f);
  return textureLod(uNoise, (i+f+0.5)/256.0, 0.0).r;
}
float fbm(vec2 p){
  float s = 0.0, a = 0.5;
  for(int i=0;i<5;i++){ s += a*noise(p); p = p*2.03+vec2(17.3,9.1); a *= 0.5; }
  return s;
}
float fbm3(vec2 p){
  return 0.55*noise(p) + 0.29*noise(p*2.03+17.3) + 0.16*noise(p*4.1+31.7);
}
// Breaks up banding in dark gradients.
float dither(vec2 frag){ return (fract(52.9829189*fract(dot(frag, vec2(0.06711056,0.00583715))))-0.5)/255.0; }
`;

/** Places a unit quad on the stage: rect, then parallax, then view. */
export const QUAD_VS = /* glsl */ `
in vec2 aCorner;
uniform vec4 uRect;
uniform vec2 uCam;
uniform float uDepth;
uniform vec4 uView;   // scale.xy, offset.xy : stage -> clip
uniform vec4 uMove;   // x, y, scale, stretch
uniform float uTurn;
out vec2 vUv;
out vec2 vPos;
void main(){
  vUv = aCorner;
  vec2 c = uRect.xy + uRect.zw*vec2(0.5,1.0);
  vec2 p = uRect.xy + uRect.zw*aCorner;
  vPos = p;
  vec2 q = (p-c)*vec2(uMove.z, uMove.z*uMove.w);
  float s = sin(uTurn), k = cos(uTurn);
  p = c + mat2(k,s,-s,k)*q + uMove.xy + uCam*uDepth;
  gl_Position = vec4(p*uView.xy+uView.zw, 0.0, 1.0);
}`;

export const SPRITE_FS = /* glsl */ `
in vec2 vUv;
in vec2 vPos;
out vec4 frag;
uniform sampler2D uTex;
uniform vec4 uRect;
uniform vec3 uAmbient;
uniform vec4 uFog;
uniform vec4 uSway;     // amount, grip, speed, flutter (stage units)
uniform float uHang;    // 1 when fixed at the top
uniform float uHover;
uniform float uAlpha;
uniform float uBlur;
uniform float uEmissive;
uniform float uAdditive;
uniform vec3 uTint;
uniform vec4 uRim;      // colour, strength
uniform vec2 uSun;
uniform float uLit;
uniform vec4 uLights[6];
uniform vec3 uLightColors[6];
uniform int uLightCount;

vec4 tex(vec2 uv){
  if(uv.x<0.0||uv.x>1.0||uv.y<0.0||uv.y>1.0) return vec4(0.0);
  return uBlur>0.0 ? textureLod(uTex, uv, uBlur) : texture(uTex, uv);
}

void main(){
  vec2 uv = vUv;
  if(uSway.x > 0.0){
    float h = pow(max(uHang>0.5 ? uv.y : 1.0-uv.y, 0.0), uSway.y);
    float ph = vPos.x*0.0045;
    float w = 0.62*sin(uTime*uSway.z + ph) + 0.38*sin(uTime*uSway.z*1.73 + ph*2.7 + 1.3);
    uv.x -= uSway.x*h*(w*(0.3+0.8*uGust) + uGust*0.75)/uRect.z;
    if(uSway.w > 0.0){
      vec2 n = vec2(noise(vPos*0.021 + uTime*vec2(1.1,0.35)), noise(vPos*0.021 + 40.0 + uTime*vec2(-0.5,0.9))) - 0.5;
      uv += n*uSway.w*(0.35+1.3*uGust)*min(1.0,h*3.0)/uRect.zw;
    }
  }
  vec4 c = tex(uv);
  vec3 light = vec3(1.0);
  if(uEmissive < 0.5){
    light = uAmbient;
    for(int i=0;i<uLightCount;i++){
      float d = distance(vPos, uLights[i].xy)/uLights[i].z;
      float a = max(0.0, 1.0-d);
      light += uLightColors[i]*(uLights[i].w*uLit*a*a);
    }
    // Lamps saturate the way an eye does instead of clipping to white.
    light = 1.22*(1.0-exp(-light/1.05));
  }
  vec3 col = c.rgb*uTint*light;
  if(uRim.a > 0.0 && c.a > 0.02){
    vec2 dir = normalize(uSun - vPos);
    float open = 1.0 - tex(uv + dir*5.0/uRect.zw).a;
    open += 0.5*(1.0 - tex(uv + dir*11.0/uRect.zw).a);
    float near = 0.35 + 0.65*smoothstep(1100.0, 80.0, distance(uSun, vPos));
    col += uRim.rgb*(uRim.a*open*c.a*near);
  }
  col = mix(col, uFog.rgb*c.a, uFog.a);
  if(uHover > 0.003){
    // The object warms from within, and a soft breath of light escapes it.
    col += c.a*uHover*(0.05 + 0.16*col/max(c.a,0.001));
    float halo = 0.0;
    for(int i=0;i<8;i++){
      float an = float(i)*0.7854;
      vec2 o = vec2(cos(an), sin(an));
      halo += tex(uv + o*7.0/uRect.zw).a + tex(uv + o*15.0/uRect.zw).a*0.6;
    }
    halo = halo/12.8*(1.0-c.a);
    vec3 glow = vec3(1.0,0.93,0.8)*halo*uHover*0.42;
    frag = vec4(col*uAlpha + glow*uAlpha, (c.a + halo*uHover*0.12)*uAlpha);
  } else {
    frag = vec4(col*uAlpha, c.a*uAlpha);
  }
  if(uAdditive > 0.5) frag.a = 0.0;
}`;

/** Bright-pass, blur and final grade. */
export const SCREEN_VS = /* glsl */ `
in vec2 aCorner;
out vec2 vUv;
void main(){ vUv = aCorner; gl_Position = vec4(aCorner*2.0-1.0, 0.0, 1.0); }`;

export const BRIGHT_FS = /* glsl */ `
in vec2 vUv; out vec4 frag;
uniform sampler2D uTex; uniform vec2 uPx;
void main(){
  vec3 c = vec3(0.0);
  for(int i=0;i<4;i++){
    vec2 o = vec2(i&1, i>>1)*2.0-1.0;
    c += texture(uTex, vUv+o*uPx).rgb;
  }
  c *= 0.25;
  float l = max(c.r, max(c.g, c.b));
  frag = vec4(c*smoothstep(0.5, 1.05, l), 1.0);
}`;

export const BLUR_FS = /* glsl */ `
in vec2 vUv; out vec4 frag;
uniform sampler2D uTex; uniform vec2 uPx;
void main(){
  vec3 c = texture(uTex, vUv).rgb*0.227;
  c += (texture(uTex, vUv+uPx*1.385).rgb + texture(uTex, vUv-uPx*1.385).rgb)*0.316;
  c += (texture(uTex, vUv+uPx*3.231).rgb + texture(uTex, vUv-uPx*3.231).rgb)*0.0703;
  frag = vec4(c, 1.0);
}`;

export const FINAL_FS = /* glsl */ `
in vec2 vUv; out vec4 frag;
uniform sampler2D uTex; uniform sampler2D uBloom;
uniform float uVeil; uniform float uSeed; uniform float uAspect;
void main(){
  vec3 c = texture(uTex, vUv).rgb;
  c += texture(uBloom, vUv).rgb*0.5;
  vec2 q = (vUv-0.5)*vec2(min(1.25,uAspect/1.45),1.0);
  float v = 1.0 - smoothstep(0.32, 0.98, length(q))*0.5;
  c *= v;
  // Film-like shoulder: keeps lamps and suns from clipping flat.
  c = c*(1.0+c*0.12)/(1.0+c*0.24);
  float g = textureLod(uNoise, gl_FragCoord.xy/256.0 + uSeed, 0.0).g - 0.5;
  c += g*0.022*(0.35+c);
  frag = vec4(c*uVeil + dither(gl_FragCoord.xy), 1.0);
}`;
