import type { SceneDef } from '../engine/types';
import type { EnvId } from '../state/catalog';

/** Worlds load on demand, so opening the app only pays for the one you see. */
const SCENES: Record<EnvId, () => Promise<SceneDef>> = {
  room: () => import('./room').then((m) => m.room),
  forest: () => import('./forest').then((m) => m.forest),
  ocean: () => import('./ocean').then((m) => m.ocean),
  cabin: () => import('./cabin').then((m) => m.cabin),
  dream: () => import('./dream').then((m) => m.dream),
};

export const loadScene = (id: EnvId): Promise<SceneDef> => SCENES[id]();
