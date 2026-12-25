import { noise1 } from '../../core/math';
import { Voice, type VoiceContext } from '../voice';

const TEXTURES = {
  open: ['rain.light', 'rain.heavy'],
  leaf: ['rain.leaf.light', 'rain.leaf.heavy'],
  glass: ['rain.glass.light', 'rain.glass.heavy'],
} as const;

/** Drizzle and downpour are separate recordings; intensity blends them. */
export class RainVoice extends Voice {
  private light: GainNode;
  private heavy: GainNode;
  private tone: BiquadFilterNode;
  private indoors: boolean;

  constructor(vc: VoiceContext, intensity: number, surface: keyof typeof TEXTURES, indoors = false) {
    super(vc, intensity);
    this.indoors = indoors;
    // Squalls: the whole shower breathes slowly.
    const breath = this.gain(1);
    this.modulate(breath.gain, (t) => 0.86 + 0.28 * noise1(t / 9, 11), 1);
    this.tone = this.filter('lowpass', 9000, 0.4, breath);
    const body = this.filter('lowshelf', 380, 0.7, this.tone, indoors ? 4 : 0);
    this.light = this.gain(0, body);
    this.heavy = this.gain(0, body);
    this.loop(TEXTURES[surface][0], this.light);
    this.loop(TEXTURES[surface][1], this.heavy, 0.97);
    this.applyIntensity(intensity, 0);
  }

  protected override applyIntensity(v: number, glide: number) {
    this.glide(this.light.gain, 0.95 * Math.cos(Math.min(1, v * 0.9) * (Math.PI / 2)) + 0.22, glide);
    this.glide(this.heavy.gain, 1.45 * Math.pow(v, 1.25), glide);
    this.glide(this.tone.frequency, this.indoors ? 2300 + v * 1300 : 8000 + v * 4000, glide);
  }
}
