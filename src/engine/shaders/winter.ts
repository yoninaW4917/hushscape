/** The gable window: apex and feet of the glass, in stage units. */
export const GABLE = { apex: [800, -70], left: [214, 704], right: [1386, 704] } as const;

/** The storm outside, with frost creeping in from the edges of the panes. */
export const FROST = /* glsl */ `
uniform float uFrost; uniform vec3 uIce;
float side(vec2 p, vec2 a, vec2 b){ vec2 d = normalize(b-a); return dot(p-a, vec2(-d.y, d.x)); }
void main(){
  vec2 uv = gl_FragCoord.xy/uResolution;
  vec3 c = texture(uBack, uv).rgb;
  float d = min(side(vPos, vec2(800.0,-70.0), vec2(214.0,704.0))*-1.0, side(vPos, vec2(800.0,-70.0), vec2(1386.0,704.0)));
  d = min(d, 700.0-vPos.y);
  d = min(d, abs(vPos.y-286.0)+6.0);
  d = min(d, abs(abs(vPos.x-800.0)-186.0)+4.0+step(vPos.y,286.0)*900.0);
  // Feathered crystals: ridges of noise, finer toward the rim.
  float r1 = 1.0-abs(2.0*noise(vPos/17.0+4.0)-1.0);
  float r2 = 1.0-abs(2.0*noise(vPos.yx/7.0+vPos/31.0)-1.0);
  float reach = 12.0+50.0*uFrost;
  float f = smoothstep(reach, 0.0, d+46.0*(noise(vPos/42.0)-0.5));
  float ice = f*(0.42+0.6*r1*r2);
  vec2 e = vec2(6.0)/uResolution;
  vec3 soft = 0.25*(texture(uBack,uv+e).rgb+texture(uBack,uv-e).rgb+texture(uBack,uv+vec2(e.x,-e.y)).rgb+texture(uBack,uv+vec2(-e.x,e.y)).rgb);
  c = mix(c, soft, f);
  c = mix(c, uIce, clamp(ice,0.0,1.0)*0.62);
  float band = smoothstep(0.03,0.0,abs(fract((vPos.x+vPos.y*0.7)/690.0)-0.3)-0.045);
  c += uIce*(0.02+0.05*uHover)*band + uHover*0.02;
  frag = vec4(c,1.0);
}`;

/** Northern lights: curtains of colour folding over the mountains. */
export const AURORA = /* glsl */ `
uniform vec3 uColorA, uColorB;
void main(){
  float x = vPos.x/420.0, s = 0.0; vec3 c = vec3(0.0);
  for(int i=0;i<3;i++){
    float k = float(i);
    float fold = 0.22*sin(x*2.1+k*2.0+uTime*0.05)+0.3*(noise(vec2(x*1.3+k*5.0-uTime*0.03, k+uTime*0.02))-0.5);
    float base = 0.62-0.13*k+fold;
    float y = base-vUv.y;
    float rays = 0.45+0.55*noise(vec2(x*26.0+k*9.0+fold*12.0, uTime*0.16));
    float a = smoothstep(-0.03,0.02,y)*exp(-max(y,0.0)*4.4)*rays;
    c += mix(uColorA,uColorB,clamp(y*2.6,0.0,1.0))*a*(0.8-0.18*k);
  }
  frag = vec4(c*uAlpha*smoothstep(0.0,0.15,vUv.y), 0.0);
}`;
