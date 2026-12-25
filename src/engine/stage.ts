import type { Frame, Drawable, Particles, Pass, PointLight, SceneDef, Sprite } from './types';
import { STAGE_H, STAGE_W } from './types';
import { createTarget, deleteTarget, Program, uploadCanvas, type Target } from './gl';
import { BLUR_FS, BRIGHT_FS, FINAL_FS, HEADER, QUAD_VS, SCREEN_VS, SPRITE_FS } from './shaders/common';
import { Rng } from '../core/random';

const PASS_FS_HEAD = /* glsl */ `
in vec2 vUv; in vec2 vPos; out vec4 frag;
uniform vec4 uRect; uniform float uAlpha; uniform float uHover;
uniform sampler2D uBack; uniform vec2 uResolution;
`;

const PARTICLE_VS_HEAD = /* glsl */ `
in vec2 aCorner;
uniform vec2 uCam; uniform float uDepth; uniform vec4 uView; uniform float uAlpha; uniform float uAmount; uniform float uCount;
out vec2 vUv; out vec4 vColor;
// Each particle eases in as the amount reaches it, so none ever pops.
float present(float id){ return smoothstep(0.0, 0.12, uAmount*1.12 - id/uCount); }
vec4 place(vec2 p){ return vec4((p + uCam*uDepth)*uView.xy + uView.zw, 0.0, 1.0); }
`;

export interface Camera {
  /** Parallax offset in stage units for depth 1. */
  x: number;
  y: number;
  zoom: number;
}

interface Resident {
  scene: SceneDef;
  textures: Map<Sprite, WebGLTexture>;
}

/** A tiling field of soft round lumps (inverted cellular noise), bound to unit
 *  3. Clouds are made of these. Far too slow per pixel, trivial to look up. */
function makePuffs(gl: WebGL2RenderingContext): WebGLTexture {
  const size = 256;
  const field = new Float32Array(size * size);
  for (const [cells, weight, seed] of [[5, 0.58, 1], [10, 0.27, 2], [21, 0.15, 3]] as const) {
    const rng = new Rng(seed);
    const pts = Array.from({ length: cells * cells }, () => [rng.next(), rng.next()] as const);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const gx = (x / size) * cells;
        const gy = (y / size) * cells;
        let near = 9;
        for (let j = -1; j <= 1; j++) {
          for (let i = -1; i <= 1; i++) {
            const cx = Math.floor(gx) + i;
            const cy = Math.floor(gy) + j;
            const p = pts[((cy + cells) % cells) * cells + ((cx + cells) % cells)]!;
            near = Math.min(near, (cx + p[0] - gx) ** 2 + (cy + p[1] - gy) ** 2);
          }
        }
        field[y * size + x]! += weight * Math.max(0, 1 - near * 1.15);
      }
    }
  }
  const tex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, size, size, 0, gl.RED, gl.UNSIGNED_BYTE, Uint8Array.from(field, (v) => v * 255));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  return tex;
}

/**
 * Draws one scene. Paintings are rasterised once with Canvas 2D, uploaded,
 * and from then on the GPU does all the moving: a frame is a few dozen
 * quads, and the CPU has almost nothing to do.
 */
