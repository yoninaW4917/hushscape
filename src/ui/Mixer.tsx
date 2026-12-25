import { useShallow } from 'zustand/react/shallow';
import { wakeAudio } from '../audio/director';
import { isNoise, NOISES, SOUNDS, type SoundId } from '../state/catalog';
import { activeSounds, layerOf } from '../state/model';
import { useStore } from '../state/store';
import { CloseIcon } from './icons';
import { Shade } from './Shade';
import { Slider } from './Slider';
import { Soundscapes } from './Soundscapes';
import { intensityWord } from './words';

function Row({ id }: { id: SoundId }) {
  const layer = useStore((s) => layerOf(s.layers, id));
  const { patchLayer, toggleSound } = useStore.getState();
  const { name, scale } = SOUNDS[id];
  return (
    <li className="row" data-muted={layer.muted}>
      <div className="row-head">
        <button type="button" className="row-name" aria-pressed={layer.muted} aria-label={`${layer.muted ? 'Unmute' : 'Mute'} ${name}`} onClick={() => patchLayer(id, { muted: !layer.muted })}>
          <span className="row-light" />
          {name}
          <em>{layer.muted ? 'unmute' : 'mute'}</em>
        </button>
        <button type="button" className="quiet-icon small" aria-label={`Turn off ${name}`} onClick={() => toggleSound(id)}><CloseIcon /></button>
      </div>
      <Slider label={`${name} volume`} value={layer.volume} onChange={(volume) => patchLayer(id, { volume, muted: false })} />
      {scale[0] && (
        <div className="row-scale">
          <span>{scale[0]}</span>
          <Slider faint label={`${name} intensity`} value={layer.intensity} text={intensityWord(id, layer.intensity)} onChange={(intensity) => patchLayer(id, { intensity })} />
          <span>{scale[1]}</span>
        </div>
      )}
    </li>
  );
}

export function Mixer() {
  const { active, master } = useStore(useShallow((s) => ({ active: activeSounds(s.layers, s.env).join(' '), master: s.master })));
  const { setMaster, stopAll, toggleSound } = useStore.getState();
  const ids = active ? (active.split(' ') as SoundId[]) : [];
  return (
    <Shade title="Sounds">
      <div className="shade-body">
        <label className="overall">
          <span>Everything</span>
          <Slider label="Master volume" value={master} onChange={setMaster} />
        </label>
        {ids.length === 0 ? (
          <p className="empty">It is quiet. Touch something in the picture, or lay some noise underneath.</p>
        ) : (
          <ul className="rows">{ids.map((id) => <Row key={id} id={id} />)}</ul>
        )}
        <div className="noises" role="group" aria-label="Noise">
          {NOISES.map((id) => (
            <button
              key={id} type="button" data-noise={id.slice(6)} aria-pressed={ids.includes(id)}
              onClick={() => {
                void wakeAudio();
                toggleSound(id);
              }}
            >
              <i />
              {SOUNDS[id].name}
            </button>
          ))}
        </div>
        {ids.length > 0 && <button type="button" className="link" onClick={stopAll}>Stop all sounds</button>}
        <Soundscapes canSave={ids.length > 0} suggestion={ids.filter((i) => !isNoise(i)).slice(0, 2).map((i) => SOUNDS[i].name).join(' and ')} />
      </div>
    </Shade>
  );
}
