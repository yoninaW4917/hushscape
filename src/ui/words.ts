import { SOUNDS, type SoundId } from '../state/catalog';

/** Puts an intensity into words, using the two ends of the sound's scale. */
export function intensityWord(id: SoundId, v: number): string {
  const [low, high] = SOUNDS[id].scale;
  if (!low) return '';
  if (v < 0.2) return low;
  if (v > 0.8) return high;
  if (v >= 0.4 && v <= 0.6) return 'steady';
  return v < 0.5 ? `towards ${low}` : `towards ${high}`;
}
