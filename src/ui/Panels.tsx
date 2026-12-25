import { useEffect, useState } from 'react';
import { SHORTCUTS } from '../app/shortcuts';
import { canKeepAwake } from '../platform';
import { TIMER_MINUTES } from '../state/catalog';
import type { Quality, Settings } from '../state/model';
import { useStore } from '../state/store';
import { Arches } from './Arches';
import { Shade } from './Shade';

export function Worlds() {
  const env = useStore((s) => s.env);
  const travel = useStore((s) => s.travel);
  return (
    <Shade title="Where to?" side="bottom">
      <Arches current={env} onChoose={travel} />
    </Shade>
  );
}

function useMinutesLeft(at: number | null): string {
  const [, tick] = useState(0);
  useEffect(() => {
    if (at === null) return;
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [at]);
  if (at === null) return '';
  const s = Math.max(0, Math.round((at - Date.now()) / 1000));
  if (s < 90) return `${s} seconds left`;
  const min = Math.ceil(s / 60);
  return min >= 60 ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min left` : `${min} minutes left`;
}

export function Timer() {
  const sleepAt = useStore((s) => s.sleepAt);
  const minutes = useStore((s) => s.sleepMinutes);
  const setSleep = useStore((s) => s.setSleep);
  const left = useMinutesLeft(sleepAt);
  return (
    <Shade title="Sleep timer">
      <div className="shade-body">
        <p className="empty">Everything fades out slowly and the picture dims with it.</p>
        <div className="minutes" role="radiogroup" aria-label="Minutes until quiet">
          {TIMER_MINUTES.map((n) => (
            <button key={n} type="button" role="radio" aria-checked={minutes === n} onClick={() => setSleep(n)}>
              {n}
            </button>
          ))}
          <span>minutes</span>
        </div>
        {sleepAt !== null && (
          <p className="left">
            {left}
            <button type="button" className="link" onClick={() => setSleep(null)}>Turn off</button>
          </p>
        )}
      </div>
    </Shade>
  );
}

type Toggle = Exclude<keyof Settings, 'quality'>;
const TOGGLES: [Toggle, string, string][] = [
  ['wander', 'Living weather', 'Gusts, waves and thunder come and go on their own'],
  ['parallax', 'Drift with the pointer', 'The picture shifts gently as you move'],
  ['hints', 'Glints', 'Small lights show what can be touched when you arrive'],
  ['keepAwake', 'Keep the screen on', 'Stops the display from sleeping while this is open'],
];
const QUALITIES: [Quality, string, string][] = [
  ['light', 'Light', 'Easiest on battery and older machines'],
  ['auto', 'Balanced', 'Adapts to this computer'],
  ['full', 'Full', 'Sharpest picture, for large displays'],
];

export function SettingsPanel() {
  const settings = useStore((s) => s.settings);
  const patch = useStore((s) => s.patchSettings);
  const quality = QUALITIES.find(([q]) => q === settings.quality)!;
  return (
    <Shade title="Settings">
      <div className="shade-body">
        {TOGGLES.filter(([k]) => k !== 'keepAwake' || canKeepAwake).map(([key, name, about]) => (
          <label key={key} className="toggle">
            <span>{name}<small>{about}</small></span>
            <input type="checkbox" role="switch" checked={settings[key]} onChange={(e) => patch({ [key]: e.target.checked })} />
          </label>
        ))}
        <div className="choice">
          <span>Picture<small>{quality[2]}</small></span>
          <div role="radiogroup" aria-label="Picture quality">
            {QUALITIES.map(([q, name]) => (
              <button key={q} type="button" role="radio" aria-checked={settings.quality === q} onClick={() => patch({ quality: q })}>{name}</button>
            ))}
          </div>
        </div>
        <h3>Keys</h3>
        <dl className="keys">
          {SHORTCUTS.map(([k, does]) => (
            <div key={k}><dt>{k}</dt><dd>{does}</dd></div>
          ))}
        </dl>
        <button type="button" className="link" onClick={() => useStore.setState({ welcomed: false, panel: 'none' })}>Show the welcome screen again</button>
      </div>
    </Shade>
  );
}
