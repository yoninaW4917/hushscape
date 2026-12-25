export const SEA_HORIZON = 452;

/**
 * The sea, from the horizon to the last lick of foam on the sand.
 * uWave0/1: progress 0..1 from far swell to breaking, strength, seed.
 * uRun: how far up the beach the water is now, how far it has recently been,
 * and how old the foam is.
 */
export const SEA = /* glsl */ `
uniform vec3 uSkyLow, uShallow, uDeep, uGlint, uFoam, uSand;
uniform vec2 uSunPos; uniform vec3 uWave0, uWave1, uRun;
uniform float uSwell, uPath, uShoreHover, uFlash;
const float H = ${SEA_HORIZON}.0;
float shore(float x, float run){
  float lobes = noise(vec2(x/190.0, uRun.z*0.13+2.0))*0.75 + 0.25*noise(vec2(x/57.0, 8.0));
  return 768.0 + (x-800.0)*0.03 + 26.0*(noise(vec2(x/260.0,3.0))-0.5) + run*(34.0+92.0*lobes);
}
// Returns foam, and lights or darkens c for one rolling wave.
float roller(inout vec3 c, vec3 w, vec2 p){
  if(w.x <= 0.0 || w.x >= 1.0) return 0.0;
  float g = pow(w.x, 1.35);
  float along = noise(vec2(p.x/240.0+w.z, w.z))-0.5;
  float line = mix(520.0, 770.0, g) + along*(18.0+46.0*g) + (p.x-800.0)*0.03*g;
  float h = (4.0+40.0*g)*w.y*uSwell*smoothstep(0.0,0.3,w.x)*(1.0-smoothstep(0.86,1.0,w.x));
  h *= 0.6+0.8*noise(vec2(p.x/170.0+w.z*3.0, 5.0));
  float d = line-p.y, u = d/max(h,0.5);
  float foam = 0.0;
  // A swell gathers in separate rises, and only joins into one wave near shore.
  float rises = smoothstep(0.38, 0.72, noise(vec2(p.x/210.0+w.z*1.7, 9.0)));
  float joined = smoothstep(0.5, 0.85, w.x);
  float body = smoothstep(0.12, 0.6, w.x)*mix(rises, 1.0, joined);
  float brk = smoothstep(0.5, 0.88, w.x+0.34*(noise(vec2(p.x/120.0+w.z*2.0, 1.0))-0.5));
  if(u > 0.0 && u < 1.0){
    // Light shines through the thin top of the wave before it falls.
    vec3 face = mix(mix(uDeep*0.8, uShallow*0.86, brk), uShallow*1.12, pow(u,1.5));
    float streak = noise(vec2(p.x/13.0, u*2.2-uTime*1.4+w.z));
    face *= 0.86+0.28*streak;
    c = mix(c, face, smoothstep(0.0,mix(0.7,0.2,joined),u)*(1.0-(1.0-joined)*smoothstep(0.55,1.0,u))*body);
    foam = smoothstep(1.0-0.75*brk, 1.06-0.55*brk, u+0.3*(streak-0.5))*step(0.02,brk);
    foam = max(foam, 0.5*smoothstep(0.8,1.0,u)*smoothstep(0.45,0.75,w.x)*body);
  } else if(u <= 0.0 && d > -70.0*g){
    float spill = smoothstep(-70.0*g, 0.0, d)*brk;
    float churn = fbm3(vec2(p.x/34.0, p.y/11.0-uTime*0.9)+w.z);
    foam = smoothstep(0.62-0.34*spill, 0.86-0.3*spill, churn)*spill;
  } else if(u >= 1.0) c *= 1.0-0.16*exp(-(u-1.0)*2.0)*joined*body;
  return foam;
}
void main(){
  float x = vPos.x, y = vPos.y;
  if(y < H) discard;
  float edge = shore(x, uRun.x);
  float reach = shore(x, uRun.y);
  float t = clamp((y-H)/320.0, 0.0, 1.3);
  float z = 1.0/(t+0.03);
  vec2 q = vec2((x-800.0)*z*0.0052, z*1.35);
  float n1 = noise(vec2(q.x*2.0, q.y*3.0+uTime*0.34));
  float n2 = noise(vec2(q.x*5.0-uTime*0.12, q.y*8.0+uTime*0.62));
  float n3 = noise(vec2(q.x*15.0+uTime*0.2, q.y*21.0+uTime*1.05));
  float near = noise(vec2(x/23.0+2.0*n2, y/7.0-uTime*0.8));      // keeps the shallows fine-grained
  n3 = mix(n3, near, smoothstep(0.35,0.9,t));
  float chop = n1*0.45+n2*0.3+n3*0.25;
  // Far water mirrors the sky, near water shows its own colour.
  vec3 c = mix(uSkyLow, uDeep, smoothstep(0.0,0.36,t+0.18*(chop-0.5)));
  c = mix(c, uShallow, smoothstep(0.5,1.0,t+0.24*(chop-0.5))*0.85);
  c *= 0.8+0.42*chop;
  // The road of light under the sun or moon.
  float width = 26.0+190.0*t;
  float road = exp(-pow((x-uSunPos.x)/width,2.0));
  float spark = smoothstep(0.55-0.12*(1.0-t),0.78,n2*0.5+n3*0.55);
  c += uGlint*road*uPath*(0.22*(1.0-t*0.6)+1.05*spark*(1.0-0.62*smoothstep(0.2,0.95,t)));
  c += uGlint*0.1*smoothstep(0.72,0.9,n3)*uPath;

  float foam = roller(c, uWave0, vPos.xy);
  foam = max(foam, roller(c, uWave1, vPos.xy));

  float in_ = edge-y;
  float sheet = smoothstep(92.0, 0.0, in_);          // thin water over sand
  float lace = fbm3(vec2(x/21.0+6.0*noise(vec2(x/90.0,y/40.0)), y/9.0+uRun.z*0.5));
  c = mix(c, mix(uShallow, uSand*0.8, 0.5)*(0.92+0.25*n2), sheet*0.72);
  foam = max(foam, smoothstep(0.66,0.8,lace)*sheet*(0.95-0.1*uRun.z));
  foam = max(foam, smoothstep(9.0,1.0,abs(in_-4.0)+7.0*(lace-0.4)));
  c = mix(c, uFoam, clamp(foam,0.0,1.0)*0.9);
  c += uShoreHover*0.08*sheet + uHover*0.035*(1.0-sheet);
  c += uFlash*0.12;
  c = mix(uSkyLow, c, smoothstep(0.0,0.035,t));      // haze where sea meets sky
  float a = smoothstep(-1.5,1.5,in_);

  // Sand the last wave left dark and shining.
  float wet = smoothstep(-16.0,4.0,reach-y)*(1.0-a);
  float shine = smoothstep(0.4,0.0,abs(x-uSunPos.x)/520.0);
  vec3 damp = mix(uSand*0.42, uSkyLow*0.62+uGlint*0.16*shine*uPath, 0.42);
  float stranded = smoothstep(0.7,0.8,lace)*wet*max(0.0,0.75-0.16*uRun.z);
  damp = mix(damp, uFoam, stranded) + uShoreHover*0.06;
  float wa = wet*0.74;
  frag = vec4(c*a + damp*wa, a+wa);
}`;

/** The lighthouse beam, turning in depth: long to the sides, blinding ahead. */
export const BEAM = /* glsl */ `
uniform vec2 uFrom; uniform vec3 uColor; uniform float uAngle;
void main(){
  vec2 d = vPos-uFrom;
  float s = 0.0;
  for(int i=0;i<2;i++){
    float a = uAngle + float(i)*3.14159;
    float c = cos(a), toward = sin(a);
    float along = d.x*sign(c);
    if(along > 0.0){
      float w = 3.0+along*0.075/(0.25+abs(c));
      s += exp(-pow((d.y-along*0.03)/w,2.0))*exp(-along/(90.0+620.0*abs(c)))*(0.35+0.4*abs(c))*smoothstep(0.0,14.0,along);
    }
    float f = pow(max(0.0,toward),10.0);
    float r = length(d);
    s += f*(0.9*exp(-r/22.0)+0.28*exp(-r/130.0)) + f*0.3*exp(-abs(d.y)/2.0)*exp(-abs(d.x)/170.0);
  }
  s += 0.5*exp(-length(d)/11.0);
  frag = vec4(uColor*s*uAlpha, 0.0);
}`;
