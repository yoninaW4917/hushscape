import { beforeEach, describe, expect, it } from 'vitest';
import { activeSounds, defaults, revive } from '../src/state/model';
import { useStore } from '../src/state/store';

const s = () => useStore.getState();
beforeEach(() => useStore.setState({ ...defaults(), panel: 'none', paused: false, asleep: false, sleepAt: null, sleepMinutes: null }));

describe('reading saved data', () => {
  it('survives nonsense', () => {
    for (const junk of [null, 4, 'x', [], {}, { layers: [], moods: 3, soundscapes: 'no', settings: null }]) {
      expect(revive(junk)).toEqual(defaults());
    }
  });

  it('keeps what is valid and drops what is not', () => {
    const r = revive({
      env: 'ocean', master: 7, moods: { ocean: 'night', room: 'teatime' },
      layers: { 'ocean.waves': { on: true, volume: 0.3, intensity: NaN }, 'ocean.kraken': { on: true } },
      soundscapes: [{ id: 'a', name: 'Mine', env: 'ocean' }, { id: 'b', name: 'Bad', env: 'mars' }],
    });
    expect(r.env).toBe('ocean');
    expect(r.master).toBe(1);
    expect(r.moods.ocean).toBe('night');
    expect(r.moods.room).toBe('night');
    expect(Object.keys(r.layers)).toEqual(['ocean.waves']);
    expect(r.layers['ocean.waves']).toEqual({ on: true, muted: false, volume: 0.3, intensity: 0.5 });
    expect(r.soundscapes.map((x) => x.id)).toEqual(['a']);
  });

  it('round-trips through JSON', () => {
    s().toggleSound('room.rain');
    s().saveSoundscape('Mine');
    const { welcomed, env, moods, layers, lights, master, settings, soundscapes } = s();
    const saved = { welcomed, env, moods, layers, lights, master, settings, soundscapes };
    expect(revive(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
  });
});

describe('layers', () => {
  it('plays each world on its own, with noise under all of them', () => {
    s().toggleSound('room.rain');
    s().toggleSound('noise.brown');
    s().travel('ocean');
    expect(activeSounds(s().layers, 'ocean')).toEqual(['noise.brown']);
    s().travel('room');
    expect(activeSounds(s().layers, 'room').sort()).toEqual(['noise.brown', 'room.rain']);
  });

  it('starting a sound resumes a paused world; stopping one does not', () => {
    s().toggleSound('room.rain');
    s().setPaused(true);
    s().toggleSound('room.rain');
    expect(s().paused).toBe(true);
    s().toggleSound('room.wind');
    expect(s().paused).toBe(false);
  });

  it('stop all keeps the volumes for next time', () => {
    s().toggleSound('room.rain');
    s().patchLayer('room.rain', { volume: 0.21 });
    s().stopAll();
    expect(s().layers['room.rain']).toMatchObject({ on: false, volume: 0.21 });
  });
});

describe('soundscapes', () => {
  it('saves, loads elsewhere, renames, updates and deletes', () => {
    s().travel('forest');
    s().setMood('night');
    s().toggleSound('forest.stream');
    s().patchLayer('forest.stream', { volume: 0.33 });
    s().saveSoundscape('  By the water ');
    const { id, name } = s().soundscapes.at(-1)!;
    expect(name).toBe('By the water');

    s().stopAll();
    s().setMood('day');
    s().toggleSound('forest.birds');
    s().travel('cabin');
    s().loadSoundscape(id);
    expect(s().env).toBe('forest');
    expect(s().moods.forest).toBe('night');
    expect(activeSounds(s().layers, 'forest')).toEqual(['forest.stream']);
    expect(s().layers['forest.stream']!.volume).toBe(0.33);

    // Changing the live mix must not reach back into the saved one.
    s().patchLayer('forest.stream', { volume: 0.9 });
    expect(s().soundscapes.at(-1)!.layers['forest.stream']!.volume).toBe(0.33);
    s().updateSoundscape(id);
    expect(s().soundscapes.at(-1)!.layers['forest.stream']!.volume).toBe(0.9);

    s().renameSoundscape(id, 'Stream');
    s().renameSoundscape(id, '   ');
    expect(s().soundscapes.at(-1)!.name).toBe('Stream');
    s().deleteSoundscape(id);
    expect(s().soundscapes.some((x) => x.id === id)).toBe(false);
  });

  it('ships five that make sound in their own world', () => {
    expect(s().soundscapes).toHaveLength(5);
    for (const x of s().soundscapes) expect(activeSounds(x.layers, x.env)).toHaveLength(Object.keys(x.layers).length);
  });
});
