import type { SoundId } from '../state/catalog';

/** Things the audio engine does that the world should visibly react to. */
export type AudioEventType = 'thunder' | 'chirp' | 'gull' | 'pop' | 'creak' | 'star' | 'tick';

export interface AudioEvent {
  type: AudioEventType;
  sound: SoundId;
  /** World time (see core/weather) at which the event is heard. */
  at: number;
  strength: number;
  index: number;
}
