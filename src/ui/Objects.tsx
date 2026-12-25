import { useEffect, useRef, useState } from 'react';
import { useWorld } from '../app/WorldView';
import { audio } from '../audio/engine';
import { wakeAudio } from '../audio/director';
import type { WorldObject } from '../engine/types';
import type { World } from '../engine/world';
import { loadScene } from '../scenes';
import { SOUNDS, type LightId } from '../state/catalog';
import { layerOf } from '../state/model';
import { useStore } from '../state/store';
import { intensityWord } from './words';

const LIGHT_NAMES: Record<LightId, string> = { 'room.lamp': 'Desk lamp', 'ocean.lighthouse': 'Lighthouse' };
const nameOf = (o: WorldObject) => ('sound' in o.action ? SOUNDS[o.action.sound].name : LIGHT_NAMES[o.action.light]);

/** Touching an object, by pointer or by keyboard. */
export function touch(o: WorldObject) {
  const s = useStore.getState();
  // The first touch after launch only wakes a world that is already sounding.
  const dormant = !s.awake && 'sound' in o.action && layerOf(s.layers, o.action.sound).on;
  void wakeAudio();
  if (dormant) return;
  if ('sound' in o.action) s.toggleSound(o.action.sound);
  else {
    s.toggleLight(o.action.light);
    void audio.click();
  }
}

function useObjects(): WorldObject[] {
  const handle = useWorld();
  const env = handle?.arrived;
  const [objects, setObjects] = useState<WorldObject[]>([]);
  useEffect(() => {
    let live = true;
    setObjects([]);
    if (env) void loadScene(env).then((s) => live && setObjects(s.objects));
    return () => void (live = false);
  }, [env]);
  return objects;
}

/** The layer of words and light that floats over the things you can touch. */
export function Objects({ present, reveal }: { present: boolean; reveal: number }) {
  const world = useWorld()?.world;
  const objects = useObjects();
  const [hovered, setHovered] = useState<string | null>(null);
  const [ripples, setRipples] = useState<{ id: number; x: number; y: number }[]>([]);
  const hints = useStore((s) => s.settings.hints);

  useEffect(() => {
    if (!world) return;
    world.onHover = (o) => {
      setHovered(o?.id ?? null);
      document.documentElement.classList.toggle('touchable', o !== null);
    };
    return () => {
      world.onHover = () => {};
      document.documentElement.classList.remove('touchable');
    };
  }, [world]);

  useEffect(() => {
    if (!world) return;
    let next = 0;
    const onPicture = (e: Event) => e.target instanceof Element && e.target.closest('[data-world]') !== null;
    const click = (e: MouseEvent) => {
      const s = useStore.getState();
      if (!onPicture(e) || !s.welcomed) return;
      if (s.panel !== 'none' && s.panel !== 'mixer') {
        s.patchSession({ panel: 'none' });
        return;
      }
      const o = world.hit(e.clientX, e.clientY);
      if (!o) return void wakeAudio();
      touch(o);
      const id = next++;
      setRipples((r) => [...r.slice(-4), { id, x: e.clientX, y: e.clientY }]);
    };
    // Scrolling over something turns it up or down: more rain, less wind.
    const wheel = (e: WheelEvent) => {
      if (!onPicture(e)) return;
      const o = world.hit(e.clientX, e.clientY);
      if (!o || !('sound' in o.action)) return;
      const s = useStore.getState();
      const id = o.action.sound;
      const layer = layerOf(s.layers, id);
      if (!layer.on || !SOUNDS[id].scale[0]) return;
      const step = Math.max(-0.06, Math.min(0.06, -e.deltaY * 0.0016));
      s.patchLayer(id, { intensity: Math.max(0, Math.min(1, layer.intensity + step)) });
    };
    window.addEventListener('click', click);
    window.addEventListener('wheel', wheel, { passive: true });
    return () => {
      window.removeEventListener('click', click);
      window.removeEventListener('wheel', wheel);
    };
  }, [world]);

  if (!world) return null;
  return (
    <div className="objects" role="group" aria-label="Things you can touch">
      {objects.map((o, i) => (
        <ObjectMark key={o.id} object={o} world={world} hovered={hovered === o.id} present={present} order={i} glint={hints || reveal > 0 ? reveal : -1} onFocus={(on) => world.setFocus(on ? o.id : null)} />
      ))}
      {ripples.map((r) => (
        <span key={r.id} className="ripple" style={{ left: r.x, top: r.y }} onAnimationEnd={() => setRipples((all) => all.filter((x) => x.id !== r.id))} />
      ))}
    </div>
  );
}

interface MarkProps {
  object: WorldObject;
  world: World;
  hovered: boolean;
  present: boolean;
  order: number;
  /** Changing number replays the glint; negative hides it. */
  glint: number;
  onFocus: (on: boolean) => void;
}

function ObjectMark({ object, world, hovered, present, order, glint, onFocus }: MarkProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [focused, setFocused] = useState(false);
  const action = object.action;
  const layer = useStore((s) => ('sound' in action ? s.layers[action.sound] : undefined));
  const lit = useStore((s) => ('light' in action ? s.lights[action.light] : false));
  const active = 'sound' in action ? (layer?.on ?? false) : lit;

  useEffect(() => world.track(ref.current!, object.anchor[0], object.anchor[1], object.depth), [world, object]);

  const named = (hovered || focused) && present;
  const word = 'sound' in action && layer?.on ? (layer.muted ? 'muted' : intensityWord(action.sound, layer.intensity)) : '';
  const isSound = 'sound' in action;
  return (
    <div ref={ref} className="mark" data-active={active && isSound} data-named={named} data-present={present}>
      {glint >= 0 && !active && <span key={glint} className="glint" style={{ animationDelay: `${0.7 + order * 0.28}s` }} />}
      <button
        type="button"
        className="mark-button"
        aria-pressed={active}
        onClick={() => touch(object)}
        onFocus={(e) => {
          if (!e.currentTarget.matches(':focus-visible')) return;
          setFocused(true);
          onFocus(true);
        }}
        onBlur={() => {
          setFocused(false);
          onFocus(false);
        }}
      >
        {nameOf(object)}
      </button>
      <span className="mark-dot" aria-hidden="true" />
      <span className="mark-name" aria-hidden="true">
        {nameOf(object)}
        {named && word && <em>{word}</em>}
      </span>
    </div>
  );
}
