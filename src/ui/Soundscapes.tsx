import { useState } from 'react';
import { wakeAudio } from '../audio/director';
import { ENV } from '../state/catalog';
import { useStore } from '../state/store';
import type { Soundscape } from '../state/model';

/** Saved moments. Loading one takes you to its world, at its time of day. */
export function Soundscapes({ canSave, suggestion }: { canSave: boolean; suggestion: string }) {
  const list = useStore((s) => s.soundscapes);
  const save = useStore((s) => s.saveSoundscape);
  const [name, setName] = useState('');
  return (
    <section className="scapes" aria-label="Soundscapes">
      <h3>Soundscapes</h3>
      <form
        className="keep"
        onSubmit={(e) => {
          e.preventDefault();
          if (!canSave) return;
          save(name || suggestion || 'Untitled');
          setName('');
        }}
      >
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} disabled={!canSave} aria-label="Name for this soundscape" placeholder={canSave ? suggestion || 'Name this moment' : 'Start a sound to save it here'} />
        <button type="submit" className="link" disabled={!canSave}>Save</button>
      </form>
      <ul>{list.map((s) => <Scape key={s.id} scape={s} canSave={canSave} />)}</ul>
    </section>
  );
}

function Scape({ scape, canSave }: { scape: Soundscape; canSave: boolean }) {
  const { loadSoundscape, renameSoundscape, updateSoundscape, deleteSoundscape } = useStore.getState();
  const [mode, setMode] = useState<'rest' | 'open' | 'rename' | 'delete'>('rest');
  const [note, setNote] = useState('');

  if (mode === 'rename') {
    const finish = (value: string) => {
      renameSoundscape(scape.id, value);
      setMode('rest');
    };
    return (
      <li className="scape">
        <input
          autoFocus className="rename" defaultValue={scape.name} maxLength={60} aria-label={`Rename ${scape.name}`}
          onFocus={(e) => e.target.select()}
          onBlur={(e) => finish(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') finish(e.currentTarget.value);
            if (e.key === 'Escape') {
              e.stopPropagation();
              setMode('rest');
            }
          }}
        />
      </li>
    );
  }
  return (
    <li className="scape">
      <div className="scape-line">
        <button
          type="button" className="scape-name"
          onClick={() => {
            void wakeAudio();
            loadSoundscape(scape.id);
          }}
        >
          {scape.name}
          <em>{note || ENV[scape.env].name}</em>
        </button>
        <button type="button" className="link more" aria-expanded={mode !== 'rest'} aria-label={`Change ${scape.name}`} onClick={() => setMode(mode === 'rest' ? 'open' : 'rest')}>
          {mode === 'rest' ? 'Edit' : 'Done'}
        </button>
      </div>
      {mode === 'open' && (
        <div className="scape-actions">
          <button type="button" className="link" onClick={() => setMode('rename')}>Rename</button>
          <button
            type="button" className="link" disabled={!canSave}
            onClick={() => {
              updateSoundscape(scape.id);
              setMode('rest');
              setNote('Updated');
              setTimeout(() => setNote(''), 2200);
            }}
          >
            Replace with what is playing
          </button>
          <button type="button" className="link" onClick={() => setMode('delete')}>Delete</button>
        </div>
      )}
      {mode === 'delete' && (
        <div className="scape-actions">
          <span>Delete it for good?</span>
          <button type="button" className="link warm" onClick={() => deleteSoundscape(scape.id)}>Delete</button>
          <button type="button" className="link" onClick={() => setMode('open')}>Keep</button>
        </div>
      )}
    </li>
  );
}
