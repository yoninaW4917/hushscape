import { useState } from 'react';
import * as m from 'motion/react-m';
import { wakeAudio } from '../audio/director';
import { ENV, ENVIRONMENTS, type EnvId } from '../state/catalog';
import { useStore } from '../state/store';
import { Arches, VIEWS } from './Arches';

/** Shown once, before the first world. */
export function Welcome() {
  const [considered, setConsidered] = useState<EnvId>('room');
  const enter = useStore((s) => s.enter);
  return (
    <m.main className="welcome" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 1.3 }}>
      {ENVIRONMENTS.map((e) => (
        <div key={e.id} className="welcome-view" data-shown={considered === e.id} style={{ backgroundImage: `url(${VIEWS[e.id]})` }} />
      ))}
      <div className="welcome-words">
        <h1>HUSHSCAPE</h1>
        <p>Five quiet worlds. Touch the rain, the fire or the sea, and it answers.</p>
      </div>
      <div className="welcome-choice">
        <Arches
          onConsider={setConsidered}
          onChoose={(env) => {
            void wakeAudio();
            enter(env);
          }}
        />
        <p className="welcome-line" key={considered}>{ENV[considered].line}</p>
      </div>
    </m.main>
  );
}
