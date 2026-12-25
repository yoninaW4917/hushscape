import type { NoiseColour } from '../synthesis/noise';
import { Voice, type VoiceContext } from '../voice';

/** White, pink or brown noise. At full tone it is untouched; below that a
 *  gentle low-pass rounds off the top. */
export class NoiseVoice extends Voice {
  private tone: BiquadFilterNode;
  constructor(vc: VoiceContext, intensity: number, colour: NoiseColour) {
    super(vc, intensity);
    this.tone = this.filter('lowpass', 20000, 0.5, this.gain({ white: 0.6, pink: 0.62, brown: 0.95 }[colour]));
    this.loop(`noise.${colour}`, this.tone);
    this.applyIntensity(intensity, 0);
  }
  protected override applyIntensity(v: number, glide: number) {
    this.glide(this.tone.frequency, v > 0.98 ? 20000 : 500 * Math.pow(26, v), glide);
  }
}
