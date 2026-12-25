import type { AudioEventType } from '../audio/events';
import type { RGB } from '../core/color';
import type { EnvId, LightId, Mood, SoundId } from '../state/catalog';
import type { Uniforms } from './gl';

/** Every scene is composed on a 1600 x 1000 stage and scaled to cover. */
export const STAGE_W = 1600;
export const STAGE_H = 1000;
export type Rect = [x: number, y: number, w: number, h: number];
/** Full stage plus the margin the parallax camera can reveal. */
export const FULL: Rect = [-60, -50, 1720, 1100];

export type Paint = (ctx: CanvasRenderingContext2D) => void;

/** Colours and numbers describing one time of day. All moods of a scene must
 *  share the same keys; the renderer eases between them. */
export type Palette = Record<string, number[]>;

export interface PointLight {
  x: number;
  y: number;
  radius: number;
  color: RGB;
  power: number;
}

/** What a scene can ask about the present moment. */
export interface Frame {
  /** Seconds since the world opened; safe for shader precision. */
  t: number;
  /** World time, shared with the audio engine. */
  world: number;
  dt: number;
  gust: number;
  /** 0..1 how present a sound is, eased, whether or not audio is unlocked. */
  on(id: SoundId): number;
  /** Presence scaled by intensity: for "how much rain". */
  power(id: SoundId): number;
  light(id: LightId): number;
  /** 0..1 hover glow of an interactive object. */
  hover(object: string): number;
  /** Most recent audio event of a type: seconds ago, strength and variation. */
  last(type: AudioEventType): { ago: number; strength: number; index: number };
  color(key: string): RGB;
  num(key: string): number;
  vec(key: string): number[];
  /** 0..1 lightning brightness right now. */
  flash: number;
}

interface Common {
  /** 0 = infinitely far, 1 = close enough to touch. Drives parallax. */
  depth: number;
  /** 'back' is the view seen through a window; drawn first, at half size. */
  target?: 'back' | 'main';
  alpha?: (f: Frame) => number;
}

export interface Sprite extends Common {
  kind: 'sprite';
  rect: Rect;
  paint: Paint;
  /** Texture detail relative to the stage. Soft things need very little. */
  detail?: number;
  /** Bends in the wind. `grip` is how strongly the still end holds. */
  sway?: { amount: number; grip: number; speed: number; flutter?: number; from?: 'bottom' | 'top' };
  /** 0..1 how far this layer dissolves into the fog colour. */
  fog?: number;
  /** Mipmap level for soft focus. */
  blur?: number;
  /** Shines on its own: ignores ambient light and lamps. */
  emissive?: boolean;
  /** Added to the picture instead of covering it. */
  additive?: boolean;
  /** Strength of the light catching edges that face the sun or moon. */
  rim?: number;
  /** How much of the point lights reach this layer. Default 1. */
  lit?: number;
  object?: string;
  tint?: (f: Frame) => RGB;
  move?: (f: Frame) => { x?: number; y?: number; scale?: number; stretch?: number; turn?: number };
}

/** A rectangle painted by a fragment shader. */
export interface Pass extends Common {
  kind: 'pass';
  rect: Rect;
  shader: string;
  uniforms?: (f: Frame) => Uniforms;
  additive?: boolean;
}

export interface Particles extends Common {
  kind: 'particles';
  shader: string;
  count: number;
  /** Fraction of particles drawn, 0..1. Zero costs nothing. */
  amount: (f: Frame) => number;
  uniforms?: (f: Frame) => Uniforms;
  additive?: boolean;
}

export type Drawable = Sprite | Pass | Particles;

export type Area =
  | { ellipse: [cx: number, cy: number, rx: number, ry: number] }
  | { rect: Rect }
  | { poly: [number, number][] };

/** Something in the picture you can touch. */
export interface WorldObject {
  id: string;
  action: { sound: SoundId } | { light: LightId };
  /** Where its name appears and its glow is centred. */
  anchor: [x: number, y: number];
  depth: number;
  areas: Area[];
}

export interface SceneDef {
  id: EnvId;
  palettes: Record<Mood, Palette>;
  drawables: Drawable[];
  /** Topmost first. */
  objects: WorldObject[];
  lights?: (f: Frame) => PointLight[];
  /** 0..1 how much the sky has closed in; greys the palette. */
  overcast?: (f: Frame) => number;
  /** Vertical centre of interest, used when a wide window crops the stage. */
  focusY?: number;
}