export class Stage {
  readonly gl: WebGL2RenderingContext;
  private quad!: WebGLVertexArrayObject;
  private noise!: WebGLTexture;
  private puff!: WebGLTexture;
  private programs = new Map<string, Program>();
  private bound?: Program;
  private main?: Target;
  private back?: Target;
  private bloom: Target[] = [];
  private resident?: Resident;
  private view: [number, number, number, number] = [1, 1, 0, 0];
  private lightData = new Float32Array(24);
  private lightColors = new Float32Array(18);
  private lightCount = 0;

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' });
    if (!gl) throw new Error('WebGL2 is not available');
    this.gl = gl;
    this.init();
  }

  /** Also called after the GPU has been reset, e.g. by a long sleep. */
  init() {
    const gl = this.gl;
    this.programs.clear();
    this.bound = undefined;
    this.main = this.back = undefined;
    this.bloom = [];
    this.resident = undefined;
    this.quad = gl.createVertexArray();
    gl.bindVertexArray(this.quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.disable(gl.DEPTH_TEST);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const rng = new Rng(77);
    const data = new Uint8Array(256 * 256 * 4);
    for (let i = 0; i < data.length; i++) data[i] = rng.next() * 256;
    this.noise = gl.createTexture();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.noise);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    this.puff = makePuffs(gl);
    gl.activeTexture(gl.TEXTURE0);
  }

  /** Paints a scene a piece at a time, yielding so the page stays alive. */
  async prepare(scene: SceneDef, detail: number, cancelled: () => boolean): Promise<Resident | null> {
    const gl = this.gl;
    const textures = new Map<Sprite, WebGLTexture>();
    let last = performance.now();
    for (const d of scene.drawables) {
      if (performance.now() - last > 24) {
        await new Promise((r) => setTimeout(r, 0));
        last = performance.now();
      }
      if (cancelled() || gl.isContextLost()) {
        for (const t of textures.values()) gl.deleteTexture(t);
        return null;
      }
      if (d.kind !== 'sprite') {
        this.programFor(d);
        continue;
      }
      const s = detail * (d.detail ?? 1);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(2, Math.round(d.rect[2] * s));
      canvas.height = Math.max(2, Math.round(d.rect[3] * s));
      const ctx = canvas.getContext('2d')!;
      ctx.scale(s, s);
      ctx.translate(-d.rect[0], -d.rect[1]);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      d.paint(ctx);
      textures.set(d, uploadCanvas(gl, canvas));
      canvas.width = canvas.height = 0; // hand the memory back at once
    }
    return { scene, textures };
  }

  install(next: Resident) {
    const old = this.resident;
    this.resident = next;
    if (old) for (const t of old.textures.values()) this.gl.deleteTexture(t);
    // Shaders belonging to the previous world go with it.
    const keep = new Set(next.scene.drawables.filter((d) => d.kind !== 'sprite').map((d) => (d as Pass).shader));
    for (const [key, p] of this.programs) {
      if (!key.startsWith('@') && !keep.has(key)) {
        this.gl.deleteProgram(p.handle);
        this.programs.delete(key);
      }
    }
  }

  resize(w: number, h: number) {
    const gl = this.gl;
    if (this.main?.w === w && this.main.h === h) return;
    this.canvas.width = w;
    this.canvas.height = h;
    deleteTarget(gl, this.main);
    deleteTarget(gl, this.back);
    this.bloom.forEach((b) => deleteTarget(gl, b));
    gl.activeTexture(gl.TEXTURE0);
    this.main = createTarget(gl, w, h);
    this.back = createTarget(gl, Math.ceil(w * 0.6), Math.ceil(h * 0.6));
    const bw = Math.max(2, w >> 3);
    const bh = Math.max(2, h >> 3);
    this.bloom = [createTarget(gl, bw, bh), createTarget(gl, bw, bh)];
  }

  render(f: Frame, cam: Camera, fit: { scale: number; x: number; y: number; w: number; h: number }, veil: number, sun: number[]) {
    const gl = this.gl;
    const res = this.resident;
    const { main, back, bloom } = this;
    if (!main || !back || gl.isContextLost()) return;
    const W = this.canvas.width;
    const H = this.canvas.height;
    gl.bindVertexArray(this.quad);
    if (!res || veil <= 0) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, W, H);
      gl.clearColor(0.02, 0.024, 0.04, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return;
    }

    // Stage -> clip space, zooming about the centre. Targets are drawn y-up,
    // so rows run bottom to top and the final pass needs no flip.
    const s = fit.scale * cam.zoom;
    const cx = (fit.x + (STAGE_W / 2) * fit.scale) / fit.w;
    const cy = (fit.y + (STAGE_H / 2) * fit.scale) / fit.h;
    this.view = [(2 * s) / fit.w, (-2 * s) / fit.h, 2 * cx - 1 - (STAGE_W * s) / fit.w, 1 - 2 * cy + (STAGE_H * s) / fit.h];

    this.packLights(res.scene.lights?.(f) ?? []);

    const hasBack = res.scene.drawables.some((d) => d.target === 'back');
    if (hasBack) {
      this.into(back);
      for (const d of res.scene.drawables) if (d.target === 'back') this.draw(d, f, cam, sun, res);
    }
    this.into(main);
    if (hasBack) {
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, back.tex);
      gl.activeTexture(gl.TEXTURE0);
    }
    for (const d of res.scene.drawables) if (d.target !== 'back') this.draw(d, f, cam, sun, res);

    // Bloom at an eighth of the size: wide, soft and nearly free.
    gl.disable(gl.BLEND);
    const bright = this.use('@bright', SCREEN_VS, BRIGHT_FS, f);
    this.into(bloom[0]!, false);
    gl.bindTexture(gl.TEXTURE_2D, main.tex);
    bright.set({ uPx: [2 / W, 2 / H] });
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    const blur = this.use('@blur', SCREEN_VS, BLUR_FS, f);
    const { w, h } = bloom[0]!;
    for (const [src, dst, dx, dy] of [[0, 1, 1, 0], [1, 0, 0, 1], [0, 1, 2.2, 0], [1, 0, 0, 2.2]] as const) {
      this.into(bloom[dst]!, false);
      gl.bindTexture(gl.TEXTURE_2D, bloom[src]!.tex);
      blur.set({ uPx: [dx / w, dy / h] });
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    const final = this.use('@final', SCREEN_VS, FINAL_FS, f);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, bloom[0]!.tex);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, main.tex);
    final.sampler('uBloom', 2);
    final.set({ uVeil: veil, uSeed: (f.t * 7.13) % 1, uAspect: W / H });
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.BLEND);
  }

  private into(t: Target, clear = true) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
    gl.viewport(0, 0, t.w, t.h);
    if (clear) {
      gl.enable(gl.BLEND);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
  }

  private use(key: string, vs: string, fs: string, f: Frame): Program {
    let p = this.programs.get(key);
    if (!p) {
      p = new Program(this.gl, HEADER + vs, HEADER + fs);
      this.programs.set(key, p);
    }
    if (this.bound !== p) {
      this.gl.useProgram(p.handle);
      this.bound = p;
      p.sampler('uTex', 0);
      p.sampler('uNoise', 1);
      p.sampler('uBack', 2);
      p.sampler('uPuff', 3);
      p.set({ uTime: f.t, uGust: f.gust });
    }
    return p;
  }

  private programFor(d: Pass | Particles): Program {
    let p = this.programs.get(d.shader);
    if (!p) {
      if (d.kind === 'pass') p = new Program(this.gl, HEADER + QUAD_VS, HEADER + PASS_FS_HEAD + d.shader);
      else {
        const [vs, fs] = d.shader.split('//---');
        p = new Program(this.gl, HEADER + PARTICLE_VS_HEAD + vs, `${HEADER}in vec2 vUv; in vec4 vColor; out vec4 frag;\n${fs}`);
      }
      this.programs.set(d.shader, p);
    }
    return p;
  }

  private draw(d: Drawable, f: Frame, cam: Camera, sun: number[], res: Resident) {
    const gl = this.gl;
    const alpha = d.alpha ? d.alpha(f) : 1;
    if (alpha <= 0.002) return;

    if (d.kind === 'sprite') {
      const p = this.use('@sprite', QUAD_VS, SPRITE_FS, f);
      const m = d.move?.(f);
      const fog = f.color('fog');
      const rim = d.rim ? f.color('rim') : null;
      p.set({
        uView: this.view, uCam: [cam.x, cam.y], uDepth: d.depth, uRect: d.rect,
        uMove: [m?.x ?? 0, m?.y ?? 0, m?.scale ?? 1, m?.stretch ?? 1], uTurn: m?.turn ?? 0,
        uAmbient: f.color('ambient'), uFog: [...fog, d.fog ?? 0],
        uSway: d.sway ? [d.sway.amount, d.sway.grip, d.sway.speed, d.sway.flutter ?? 0] : [0, 1, 0, 0],
        uHang: d.sway?.from === 'top' ? 1 : 0,
        uHover: d.object ? f.hover(d.object) : 0, uAlpha: alpha, uBlur: d.blur ?? 0,
        uEmissive: d.emissive ? 1 : 0, uAdditive: d.additive ? 1 : 0,
        uTint: d.tint ? d.tint(f) : [1, 1, 1],
        uRim: rim ? [...rim, d.rim!] : [0, 0, 0, 0], uSun: sun, uLit: d.lit ?? 1,
      });
      gl.uniform4fv(p.loc('uLights'), this.lightData);
      gl.uniform3fv(p.loc('uLightColors'), this.lightColors);
      gl.uniform1i(p.loc('uLightCount'), this.lightCount);
      gl.bindTexture(gl.TEXTURE_2D, res.textures.get(d)!);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return;
    }

    const amount = d.kind === 'particles' ? d.amount(f) : 1;
    if (amount <= 0.002) return;
    this.programFor(d);
    const p = this.use(d.shader, '', '', f);
    p.set({ uView: this.view, uCam: [cam.x, cam.y], uDepth: d.depth, uAlpha: alpha });
    if (d.uniforms) p.set(d.uniforms(f));
    if (d.additive) gl.blendFunc(gl.ONE, gl.ONE);
    if (d.kind === 'pass') {
      p.set({ uRect: d.rect, uMove: [0, 0, 1, 1], uTurn: 0, uResolution: [this.canvas.width, this.canvas.height] });
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    } else {
      p.set({ uAmount: amount, uCount: d.count });
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.min(d.count, Math.ceil(d.count * amount * 1.15)));
    }
    if (d.additive) gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  private packLights(lights: PointLight[]) {
    this.lightCount = Math.min(6, lights.length);
    for (let i = 0; i < this.lightCount; i++) {
      const l = lights[i]!;
      this.lightData.set([l.x, l.y, l.radius, l.power], i * 4);
      this.lightColors.set(l.color, i * 3);
    }
  }

  /** Reads the current picture back, for thumbnails and tests. */
  snapshot(): string {
    return this.canvas.toDataURL('image/webp', 0.86);
  }

  dispose() {
    const gl = this.gl;
    if (this.resident) for (const t of this.resident.textures.values()) gl.deleteTexture(t);
    deleteTarget(gl, this.main);
    deleteTarget(gl, this.back);
    this.bloom.forEach((b) => deleteTarget(gl, b));
    for (const p of this.programs.values()) gl.deleteProgram(p.handle);
    gl.deleteTexture(this.noise);
    gl.deleteTexture(this.puff);
    this.resident = undefined;
    this.main = this.back = undefined;
    this.bloom = [];
  }
}
