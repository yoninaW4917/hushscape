import type { ReactNode } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { wakeAudio } from '../audio/director';
import { setFullscreen } from '../platform';
import { ENV, MOODS } from '../state/catalog';
import { activeSounds } from '../state/model';
import { useStore, type Panel } from '../state/store';
import { ExitFullscreenIcon, FullscreenIcon, MixIcon, PauseIcon, PlayIcon, SettingsIcon, TimerIcon } from './icons';
import { Slider } from './Slider';

function DockButton({ label, onClick, pressed, badge, children }: { label: string; onClick: () => void; pressed?: boolean; badge?: ReactNode; children: ReactNode }) {
  return (
    <button type="button" className="dock-button" aria-label={label} aria-pressed={pressed} onClick={onClick}>
      {children}
      {badge}
      <span className="dock-label" aria-hidden="true">{label}</span>
    </button>
  );
}

/** Where you are, what time it is there, and the few controls you need. */
export function Dock({ present }: { present: boolean }) {
  const s = useStore(
    useShallow((x) => ({
      env: x.env, mood: x.moods[x.env], master: x.master, paused: x.paused, fullscreen: x.fullscreen, panel: x.panel, sleepAt: x.sleepAt,
      count: activeSounds(x.layers, x.env).length, setPanel: x.setPanel, setMood: x.setMood, setMaster: x.setMaster, setPaused: x.setPaused,
    })),
  );
  const env = ENV[s.env];
  const open = (p: Panel) => () => s.setPanel(p);
  return (
    <footer className="dock" data-present={present}>
      <div className="place">
        <button type="button" className="place-name" onClick={open('worlds')} aria-label={`${env.name}. Choose another world`} aria-expanded={s.panel === 'worlds'}>
          {env.name}
        </button>
        <div className="moods" role="radiogroup" aria-label="Time of day">
          {MOODS.map((m) => (
            <button key={m} type="button" role="radio" aria-checked={m === s.mood} onClick={() => s.setMood(m)}>
              {env.moods[m]}
            </button>
          ))}
        </div>
      </div>
      <div className="controls">
        <div className="master">
          <Slider label="Master volume" value={s.master} onChange={s.setMaster} />
        </div>
        <DockButton
          label={s.paused ? 'Resume' : 'Pause'}
          onClick={() => {
            void wakeAudio();
            s.setPaused(!s.paused);
          }}
        >
          {s.paused ? <PlayIcon /> : <PauseIcon />}
        </DockButton>
        <DockButton label="Mixer" onClick={open('mixer')} pressed={s.panel === 'mixer'} badge={s.count > 0 && <span className="count">{s.count}</span>}>
          <MixIcon />
        </DockButton>
        <DockButton label="Sleep timer" onClick={open('timer')} pressed={s.panel === 'timer'} badge={s.sleepAt !== null && <span className="count dot" />}>
          <TimerIcon />
        </DockButton>
        <DockButton label="Settings" onClick={open('settings')} pressed={s.panel === 'settings'}>
          <SettingsIcon />
        </DockButton>
        <DockButton label={s.fullscreen ? 'Leave fullscreen' : 'Fullscreen'} onClick={() => void setFullscreen(!s.fullscreen)}>
          {s.fullscreen ? <ExitFullscreenIcon /> : <FullscreenIcon />}
        </DockButton>
      </div>
    </footer>
  );
}
