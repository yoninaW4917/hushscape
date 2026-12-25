import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, domAnimation, LazyMotion, MotionConfig } from 'motion/react';
import { connectAudio } from '../audio/director';
import { hasOverlayTitleBar, keepAwake, stayAlive, watchFullscreen } from '../platform';
import { activeSounds } from '../state/model';
import { useStore } from '../state/store';
import { Dock } from '../ui/Dock';
import { Mixer } from '../ui/Mixer';
import { Objects } from '../ui/Objects';
import { SettingsPanel, Timer, Worlds } from '../ui/Panels';
import { Welcome } from '../ui/Welcome';
import { connectShortcuts } from './shortcuts';
import { connectSleep } from './sleep';
import { usePresence } from './usePresence';
import { useWorld, WorldView } from './WorldView';

export function App() {
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">
        <WorldView>
          <Overlay />
        </WorldView>
      </MotionConfig>
    </LazyMotion>
  );
}

function Overlay() {
  const welcomed = useStore((s) => s.welcomed);
  const panel = useStore((s) => s.panel);
  const fullscreen = useStore((s) => s.fullscreen);
  const keep = useStore((s) => s.settings.keepAwake);
  const arrived = useWorld()?.arrived ?? null;
  const [reveal, setReveal] = useState(0);
  const present = usePresence(panel !== 'none' || !welcomed);

  useEffect(() => {
    stayAlive();
    const stops = [
      connectAudio(),
      connectSleep(),
      connectShortcuts(() => setReveal((n) => n + 1)),
      watchFullscreen((fullscreen) => useStore.getState().patchSession({ fullscreen })),
    ];
    return () => stops.forEach((stop) => stop());
  }, []);
  useEffect(() => (keep ? keepAwake() : undefined), [keep]);
  useEffect(() => {
    document.documentElement.classList.toggle('alone', !present);
  }, [present]);

  return (
    <>
      {welcomed && <Objects present={present} reveal={reveal} />}
      {welcomed && <Dock present={present} />}
      {welcomed && <Whisper arrived={arrived !== null} />}
      {hasOverlayTitleBar && !fullscreen && <div className="drag-strip" data-tauri-drag-region />}
      <AnimatePresence>
        {panel === 'mixer' && <Mixer key="mixer" />}
        {panel === 'worlds' && <Worlds key="worlds" />}
        {panel === 'timer' && <Timer key="timer" />}
        {panel === 'settings' && <SettingsPanel key="settings" />}
        {!welcomed && <Welcome key="welcome" />}
      </AnimatePresence>
    </>
  );
}

/** One quiet sentence, only when it is needed. */
function Whisper({ arrived }: { arrived: boolean }) {
  const awake = useStore((s) => s.awake);
  const paused = useStore((s) => s.paused && !s.asleep);
  const count = useStore((s) => activeSounds(s.layers, s.env).length);
  const [touched, setTouched] = useState(false);
  const first = useRef(count === 0);
  useEffect(() => {
    if (count > 0) setTouched(true);
  }, [count]);
  let text = '';
  if (arrived) {
    if (count > 0 && !awake) text = 'Touch anywhere to wake the sound';
    else if (paused) text = 'Paused';
    else if (first.current && !touched) text = 'Touch the things you want to hear';
  }
  return <p className="whisper" data-shown={text !== ''} role="status">{text}</p>;
}
